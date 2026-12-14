<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { WorkflowEdge, WorkflowNode } from '../../../api/workflow'

interface Props {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  selectedNodeId?: string
}

const props = withDefaults(defineProps<Props>(), {
  selectedNodeId: '',
})

const emit = defineEmits<{
  'add-node': []
  'select-node': [id: string]
  'open-node': [id: string]
  'move-node': [payload: { id: string; x: number; y: number }]
  connect: [payload: { source: string; target: string }]
  'remove-edge': [id: string]
}>()

const { t } = useI18n()

const NODE_WIDTH = 220
const PORT_OFFSET_Y = 44

const connectingFromId = ref('')
const draggingState = ref<{
  id: string
  startClientX: number
  startClientY: number
  originX: number
  originY: number
} | null>(null)

const nodeMap = computed(() => {
  const map = new Map<string, WorkflowNode>()
  for (const node of props.nodes) {
    map.set(node.id, node)
  }
  return map
})

const edgePaths = computed(() => {
  return props.edges
    .map((edge) => {
      const source = nodeMap.value.get(edge.source)
      const target = nodeMap.value.get(edge.target)
      if (!source || !target) {
        return null
      }

      const x1 = source.position.x + NODE_WIDTH
      const y1 = source.position.y + PORT_OFFSET_Y
      const x2 = target.position.x
      const y2 = target.position.y + PORT_OFFSET_Y
      const dx = Math.max(48, Math.abs(x2 - x1) * 0.5)

      return {
        id: edge.id,
        d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
      }
    })
    .filter((item): item is { id: string; d: string } => item !== null)
})

/**
 * 读取节点配置中的命令摘要用于画布卡片预览。
 *
 * @param node 画布节点对象
 * @return 命令预览文本
 */
function getCommandPreview(node: WorkflowNode): string {
  const cmd = node.config?.command
  return typeof cmd === 'string' && cmd.trim() ? cmd.trim() : '—'
}

/**
 * 开始拖拽节点，绑定全局 pointermove 与 pointerup 监听。
 *
 * @param event 指针按下事件
 * @param node 被拖拽的节点
 * @return 无返回值
 */
function handleNodePointerDown(event: PointerEvent, node: WorkflowNode): void {
  if ((event.target as HTMLElement).closest('button')) {
    return
  }

  emit('select-node', node.id)
  draggingState.value = {
    id: node.id,
    startClientX: event.clientX,
    startClientY: event.clientY,
    originX: node.position.x,
    originY: node.position.y,
  }

  window.addEventListener('pointermove', handleWindowPointerMove)
  window.addEventListener('pointerup', handleWindowPointerUp)
}

/**
 * 响应全局指针移动，实时计算节点新坐标。
 *
 * @param event 指针移动事件
 * @return 无返回值
 */
function handleWindowPointerMove(event: PointerEvent): void {
  if (!draggingState.value) {
    return
  }

  const nextX = Math.max(
    16,
    Math.round(draggingState.value.originX + event.clientX - draggingState.value.startClientX),
  )
  const nextY = Math.max(
    56,
    Math.round(draggingState.value.originY + event.clientY - draggingState.value.startClientY),
  )
  emit('move-node', {
    id: draggingState.value.id,
    x: nextX,
    y: nextY,
  })
}

/**
 * 结束节点拖拽并清理全局事件监听。
 *
 * @return 无返回值
 */
function handleWindowPointerUp(): void {
  draggingState.value = null
  window.removeEventListener('pointermove', handleWindowPointerMove)
  window.removeEventListener('pointerup', handleWindowPointerUp)
}

/**
 * 点击输出端口开始或取消连线。
 *
 * @param nodeId 源节点标识
 * @return 无返回值
 */
function handleOutputPortClick(nodeId: string): void {
  connectingFromId.value = connectingFromId.value === nodeId ? '' : nodeId
}

/**
 * 点击输入端口完成连线。
 *
 * @param targetId 目标节点标识
 * @return 无返回值
 */
function handleInputPortClick(targetId: string): void {
  if (!connectingFromId.value || connectingFromId.value === targetId) {
    connectingFromId.value = ''
    return
  }

  emit('connect', {
    source: connectingFromId.value,
    target: targetId,
  })
  connectingFromId.value = ''
}

onBeforeUnmount(() => {
  handleWindowPointerUp()
})
</script>

<template>
  <section class="canvas-shell" aria-label="Workflow Canvas" @click.self="emit('select-node', '')">
    <div class="canvas-toolbar">
      <button type="button" class="add-node-btn" @click="emit('add-node')">
        + {{ t('workflows.editor.addNode') }}
      </button>
      <span v-if="connectingFromId" class="connect-hint">
        {{ t('workflows.editor.connectHint') }}
      </span>
    </div>

    <div v-if="nodes.length === 0" class="canvas-empty">
      {{ t('workflows.editor.emptyCanvas') }}
    </div>

    <svg class="edge-layer" aria-hidden="true">
      <path
        v-for="edge in edgePaths"
        :key="edge.id"
        :d="edge.d"
        class="edge-path"
        @click.stop="emit('remove-edge', edge.id)"
      />
    </svg>

    <article
      v-for="node in nodes"
      :key="node.id"
      class="node-card"
      :class="{ 'is-selected': node.id === selectedNodeId, 'is-disabled': node.disabled }"
      :style="{ left: `${node.position.x}px`, top: `${node.position.y}px` }"
      @pointerdown="handleNodePointerDown($event, node)"
      @dblclick.stop="emit('open-node', node.id)"
    >
      <button
        type="button"
        class="port-dot is-input"
        :class="{ 'is-targetable': Boolean(connectingFromId && connectingFromId !== node.id) }"
        aria-label="Input port"
        @click.stop="handleInputPortClick(node.id)"
      />

      <div class="node-head">
        <span class="node-label">{{ node.label }}</span>
        <button type="button" class="node-edit-btn" @click.stop="emit('open-node', node.id)">
          {{ t('workflows.actions.edit') }}
        </button>
      </div>
      <div class="node-cmd mono">{{ getCommandPreview(node) }}</div>
      <div class="node-type mono">{{ node.type }}</div>

      <button
        type="button"
        class="port-dot is-output"
        :class="{ 'is-active': connectingFromId === node.id }"
        aria-label="Output port"
        @click.stop="handleOutputPortClick(node.id)"
      />
    </article>
  </section>
</template>

<style scoped>
.canvas-shell {
  position: relative;
  width: 100%;
  height: 100%;
  background-color: #fafafa;
  background-image: radial-gradient(#d1d5db 1px, transparent 1px);
  background-size: 20px 20px;
  overflow: auto;
  user-select: none;
}

.canvas-toolbar {
  position: sticky;
  top: 16px;
  left: 16px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  margin: 16px 0 0 16px;
}

.add-node-btn {
  height: 32px;
  padding: 0 14px;
  font-size: 13px;
  font-weight: 500;
  color: #111827;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
  transition: border-color 120ms ease-out;
}

.add-node-btn:hover {
  border-color: #d1d5db;
}

.connect-hint {
  padding: 5px 10px;
  font-size: 12px;
  color: #2563eb;
  background-color: #ffffff;
  border: 1px solid #bfdbfe;
  border-radius: 6px;
}

.canvas-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: #6b7280;
  pointer-events: none;
}

.edge-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.edge-path {
  fill: none;
  stroke: #9ca3af;
  stroke-width: 1.75;
  pointer-events: stroke;
  cursor: pointer;
  transition: stroke 120ms ease-out;
}

.edge-path:hover {
  stroke: #dc2626;
}

.node-card {
  position: absolute;
  width: 220px;
  padding: 12px 14px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  text-align: left;
  cursor: grab;
  z-index: 2;
  transition: border-color 120ms ease-out;
}

.node-card:active {
  cursor: grabbing;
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

.port-dot {
  position: absolute;
  top: 38px;
  width: 12px;
  height: 12px;
  padding: 0;
  background-color: #ffffff;
  border: 1.5px solid #9ca3af;
  border-radius: 9999px;
  cursor: crosshair;
}

.port-dot.is-input {
  left: -6px;
}

.port-dot.is-output {
  right: -6px;
}

.port-dot.is-active,
.port-dot.is-targetable {
  border-color: #2563eb;
  background-color: #2563eb;
}
</style>
