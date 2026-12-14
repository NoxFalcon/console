<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { listDevices, type DeviceSummary } from '../../api/device'
import { ApiError } from '../../api/types'
import {
  getWorkflow,
  listWorkflowNodeTypes,
  setWorkflowActive,
  subscribeWorkflowEvents,
  triggerWorkflowRun,
  updateWorkflow,
  type WorkflowEdge,
  type WorkflowNode,
  type WorkflowNodeTypeDescriptor,
  type WorkflowRunEvent,
} from '../../api/workflow'
import AppModal from '../../components/ui/AppModal.vue'
import PrimaryButton from '../../components/ui/PrimaryButton.vue'
import TextField from '../../components/ui/TextField.vue'
import logoUrl from '../../assets/logo.svg'
import WorkflowCanvas, { type WorkflowNodeTypeOption } from './components/WorkflowCanvas.vue'
import WorkflowNodeInspector from './components/WorkflowNodeInspector.vue'
import WorkflowRunsPanel from './components/WorkflowRunsPanel.vue'

const { t } = useI18n()
const route = useRoute()

const workflowId = computed(() => String(route.params.id ?? ''))
const activeTab = ref<'editor' | 'runs'>(route.query.tab === 'runs' ? 'runs' : 'editor')
const latestRunId = ref(typeof route.query.runId === 'string' ? route.query.runId : '')
const latestRunEvent = ref<WorkflowRunEvent | null>(null)
const liveNodeStatuses = ref<Record<string, string>>({})
const loading = ref(false)
const saving = ref(false)
const triggering = ref(false)
const triggerModalOpen = ref(false)
const triggerRunName = ref('')
const errorMessage = ref('')
const statusNotice = ref('')

const name = ref('')
const description = ref<string | null>(null)
const active = ref(true)
const togglingActive = ref(false)
const nodes = ref<WorkflowNode[]>([])
const edges = ref<WorkflowEdge[]>([])
const nodeTypes = ref<WorkflowNodeTypeDescriptor[]>([])
const selectedNodeId = ref('')
const editingNodeId = ref('')
const devices = ref<DeviceSummary[]>([])

const editingNode = computed(
  () => nodes.value.find((item) => item.id === editingNodeId.value) ?? null,
)

const nodeLabelsById = computed<Record<string, string>>(() =>
  Object.fromEntries(nodes.value.map((item) => [item.id, item.label])),
)

const hasManualTrigger = computed(() =>
  nodes.value.some((item) => item.type === 'trigger.manual' && !item.disabled),
)

/**
 * 加载工作流定义与已注册设备列表。
 *
 * @return 无返回值
 */
async function loadEditorData(): Promise<void> {
  if (!workflowId.value) {
    return
  }

  loading.value = true
  errorMessage.value = ''

  try {
    const [workflow, deviceList, catalog] = await Promise.all([
      getWorkflow(workflowId.value),
      listDevices().catch(() => [] as DeviceSummary[]),
      listWorkflowNodeTypes().catch(() => [] as WorkflowNodeTypeDescriptor[]),
    ])
    name.value = workflow.name
    description.value = workflow.description
    active.value = workflow.active
    nodes.value = workflow.nodes ?? []
    edges.value = workflow.edges ?? []
    devices.value = deviceList ?? []
    nodeTypes.value = catalog ?? []
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to load workflow'
    }
  } finally {
    loading.value = false
  }
}

/**
 * 向画布追加指定类型的新节点并弹出配置窗口。
 *
 * @param payload 节点类型与可选落点坐标
 * @return 无返回值
 */
/**
 * 为新节点计算画布中首个不与现有节点重叠的位置。
 *
 * @param existingNodes 画布已有节点列表
 * @param preferredPosition 拖拽放置时的首选坐标（可选）
 * @return 可用的画布坐标
 */
function findAvailableNodePosition(
  existingNodes: WorkflowNode[],
  preferredPosition?: { x: number; y: number },
): { x: number; y: number } {
  const isOccupied = (x: number, y: number): boolean =>
    existingNodes.some(
      (node) => Math.abs(node.position.x - x) < 240 && Math.abs(node.position.y - y) < 110,
    )

  if (preferredPosition && !isOccupied(preferredPosition.x, preferredPosition.y)) {
    return preferredPosition
  }

  for (let row = 0; row < 20; row++) {
    for (let col = 0; col < 4; col++) {
      const x = 80 + col * 260
      const y = 120 + row * 140
      if (!isOccupied(x, y)) {
        return { x, y }
      }
    }
  }

  return { x: 80, y: 120 + existingNodes.length * 140 }
}

/**
 * 向画布添加新节点。
 *
 * @param payload 节点类型与可选放置坐标
 * @return 无返回值
 */
function handleAddNode(payload: {
  type: WorkflowNodeTypeOption
  position?: { x: number; y: number }
}): void {
  const index = nodes.value.length + 1
  const id = `node-${Date.now().toString(36)}-${index}`
  const labelMap: Record<WorkflowNodeTypeOption, string> = {
    'trigger.manual': t('workflows.editor.nodeTypes.manualTrigger'),
    'trigger.schedule': t('workflows.editor.nodeTypes.scheduleTrigger'),
    'device.shell': `${t('workflows.editor.nodeTypes.deviceShell')} ${index}`,
    'logic.if': t('workflows.editor.nodeTypes.logicIf'),
  }
  const config: Record<string, unknown> =
    payload.type === 'trigger.schedule'
      ? { cron: '0 */5 * * * *' }
      : payload.type === 'logic.if'
        ? { left: '{{ $input.exitCode }}', operator: 'equals', right: '0' }
        : {}

  const newNode: WorkflowNode = {
    id,
    type: payload.type,
    typeVersion: 1,
    label: labelMap[payload.type],
    disabled: false,
    position: findAvailableNodePosition(nodes.value, payload.position),
    config,
  }
  nodes.value = [...nodes.value, newNode]
  selectedNodeId.value = id
  editingNodeId.value = id
}

/**
 * 打开指定节点的配置弹窗。
 *
 * @param nodeId 节点标识
 * @return 无返回值
 */
function handleOpenNode(nodeId: string): void {
  selectedNodeId.value = nodeId
  editingNodeId.value = nodeId
}

/**
 * 更新被拖拽节点的画布坐标。
 *
 * @param payload 节点 ID 与新坐标
 * @return 无返回值
 */
function handleMoveNode(payload: { id: string; x: number; y: number }): void {
  nodes.value = nodes.value.map((node) =>
    node.id === payload.id ? { ...node, position: { x: payload.x, y: payload.y } } : node,
  )
}

/**
 * 新增节点连线（禁止连入触发器节点并忽略重复连线）。
 *
 * @param payload 源节点与目标节点 ID
 * @return 无返回值
 */
function handleConnect(payload: {
  source: string
  target: string
  sourceHandle?: string | null
}): void {
  const targetNode = nodes.value.find((item) => item.id === payload.target)
  if (!targetNode || targetNode.type.startsWith('trigger.')) {
    return
  }

  const sourceHandle = payload.sourceHandle || 'default'
  const exists = edges.value.some(
    (edge) =>
      edge.source === payload.source &&
      edge.target === payload.target &&
      (edge.sourceHandle || 'default') === sourceHandle,
  )
  if (exists) {
    return
  }

  edges.value = [
    ...edges.value,
    {
      id: `edge-${payload.source}-${sourceHandle}-${payload.target}`,
      source: payload.source,
      target: payload.target,
      sourceHandle,
      targetHandle: 'default',
    },
  ]
}

/**
 * 移除指定连线。
 *
 * @param edgeId 连线标识
 * @return 无返回值
 */
function handleRemoveEdge(edgeId: string): void {
  edges.value = edges.value.filter((edge) => edge.id !== edgeId)
}

/**
 * 更新选中节点的配置信息。
 *
 * @param updated 修改后的节点对象
 * @return 无返回值
 */
function handleUpdateNode(updated: WorkflowNode): void {
  nodes.value = nodes.value.map((node) => (node.id === updated.id ? updated : node))
}

/**
 * 删除指定节点及其关联的所有连线。
 *
 * @param nodeId 节点标识
 * @return 无返回值
 */
function handleDeleteNode(nodeId: string): void {
  nodes.value = nodes.value.filter((node) => node.id !== nodeId)
  edges.value = edges.value.filter((edge) => edge.source !== nodeId && edge.target !== nodeId)
  if (selectedNodeId.value === nodeId) {
    selectedNodeId.value = ''
  }
  if (editingNodeId.value === nodeId) {
    editingNodeId.value = ''
  }
}

/**
 * 保存当前工作流名称、节点与连线定义。
 *
 * @return 无返回值
 */
async function handleSave(): Promise<void> {
  if (!workflowId.value) {
    return
  }

  saving.value = true
  errorMessage.value = ''
  statusNotice.value = ''

  try {
    const saved = await updateWorkflow(workflowId.value, {
      name: name.value.trim() || t('workflows.untitled'),
      description: description.value,
      nodes: nodes.value,
      edges: edges.value,
      active: active.value,
    })
    name.value = saved.name
    active.value = saved.active
    statusNotice.value = t('workflows.editor.savedNotice')
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to save workflow'
    }
  } finally {
    saving.value = false
  }
}

/**
 * 快捷切换当前工作流的启用/停用状态。
 *
 * @return 无返回值
 */
async function handleToggleActive(): Promise<void> {
  if (!workflowId.value) {
    return
  }
  togglingActive.value = true
  errorMessage.value = ''

  try {
    const updated = await setWorkflowActive(workflowId.value, !active.value)
    active.value = updated.active
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to update workflow active state'
    }
  } finally {
    togglingActive.value = false
  }
}

/**
 * 打开触发运行弹窗，支持可选输入单次运行名称。
 *
 * @return 无返回值
 */
function handleOpenTriggerModal(): void {
  triggerRunName.value = ''
  triggerModalOpen.value = true
}

/**
 * 触发当前工作流运行。
 *
 * @return 无返回值
 */
async function handleTriggerRun(): Promise<void> {
  if (!workflowId.value) {
    return
  }

  triggering.value = true
  errorMessage.value = ''
  statusNotice.value = ''

  try {
    const run = await triggerWorkflowRun(workflowId.value, {
      runName: triggerRunName.value,
    })
    triggerModalOpen.value = false
    latestRunId.value = run.runId
    const seededStatuses: Record<string, string> = {}
    for (const node of run.nodes) {
      seededStatuses[node.nodeId] = node.status
    }
    liveNodeStatuses.value = seededStatuses
    activeTab.value = 'runs'
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to trigger workflow'
    }
  } finally {
    triggering.value = false
  }
}

let stopWorkflowEvents: (() => void) | null = null

/**
 * 处理后端 SSE 推送的工作流运行事件，实时同步画布节点状态与运行面板。
 *
 * @param event 工作流执行事件
 * @return 无返回值
 */
function handleWorkflowEvent(event: WorkflowRunEvent): void {
  latestRunEvent.value = event

  if (event.type === 'RUN_STARTED') {
    latestRunId.value = event.runId
    liveNodeStatuses.value = {}
    return
  }

  if (event.type === 'NODE_UPDATED' && event.nodeId) {
    liveNodeStatuses.value = {
      ...liveNodeStatuses.value,
      [event.nodeId]: event.status,
    }
  }
}

/**
 * 重新建立当前工作流的 SSE 事件订阅。
 *
 * @return 无返回值
 */
function reconnectEventStream(): void {
  stopWorkflowEvents?.()
  stopWorkflowEvents = null
  if (!workflowId.value) {
    return
  }
  stopWorkflowEvents = subscribeWorkflowEvents(workflowId.value, {
    onEvent: handleWorkflowEvent,
  })
}

watch(workflowId, () => {
  liveNodeStatuses.value = {}
  latestRunEvent.value = null
  void loadEditorData()
  reconnectEventStream()
})

watch(
  () => [route.query.tab, route.query.runId],
  ([tab, runId]) => {
    if (tab === 'runs') {
      activeTab.value = 'runs'
    }
    if (typeof runId === 'string' && runId.length > 0) {
      latestRunId.value = runId
    }
  },
)

onMounted(() => {
  void loadEditorData()
  reconnectEventStream()
})

onBeforeUnmount(() => {
  stopWorkflowEvents?.()
  stopWorkflowEvents = null
})
</script>

<template>
  <div class="editor-fullscreen">
    <header class="editor-topbar">
      <div class="topbar-left">
        <RouterLink :to="{ name: 'workflows' }" class="back-link">
          <img :src="logoUrl" alt="" class="brand-logo" />
          <span>← {{ t('workflows.editor.back') }}</span>
        </RouterLink>

        <span class="topbar-divider" aria-hidden="true" />

        <input
          v-model="name"
          type="text"
          class="title-input"
          :disabled="loading"
          :placeholder="t('workflows.untitled')"
        />
      </div>

      <div class="topbar-center">
        <div class="tab-group" role="tablist">
          <button
            type="button"
            class="tab-btn"
            :class="{ 'is-active': activeTab === 'editor' }"
            @click="activeTab = 'editor'"
          >
            {{ t('workflows.editor.tabs.editor') }}
          </button>
          <button
            type="button"
            class="tab-btn"
            :class="{ 'is-active': activeTab === 'runs' }"
            @click="activeTab = 'runs'"
          >
            {{ t('workflows.editor.tabs.runs') }}
          </button>
        </div>
      </div>

      <div class="topbar-right">
        <span v-if="statusNotice" class="status-pill mono" role="status">
          {{ statusNotice }}
        </span>
        <span v-if="errorMessage" class="error-pill" role="alert">
          {{ errorMessage }}
        </span>

        <button
          type="button"
          class="active-toggle-btn"
          :class="{ 'is-active': active }"
          :disabled="loading || togglingActive"
          @click="handleToggleActive"
        >
          <span class="active-toggle-dot" />
          {{ active ? t('workflows.activeState.enabled') : t('workflows.activeState.disabled') }}
        </button>

        <button type="button" class="action-btn" :disabled="loading || saving" @click="handleSave">
          {{ saving ? t('workflows.editor.saving') : t('workflows.editor.save') }}
        </button>
        <button
          type="button"
          class="run-btn"
          :disabled="loading || triggering || !hasManualTrigger"
          :title="!hasManualTrigger ? t('workflows.actions.noManualTrigger') : undefined"
          @click="handleOpenTriggerModal"
        >
          {{ triggering ? t('workflows.actions.running') : t('workflows.actions.run') }}
        </button>
      </div>
    </header>

    <main class="editor-body">
      <div v-if="loading" class="loading-box">
        {{ t('workflows.editor.loading') }}
      </div>

      <WorkflowCanvas
        v-else-if="activeTab === 'editor'"
        :nodes="nodes"
        :edges="edges"
        :node-types="nodeTypes"
        :selected-node-id="selectedNodeId"
        :node-statuses="liveNodeStatuses"
        @add-node="handleAddNode"
        @select-node="selectedNodeId = $event"
        @open-node="handleOpenNode"
        @move-node="handleMoveNode"
        @connect="handleConnect"
        @remove-edge="handleRemoveEdge"
      />

      <WorkflowRunsPanel
        v-else
        :workflow-id="workflowId"
        :focus-run-id="latestRunId"
        :live-event="latestRunEvent"
        :node-labels="nodeLabelsById"
      />
    </main>

    <WorkflowNodeInspector
      v-if="editingNode && activeTab === 'editor'"
      :node="editingNode"
      :devices="devices"
      :node-types="nodeTypes"
      @update="handleUpdateNode"
      @delete="handleDeleteNode"
      @close="editingNodeId = ''"
    />

    <AppModal
      v-if="triggerModalOpen"
      :title="t('workflows.runs.triggerModalTitle')"
      :close-label="t('workflows.actions.cancel')"
      @close="triggerModalOpen = false"
    >
      <form class="trigger-form" @submit.prevent="handleTriggerRun">
        <TextField
          id="trigger-run-name"
          v-model="triggerRunName"
          :label="t('workflows.runs.runName')"
          :placeholder="t('workflows.runs.runNamePlaceholder')"
          :disabled="triggering"
        />
      </form>

      <template #footer>
        <button
          type="button"
          class="modal-cancel-btn"
          :disabled="triggering"
          @click="triggerModalOpen = false"
        >
          {{ t('workflows.actions.cancel') }}
        </button>
        <PrimaryButton :loading="triggering" @click="handleTriggerRun">
          {{ triggering ? t('workflows.actions.running') : t('workflows.runs.triggerConfirm') }}
        </PrimaryButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.editor-fullscreen {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: #fafafa;
  overflow: hidden;
}

.editor-topbar {
  height: 52px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background-color: #ffffff;
  border-bottom: 1px solid #e5e7eb;
  flex-shrink: 0;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  flex: 1;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  color: #4b5563;
  text-decoration: none;
  white-space: nowrap;
}

.back-link:hover {
  color: #111827;
}

.brand-logo {
  width: 18px;
  height: 18px;
  display: block;
}

.topbar-divider {
  width: 1px;
  height: 18px;
  background-color: #e5e7eb;
  flex-shrink: 0;
}

.title-input {
  max-width: 320px;
  width: 100%;
  padding: 4px 8px;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: #111827;
  background-color: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
}

.title-input:hover:not(:disabled) {
  border-color: #e5e7eb;
}

.title-input:focus {
  outline: none;
  background-color: #ffffff;
  border-color: #2563eb;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.topbar-center {
  flex-shrink: 0;
}

.tab-group {
  display: inline-flex;
  padding: 2px;
  background-color: #f4f4f5;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
}

.tab-btn {
  height: 26px;
  padding: 0 12px;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  background-color: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.tab-btn.is-active {
  color: #111827;
  background-color: #ffffff;
}

.status-pill {
  padding: 4px 10px;
  font-size: 12px;
  color: #059669;
  background-color: #ecfdf5;
  border: 1px solid #a7f3d0;
  border-radius: 6px;
}

.error-pill {
  padding: 4px 10px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.action-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
}

.action-btn:hover:not(:disabled) {
  color: #111827;
  border-color: #d1d5db;
}

.run-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: #ffffff;
  background-color: #2563eb;
  border: 1px solid #2563eb;
  border-radius: 6px;
  cursor: pointer;
}

.run-btn:hover:not(:disabled) {
  background-color: #1d4ed8;
}

.action-btn:disabled,
.run-btn:disabled,
.active-toggle-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.active-toggle-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  background-color: #f3f4f6;
  border: 1px solid #e5e7eb;
  border-radius: 9999px;
  cursor: pointer;
}

.active-toggle-btn.is-active {
  color: #15803d;
  background-color: #dcfce7;
  border-color: #bbf7d0;
}

.active-toggle-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: currentColor;
}

.trigger-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.modal-cancel-btn {
  height: 36px;
  padding: 0 14px;
  font-size: 13px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  cursor: pointer;
}

.modal-cancel-btn:hover:not(:disabled) {
  background-color: #f9fafb;
}

.editor-body {
  flex: 1;
  min-height: 0;
  position: relative;
}

.loading-box {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: #6b7280;
}
</style>
