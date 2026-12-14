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
import type { WorkflowEdge, WorkflowNode } from '../../../api/workflow'

export type WorkflowNodeTypeOption = 'trigger.manual' | 'trigger.schedule' | 'device.shell'

interface Props {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  selectedNodeId?: string
}

const props = withDefaults(defineProps<Props>(), {
  selectedNodeId: '',
})

const emit = defineEmits<{
  'add-node': [type: WorkflowNodeTypeOption]
  'select-node': [id: string]
  'open-node': [id: string]
  'move-node': [payload: { id: string; x: number; y: number }]
  connect: [payload: { source: string; target: string }]
  'remove-edge': [id: string]
}>()

const { t } = useI18n()
const { fitView } = useVueFlow()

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
function handleResetView(): void {
  void fitView({ padding: 0.25, duration: 150 })
}
</script>

<template>
  <section class="canvas-shell" aria-label="Workflow Canvas">
    <div class="canvas-toolbar">
      <button type="button" class="toolbar-btn" @click="emit('add-node', 'trigger.manual')">
        + {{ t('workflows.editor.nodeTypes.manualTrigger') }}
      </button>
      <button type="button" class="toolbar-btn" @click="emit('add-node', 'trigger.schedule')">
        + {{ t('workflows.editor.nodeTypes.scheduleTrigger') }}
      </button>
      <button type="button" class="toolbar-btn" @click="emit('add-node', 'device.shell')">
        + {{ t('workflows.editor.nodeTypes.deviceShell') }}
      </button>
      <button v-if="nodes.length > 0" type="button" class="toolbar-btn" @click="handleResetView">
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
          :class="{
            'is-selected': data.id === selectedNodeId,
            'is-disabled': data.disabled,
            'is-trigger': isTriggerNode(data.type),
          }"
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
          <div class="node-type mono">{{ data.type }}</div>

          <Handle id="default" type="source" :position="Position.Right" class="nf-handle" />
        </article>
      </template>
    </VueFlow>
  </section>
</template>

<style scoped>
.canvas-shell {
  position: relative;
  width: 100%;
  height: 100%;
  background-color: #fafafa;
}

.canvas-toolbar {
  position: absolute;
  top: 16px;
  left: 16px;
  z-index: 5;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.toolbar-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: #111827;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
  transition: border-color 120ms ease-out;
}

.toolbar-btn:hover {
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

.node-type {
  font-size: 11px;
  color: #9ca3af;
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
