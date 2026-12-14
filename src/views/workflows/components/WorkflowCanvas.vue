<script setup lang="ts">
import { Background, BackgroundVariant } from '@vue-flow/background'
import {
  Handle,
  Position,
  VueFlow,
  useVueFlow,
  type Connection,
  type Edge,
  type EdgeMouseEvent,
  type Node,
  type NodeDragEvent,
  type NodeMouseEvent,
} from '@vue-flow/core'
import '@vue-flow/core/dist/style.css'
import { MiniMap } from '@vue-flow/minimap'
import '@vue-flow/minimap/dist/style.css'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type {
  NodePosition,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeTypeDescriptor,
} from '../../../api/workflow'

export type WorkflowNodeTypeOption =
  'trigger.manual' | 'trigger.schedule' | 'device.shell' | 'logic.if'

interface Props {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  nodeTypes?: WorkflowNodeTypeDescriptor[]
  selectedNodeId?: string
  nodeStatuses?: Record<string, string>
}

const props = withDefaults(defineProps<Props>(), {
  nodeTypes: () => [],
  selectedNodeId: '',
  nodeStatuses: () => ({}),
})

const emit = defineEmits<{
  'add-node': [payload: { type: WorkflowNodeTypeOption; position?: NodePosition }]
  'select-node': [id: string]
  'open-node': [id: string]
  'move-node': [payload: { id: string; x: number; y: number }]
  connect: [payload: { source: string; target: string; sourceHandle?: string | null }]
  'remove-edge': [id: string]
}>()

const { t } = useI18n()
const { fitView, screenToFlowCoordinate } = useVueFlow()

const triggerCatalog = computed(() => {
  const fromApi = props.nodeTypes.filter((item) => item.kind === 'TRIGGER')
  if (fromApi.length > 0) {
    return fromApi.map((item) => ({
      type: item.type as WorkflowNodeTypeOption,
      label: item.displayName,
    }))
  }
  return [
    { type: 'trigger.manual' as const, label: t('workflows.editor.nodeTypes.manualTrigger') },
    { type: 'trigger.schedule' as const, label: t('workflows.editor.nodeTypes.scheduleTrigger') },
  ]
})

const actionCatalog = computed(() => {
  const fromApi = props.nodeTypes.filter((item) => item.kind === 'ACTION')
  if (fromApi.length > 0) {
    return fromApi.map((item) => ({
      type: item.type as WorkflowNodeTypeOption,
      label: item.displayName,
    }))
  }
  return [{ type: 'device.shell' as const, label: t('workflows.editor.nodeTypes.deviceShell') }]
})

const flowNodes = computed<Node<WorkflowNode>[]>(() =>
  props.nodes.map((node) => ({
    id: node.id,
    type: 'workflow-node',
    position: { ...node.position },
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    data: node,
  })),
)

const flowEdges = computed<Edge[]>(() =>
  props.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle || 'default',
    targetHandle: edge.targetHandle || 'default',
    label:
      edge.sourceHandle === 'true' || edge.sourceHandle === 'false' ? edge.sourceHandle : undefined,
  })),
)

/**
 * 判断节点是否属于触发器类别（触发器不允许上游连入）。
 *
 * @param type 节点类型标识
 * @return 触发器类型返回 true
 */
function isTriggerNode(type: string): boolean {
  return type.startsWith('trigger.')
}

/**
 * 根据节点类型提取画布卡片摘要文本。
 *
 * @param node 画布节点对象
 * @return 摘要预览文本
 */
function getNodePreview(node: WorkflowNode): string {
  if (node.type === 'logic.if') {
    const left =
      typeof node.config?.left === 'string' ? node.config.left.trim() : '{{ $input.exitCode }}'
    const op = typeof node.config?.operator === 'string' ? node.config.operator.trim() : 'equals'
    const right = typeof node.config?.right === 'string' ? node.config.right : '0'
    return `${left || '{{ $input.exitCode }}'} ${op || 'equals'} ${right}`
  }
  if (node.type === 'trigger.schedule') {
    const cron = node.config?.cron
    return typeof cron === 'string' && cron.trim() ? cron.trim() : '—'
  }
  if (node.type === 'trigger.manual') {
    return t('workflows.editor.nodeTypes.manualTrigger')
  }
  const script = node.config?.script
  return typeof script === 'string' && script.trim() ? script.trim() : '—'
}

/**
 * 开始从左侧列表拖拽节点，写入节点类型到拖拽传输对象。
 *
 * @param event 原生拖拽事件
 * @param type 节点类型
 * @return 无返回值
 */
function handlePaletteDragStart(event: DragEvent, type: WorkflowNodeTypeOption): void {
  if (!event.dataTransfer) {
    return
  }
  event.dataTransfer.setData('application/noxfalcon-node', type)
  event.dataTransfer.effectAllowed = 'move'
}

/**
 * 在画布接收拖放事件，换算流图坐标并创建对应类型节点。
 *
 * @param event 原生拖放事件
 * @return 无返回值
 */
function handleCanvasDrop(event: DragEvent): void {
  const rawType = event.dataTransfer?.getData('application/noxfalcon-node')
  if (
    rawType !== 'trigger.manual' &&
    rawType !== 'trigger.schedule' &&
    rawType !== 'device.shell'
  ) {
    return
  }

  const pos = screenToFlowCoordinate({ x: event.clientX, y: event.clientY })
  emit('add-node', {
    type: rawType,
    position: {
      x: Math.round(pos.x),
      y: Math.round(pos.y),
    },
  })
}

/**
 * 节点拖拽结束时同步最新坐标到父组件状态。
 *
 * @param event Vue Flow 节点拖拽事件
 * @return 无返回值
 */
function handleNodeDragStop(event: NodeDragEvent): void {
  emit('move-node', {
    id: event.node.id,
    x: Math.round(event.node.position.x),
    y: Math.round(event.node.position.y),
  })
}

/**
 * 点击节点选中该节点。
 *
 * @param event Vue Flow 节点点击事件
 * @return 无返回值
 */
function handleNodeClick(event: NodeMouseEvent): void {
  emit('select-node', event.node.id)
}

/**
 * 双击节点打开配置弹窗。
 *
 * @param event Vue Flow 节点双击事件
 * @return 无返回值
 */
function handleNodeDoubleClick(event: NodeMouseEvent): void {
  emit('open-node', event.node.id)
}

/**
 * 端口拖拽连线完成时向父组件派发连线事件。
 *
 * @param connection Vue Flow 连线参数
 * @return 无返回值
 */
function handleConnect(connection: Connection): void {
  if (!connection.source || !connection.target || connection.source === connection.target) {
    return
  }
  emit('connect', {
    source: connection.source,
    target: connection.target,
    sourceHandle: connection.sourceHandle ?? null,
  })
}

/**
 * 点击连线移除对应边。
 *
 * @param event Vue Flow 连线点击事件
 * @return 无返回值
 */
function handleEdgeClick(event: EdgeMouseEvent): void {
  emit('remove-edge', event.edge.id)
}

/**
 * 适配画布内所有节点至当前视口范围。
 *
 * @return 无返回值
 */
function nodeRunStatusClass(nodeId: string): string {
  const status = props.nodeStatuses[nodeId]?.toUpperCase()
  if (status === 'RUNNING' || status === 'PENDING' || status === 'QUEUED') {
    return 'is-run-running'
  }
  if (status === 'SUCCEEDED' || status === 'SUCCESS') {
    return 'is-run-succeeded'
  }
  if (status === 'FAILED' || status === 'ERROR') {
    return 'is-run-failed'
  }
  if (status === 'SKIPPED') {
    return 'is-run-skipped'
  }
  return ''
}

function handleResetView(): void {
  void fitView({ padding: 0.25, duration: 150 })
}
</script>

<template>
  <div class="canvas-layout">
    <aside class="node-palette" aria-label="Node Palette">
      <div class="palette-head">{{ t('workflows.editor.palette.title') }}</div>

      <div class="palette-section">
        <div class="palette-group-label">{{ t('workflows.editor.palette.triggers') }}</div>
        <button
          v-for="item in triggerCatalog"
          :key="item.type"
          type="button"
          class="palette-item"
          draggable="true"
          @dragstart="handlePaletteDragStart($event, item.type)"
          @click="emit('add-node', { type: item.type })"
        >
          <span class="palette-dot is-trigger" />
          <div class="palette-text">
            <span class="palette-label">{{ item.label }}</span>
            <span class="palette-type mono">{{ item.type }}</span>
          </div>
        </button>
      </div>

      <div class="palette-section">
        <div class="palette-group-label">{{ t('workflows.editor.palette.actions') }}</div>
        <button
          v-for="item in actionCatalog"
          :key="item.type"
          type="button"
          class="palette-item"
          draggable="true"
          @dragstart="handlePaletteDragStart($event, item.type)"
          @click="emit('add-node', { type: item.type })"
        >
          <span class="palette-dot is-action" />
          <div class="palette-text">
            <span class="palette-label">{{ item.label }}</span>
            <span class="palette-type mono">{{ item.type }}</span>
          </div>
        </button>
      </div>
    </aside>

    <section
      class="canvas-shell"
      aria-label="Workflow Canvas"
      @dragover.prevent
      @drop="handleCanvasDrop"
    >
      <div v-if="nodes.length > 0" class="canvas-toolbar">
        <button type="button" class="toolbar-btn" @click="handleResetView">
          {{ t('workflows.editor.resetView') }}
        </button>
      </div>

      <div v-if="nodes.length === 0" class="canvas-empty">
        {{ t('workflows.editor.emptyCanvas') }}
      </div>

      <VueFlow
        :nodes="flowNodes"
        :edges="flowEdges"
        :min-zoom="0.3"
        :max-zoom="2"
        :delete-key-code="null"
        fit-view-on-init
        @node-drag-stop="handleNodeDragStop"
        @node-click="handleNodeClick"
        @node-double-click="handleNodeDoubleClick"
        @pane-click="emit('select-node', '')"
        @connect="handleConnect"
        @edge-click="handleEdgeClick"
      >
        <Background :variant="BackgroundVariant.Dots" :gap="20" :size="1" pattern-color="#d1d5db" />
        <MiniMap pannable zoomable />

        <template #node-workflow-node="{ data }">
          <article
            class="node-card"
            :class="[
              {
                'is-selected': data.id === selectedNodeId,
                'is-disabled': data.disabled,
                'is-trigger': isTriggerNode(data.type),
              },
              nodeRunStatusClass(data.id),
            ]"
          >
            <Handle
              v-if="!isTriggerNode(data.type)"
              id="default"
              type="target"
              :position="Position.Left"
              class="nf-handle"
            />

            <div class="node-head">
              <span class="node-label">{{ data.label }}</span>
              <button type="button" class="node-edit-btn" @click.stop="emit('open-node', data.id)">
                {{ t('workflows.actions.edit') }}
              </button>
            </div>
            <div class="node-cmd mono">{{ getNodePreview(data) }}</div>
            <div class="node-foot">
              <span class="node-type mono">{{ data.type }}</span>
              <span
                v-if="props.nodeStatuses[data.id]"
                class="node-live-badge mono"
                :class="nodeRunStatusClass(data.id)"
              >
                {{ props.nodeStatuses[data.id] }}
              </span>
            </div>

            <template v-if="data.type === 'logic.if'">
              <Handle
                id="true"
                type="source"
                :position="Position.Right"
                class="nf-handle nf-handle-true"
                :style="{ top: '34%' }"
              />
              <span class="handle-branch-tag is-true mono">T</span>
              <Handle
                id="false"
                type="source"
                :position="Position.Right"
                class="nf-handle nf-handle-false"
                :style="{ top: '68%' }"
              />
              <span class="handle-branch-tag is-false mono">F</span>
            </template>
            <Handle
              v-else
              id="default"
              type="source"
              :position="Position.Right"
              class="nf-handle"
            />
          </article>
        </template>
      </VueFlow>
    </section>
  </div>
</template>

<style scoped>
.canvas-layout {
  width: 100%;
  height: 100%;
  display: flex;
  min-height: 0;
}

.node-palette {
  width: 224px;
  flex-shrink: 0;
  padding: 16px;
  background-color: #ffffff;
  border-right: 1px solid #e5e7eb;
  overflow-y: auto;
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.palette-head {
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.palette-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.palette-group-label {
  font-size: 11px;
  font-weight: 500;
  color: #6b7280;
}

.palette-item {
  width: 100%;
  padding: 10px 12px;
  display: flex;
  align-items: center;
  gap: 10px;
  background-color: #fafafa;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  text-align: left;
  cursor: grab;
  transition:
    border-color 120ms ease-out,
    background-color 120ms ease-out;
}

.palette-item:hover {
  background-color: #ffffff;
  border-color: #d1d5db;
}

.palette-item:active {
  cursor: grabbing;
}

.palette-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.palette-dot.is-trigger {
  background-color: #d97706;
}

.palette-dot.is-action {
  background-color: #2563eb;
}

.palette-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.palette-label {
  font-size: 13px;
  font-weight: 500;
  color: #111827;
}

.palette-type {
  font-size: 11px;
  color: #6b7280;
}

.canvas-shell {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
  background-color: #fafafa;
}

.canvas-toolbar {
  position: absolute;
  top: 16px;
  right: 16px;
  z-index: 5;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.toolbar-btn {
  height: 30px;
  padding: 0 12px;
  font-size: 12px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
  transition:
    border-color 120ms ease-out,
    color 120ms ease-out;
}

.toolbar-btn:hover {
  color: #111827;
  border-color: #d1d5db;
}

.canvas-empty {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: #6b7280;
  pointer-events: none;
}

.node-card {
  width: 220px;
  padding: 12px 14px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  text-align: left;
  transition: border-color 120ms ease-out;
}

.node-card.is-trigger {
  border-left: 3px solid #d97706;
}

.node-card.is-selected {
  border-color: #2563eb;
  box-shadow: 0 0 0 1px #2563eb;
}

.node-card.is-disabled {
  opacity: 0.55;
}

.node-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.node-label {
  font-size: 13px;
  font-weight: 600;
  color: #111827;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node-edit-btn {
  padding: 0;
  font-size: 12px;
  font-weight: 500;
  color: #2563eb;
  background: transparent;
  border: none;
  cursor: pointer;
  flex-shrink: 0;
}

.node-edit-btn:hover {
  text-decoration: underline;
}

.node-cmd {
  font-size: 12px;
  color: #4b5563;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-bottom: 4px;
}

.node-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.node-type {
  font-size: 11px;
  color: #9ca3af;
}

.node-card.is-run-running {
  border-color: #2563eb;
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.16);
}

.node-card.is-run-succeeded {
  border-color: #16a34a;
}

.node-card.is-run-failed {
  border-color: #dc2626;
}

.node-live-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 9999px;
  background-color: #f3f4f6;
  color: #4b5563;
}

.node-live-badge.is-run-running {
  background-color: #dbeafe;
  color: #1d4ed8;
}

.node-live-badge.is-run-succeeded {
  background-color: #dcfce7;
  color: #15803d;
}

.node-live-badge.is-run-failed {
  background-color: #fee2e2;
  color: #b91c1c;
}

.node-live-badge.is-run-skipped {
  background-color: #f3f4f6;
  color: #6b7280;
}

.handle-branch-tag {
  position: absolute;
  right: 8px;
  font-size: 9px;
  font-weight: 700;
  pointer-events: none;
}

.handle-branch-tag.is-true {
  top: calc(34% - 7px);
  color: #15803d;
}

.handle-branch-tag.is-false {
  top: calc(68% - 7px);
  color: #b91c1c;
}

:deep(.nf-handle) {
  width: 10px;
  height: 10px;
  border-radius: 9999px;
  background-color: #ffffff;
  border: 1.5px solid #9ca3af;
}

:deep(.nf-handle:hover) {
  border-color: #2563eb;
  background-color: #2563eb;
}

:deep(.vue-flow__edge-path) {
  stroke: #9ca3af;
  stroke-width: 2;
}

:deep(.vue-flow__edge:hover .vue-flow__edge-path) {
  stroke: #dc2626;
}

:deep(.vue-flow__minimap) {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}
</style>
