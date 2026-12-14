<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '../../../api/types'
import {
  cancelWorkflowRun,
  getWorkflowRun,
  listWorkflowRuns,
  type WorkflowNodeRun,
  type WorkflowRunDetail,
  type WorkflowRunEvent,
  type WorkflowRunSummary,
} from '../../../api/workflow'

interface Props {
  workflowId: string
  focusRunId?: string
  liveEvent?: WorkflowRunEvent | null
  nodeLabels?: Record<string, string>
}

const props = withDefaults(defineProps<Props>(), {
  focusRunId: '',
  liveEvent: null,
  nodeLabels: () => ({}),
})

const { t, locale } = useI18n()

const runs = ref<WorkflowRunSummary[]>([])
const loadingList = ref(false)
const statusFilter = ref('')
const statusMenuOpen = ref(false)
const statusFilterRef = ref<HTMLElement | null>(null)
const selectedRunId = ref('')
const runDetail = ref<WorkflowRunDetail | null>(null)
const loadingDetail = ref(false)
const cancelling = ref(false)
const errorMessage = ref('')
const expandedNodes = ref<Set<string>>(new Set())

// 过滤掉本次运行未激活的触发器节点（如多触发器场景下处于 SKIPPED 的其他触发器）
const visibleNodes = computed(() =>
  (runDetail.value?.nodes ?? []).filter(
    (nodeRun) =>
      !(nodeRun.nodeType.startsWith('trigger.') && nodeRun.status.toUpperCase() === 'SKIPPED'),
  ),
)

/**
 * 判断运行状态是否仍处于非终态（需要继续轮询）。
 *
 * @param status 运行状态字符串
 * @return 运行中或排队中返回 true
 */
function isActiveStatus(status: string): boolean {
  const upper = status.toUpperCase()
  return upper === 'RUNNING' || upper === 'PENDING' || upper === 'QUEUED'
}

/**
 * 映射运行状态为视觉样式类名。
 *
 * @param status 状态字符串
 * @return 状态点样式类
 */
function statusClass(status: string): string {
  const upper = status.toUpperCase()
  if (upper === 'SUCCEEDED' || upper === 'SUCCESS') {
    return 'is-ok'
  }
  if (upper === 'FAILED' || upper === 'ERROR') {
    return 'is-err'
  }
  if (upper === 'SKIPPED') {
    return 'is-skip'
  }
  if (isActiveStatus(upper)) {
    return 'is-run'
  }
  return 'is-off'
}

/**
 * 将 Unix 秒级时间戳格式化为本地可读日期时间。
 *
 * @param timestampSec Unix 秒级时间戳
 * @return 本地化日期时间字符串
 */
function formatTimestamp(timestampSec: number): string {
  return new Intl.DateTimeFormat(locale.value, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(timestampSec * 1000))
}

/**
 * 计算起止时间戳之间的耗时文本。
 *
 * @param startedAt 开始时间戳（秒）
 * @param finishedAt 结束时间戳（秒）
 * @return 格式化后的耗时文本
 */
function formatDuration(startedAt: number | null, finishedAt: number | null): string {
  if (startedAt === null || finishedAt === null) {
    return '—'
  }
  const seconds = Math.max(0, finishedAt - startedAt)
  if (seconds < 60) {
    return `${seconds}s`
  }
  const mins = Math.floor(seconds / 60)
  const rem = seconds % 60
  return `${mins}m ${rem}s`
}

/**
 * 解析节点运行记录的显示名称（优先使用后端返回的 nodeLabel，回退画布节点映射）。
 *
 * @param nodeRun 节点运行记录
 * @return 可读节点名称
 */
function resolveNodeLabel(nodeRun: WorkflowNodeRun): string {
  return nodeRun.nodeLabel || props.nodeLabels[nodeRun.nodeId] || nodeRun.nodeId
}

/**
 * 将触发器类型标识转换为用户可读的触发方式标签。
 *
 * @param triggerType 触发器类型（如 `trigger.manual`）
 * @return 可读触发方式名称
 */
function formatTriggerType(triggerType?: string | null): string {
  if (triggerType === 'trigger.manual') {
    return t('workflows.runs.triggerManual')
  }
  if (triggerType === 'trigger.schedule') {
    return t('workflows.runs.triggerSchedule')
  }
  return triggerType || t('workflows.runs.triggerUnknown')
}

/**
 * 格式化节点输出载荷为 CI 步骤日志文本（优先展示 exitCode/stdout/stderr）。
 *
 * @param output 节点输出对象
 * @return 格式化后的日志文本
 */
function formatStepOutput(output: Record<string, unknown>): string {
  if (typeof output.branch === 'string') {
    const left = typeof output.left === 'string' ? output.left : ''
    const op = typeof output.operator === 'string' ? output.operator : ''
    const right = typeof output.right === 'string' ? output.right : ''
    return `branch: ${output.branch} (${left} ${op} ${right})`.trim()
  }
  const parts: string[] = []
  if (typeof output.stdout === 'string' && output.stdout.length > 0) {
    parts.push(output.stdout.trimEnd())
  }
  if (typeof output.stderr === 'string' && output.stderr.length > 0) {
    parts.push(`[stderr]\n${output.stderr.trimEnd()}`)
  }
  if (parts.length === 0 && typeof output.exitCode === 'number') {
    parts.push(`${t('workflows.runs.exitCode')}: ${output.exitCode}`)
  } else if (typeof output.exitCode === 'number' && output.exitCode !== 0) {
    parts.push(`${t('workflows.runs.exitCode')}: ${output.exitCode}`)
  }
  if (parts.length > 0) {
    return parts.join('\n')
  }

  try {
    return JSON.stringify(output, null, 2)
  } catch {
    return String(output)
  }
}

/**
 * 切换指定执行步骤的展开与折叠状态。
 *
 * @param nodeId 节点标识
 * @return 无返回值
 */
function toggleNodeExpand(nodeId: string): void {
  const next = new Set(expandedNodes.value)
  if (next.has(nodeId)) {
    next.delete(nodeId)
  } else {
    next.add(nodeId)
  }
  expandedNodes.value = next
}

/**
 * 判断节点是否包含可展开的日志、错误或任务信息。
 *
 * @param nodeRun 节点运行记录
 * @return 可展开返回 true
 */
function hasStepDetails(nodeRun: WorkflowNodeRun): boolean {
  return Boolean(nodeRun.error || nodeRun.output)
}

/**
 * 取消当前正在运行的工作流实例。
 *
 * @return 无返回值
 */
async function handleCancelRun(): Promise<void> {
  if (!runDetail.value || !isActiveStatus(runDetail.value.status)) {
    return
  }
  cancelling.value = true
  errorMessage.value = ''

  try {
    const updated = await cancelWorkflowRun(props.workflowId, runDetail.value.runId)
    runDetail.value = updated
    runs.value = runs.value.map((item) =>
      item.runId === updated.runId
        ? {
            ...item,
            status: updated.status,
            error: updated.error,
            finishedAt: updated.finishedAt,
          }
        : item,
    )
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to cancel workflow run'
    }
  } finally {
    cancelling.value = false
  }
}

/**
 * 加载工作流运行列表并自动选中目标或最新一条记录。
 *
 * @param silent 是否为静默刷新
 * @return 无返回值
 */
async function loadRuns(silent = false): Promise<void> {
  if (!props.workflowId) {
    return
  }

  if (!silent) {
    loadingList.value = true
  }
  errorMessage.value = ''

  try {
    runs.value =
      (await listWorkflowRuns(props.workflowId, {
        status: statusFilter.value || undefined,
      })) ?? []
    const targetId =
      props.focusRunId && runs.value.some((item) => item.runId === props.focusRunId)
        ? props.focusRunId
        : selectedRunId.value || runs.value[0]?.runId || ''

    if (targetId) {
      await selectRun(targetId, silent)
    } else {
      selectedRunId.value = ''
      runDetail.value = null
    }
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to load workflow runs'
    }
  } finally {
    if (!silent) {
      loadingList.value = false
    }
  }
}

/**
 * 查询并展示指定运行实例的各节点执行详情。
 *
 * @param runId 运行实例唯一标识
 * @param silent 是否为静默刷新
 * @return 无返回值
 */
async function selectRun(runId: string, silent = false): Promise<void> {
  selectedRunId.value = runId
  if (!silent) {
    loadingDetail.value = true
  }

  try {
    const detail = await getWorkflowRun(props.workflowId, runId)
    runDetail.value = detail
    if (!silent) {
      const autoExpanded = new Set<string>()
      for (const nodeRun of detail.nodes) {
        const upper = nodeRun.status.toUpperCase()
        if (upper === 'FAILED' || upper === 'ERROR' || isActiveStatus(upper)) {
          autoExpanded.add(nodeRun.nodeId)
        }
      }
      expandedNodes.value = autoExpanded
    }
  } catch (error) {
    if (!silent) {
      runDetail.value = null
    }
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to load run details'
    }
  } finally {
    if (!silent) {
      loadingDetail.value = false
    }
  }
}

watch(
  () => props.focusRunId,
  (nextRunId) => {
    if (nextRunId) {
      void loadRuns()
    }
  },
)

/**
 * 应用来自 SSE 的实时执行事件，原地更新运行列表与当前选中运行的节点状态。
 *
 * @param event 工作流执行事件
 * @return 无返回值
 */
function applyLiveEvent(event: WorkflowRunEvent): void {
  if (event.workflowId !== props.workflowId) {
    return
  }

  if (event.type === 'RUN_STARTED') {
    if (!runs.value.some((item) => item.runId === event.runId)) {
      runs.value = [
        {
          runId: event.runId,
          workflowId: event.workflowId,
          status: event.status,
          error: event.error ?? null,
          startedAt: event.startedAt ?? Math.floor(Date.now() / 1000),
          finishedAt: null,
        },
        ...runs.value,
      ]
    }
    if (
      !selectedRunId.value ||
      selectedRunId.value === event.runId ||
      props.focusRunId === event.runId
    ) {
      void selectRun(event.runId, true)
    }
    return
  }

  if (event.type === 'RUN_COMPLETED') {
    runs.value = runs.value.map((item) =>
      item.runId === event.runId
        ? {
            ...item,
            status: event.status,
            error: event.error ?? null,
            finishedAt: event.finishedAt ?? item.finishedAt,
          }
        : item,
    )
    if (runDetail.value?.runId === event.runId) {
      runDetail.value = {
        ...runDetail.value,
        status: event.status,
        error: event.error ?? null,
        finishedAt: event.finishedAt ?? runDetail.value.finishedAt,
      }
      if (runDetail.value.nodes.some((node) => isActiveStatus(node.status))) {
        void selectRun(event.runId, true)
      }
    } else if (selectedRunId.value === event.runId) {
      void selectRun(event.runId, true)
    }
    return
  }

  if (
    event.type === 'NODE_OUTPUT' &&
    event.nodeId &&
    event.chunk &&
    runDetail.value?.runId === event.runId
  ) {
    const existingIndex = runDetail.value.nodes.findIndex((item) => item.nodeId === event.nodeId)
    if (existingIndex < 0) {
      return
    }
    const current = runDetail.value.nodes[existingIndex]
    const currentOutput = { ...(current.output ?? {}) }
    const streamKey = event.stream === 'stderr' ? 'stderr' : 'stdout'
    const previous = typeof currentOutput[streamKey] === 'string' ? currentOutput[streamKey] : ''
    currentOutput[streamKey] = `${previous}${event.chunk}`

    const nextNodes = [...runDetail.value.nodes]
    nextNodes[existingIndex] = {
      ...current,
      output: currentOutput,
    }
    runDetail.value = {
      ...runDetail.value,
      nodes: nextNodes,
    }

    if (!expandedNodes.value.has(event.nodeId)) {
      const nextExpanded = new Set(expandedNodes.value)
      nextExpanded.add(event.nodeId)
      expandedNodes.value = nextExpanded
    }
    return
  }

  if (event.type === 'NODE_UPDATED' && event.nodeId && runDetail.value?.runId === event.runId) {
    const existingIndex = runDetail.value.nodes.findIndex((item) => item.nodeId === event.nodeId)
    const updatedNode: WorkflowNodeRun = {
      nodeId: event.nodeId,
      nodeLabel:
        runDetail.value.nodes[existingIndex]?.nodeLabel ?? props.nodeLabels[event.nodeId] ?? null,
      nodeType: event.nodeType ?? runDetail.value.nodes[existingIndex]?.nodeType ?? '',
      taskId:
        event.taskId !== undefined
          ? event.taskId
          : (runDetail.value.nodes[existingIndex]?.taskId ?? null),
      status: event.status,
      output:
        event.output !== undefined
          ? event.output
          : (runDetail.value.nodes[existingIndex]?.output ?? null),
      error:
        event.error !== undefined
          ? event.error
          : (runDetail.value.nodes[existingIndex]?.error ?? null),
      startedAt:
        event.startedAt !== undefined
          ? event.startedAt
          : (runDetail.value.nodes[existingIndex]?.startedAt ?? null),
      finishedAt:
        event.finishedAt !== undefined
          ? event.finishedAt
          : (runDetail.value.nodes[existingIndex]?.finishedAt ?? null),
    }

    const nextNodes = [...runDetail.value.nodes]
    if (existingIndex >= 0) {
      nextNodes[existingIndex] = updatedNode
    } else {
      nextNodes.push(updatedNode)
    }
    runDetail.value = {
      ...runDetail.value,
      nodes: nextNodes,
    }

    const upper = event.status.toUpperCase()
    if (upper === 'FAILED' || upper === 'ERROR') {
      const nextExpanded = new Set(expandedNodes.value)
      nextExpanded.add(event.nodeId)
      expandedNodes.value = nextExpanded
    }
  }
}

watch(
  () => props.liveEvent,
  (event) => {
    if (event) {
      applyLiveEvent(event)
    }
  },
)

const statusOptions = computed(() => [
  { value: '', label: t('executions.allStatuses') },
  { value: 'RUNNING', label: 'RUNNING' },
  { value: 'SUCCEEDED', label: 'SUCCEEDED' },
  { value: 'FAILED', label: 'FAILED' },
  { value: 'CANCELLED', label: 'CANCELLED' },
])

const selectedStatusLabel = computed(
  () =>
    statusOptions.value.find((option) => option.value === statusFilter.value)?.label ??
    t('executions.allStatuses'),
)

/**
 * 选择状态筛选条件并刷新运行记录列表。
 *
 * @param value 目标状态值，空字符串表示全部状态
 * @return 无返回值
 */
function selectStatusFilter(value: string): void {
  statusFilter.value = value
  statusMenuOpen.value = false
  void loadRuns()
}

/**
 * 点击筛选器外部区域时关闭状态下拉菜单。
 *
 * @param event 鼠标点击事件
 * @return 无返回值
 */
function handleDocumentClick(event: MouseEvent): void {
  if (!statusMenuOpen.value) {
    return
  }
  const target = event.target as Node | null
  if (statusFilterRef.value && target && !statusFilterRef.value.contains(target)) {
    statusMenuOpen.value = false
  }
}

/**
 * 按下 Esc 键时关闭状态下拉菜单。
 *
 * @param event 键盘事件
 * @return 无返回值
 */
function handleDocumentKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && statusMenuOpen.value) {
    statusMenuOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleDocumentKeydown)
  void loadRuns()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleDocumentKeydown)
})
</script>

<template>
  <div class="runs-layout">
    <aside class="runs-sidebar">
      <header class="sidebar-head">
        <h2 class="sidebar-title">{{ t('workflows.runs.title') }}</h2>
        <div class="sidebar-controls">
          <div ref="statusFilterRef" class="status-filter">
            <button
              type="button"
              class="status-filter-btn"
              :class="{ 'is-open': statusMenuOpen }"
              :disabled="loadingList"
              aria-haspopup="listbox"
              :aria-expanded="statusMenuOpen"
              @click="statusMenuOpen = !statusMenuOpen"
            >
              <span v-if="statusFilter" class="status-dot" :class="statusClass(statusFilter)" />
              <span class="status-filter-label">{{ selectedStatusLabel }}</span>
              <svg
                class="status-filter-caret"
                :class="{ 'is-open': statusMenuOpen }"
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M3 4.5L6 7.5L9 4.5"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>

            <ul v-if="statusMenuOpen" class="status-filter-menu" role="listbox">
              <li v-for="option in statusOptions" :key="option.value || 'all'">
                <button
                  type="button"
                  class="status-filter-option"
                  :class="{ 'is-active': option.value === statusFilter }"
                  role="option"
                  :aria-selected="option.value === statusFilter"
                  @click="selectStatusFilter(option.value)"
                >
                  <span v-if="option.value" class="status-dot" :class="statusClass(option.value)" />
                  <span>{{ option.label }}</span>
                  <span v-if="option.value === statusFilter" class="status-filter-check">✓</span>
                </button>
              </li>
            </ul>
          </div>
          <button type="button" class="refresh-btn" :disabled="loadingList" @click="loadRuns()">
            {{ t('workflows.runs.refresh') }}
          </button>
        </div>
      </header>

      <div v-if="loadingList && runs.length === 0" class="sidebar-state">
        {{ t('workflows.runs.loading') }}
      </div>

      <div v-else-if="runs.length === 0" class="sidebar-state">
        {{ t('workflows.runs.empty') }}
      </div>

      <ul v-else class="runs-list">
        <li v-for="item in runs" :key="item.runId">
          <button
            type="button"
            class="run-item"
            :class="{ 'is-selected': item.runId === selectedRunId }"
            @click="selectRun(item.runId)"
          >
            <div class="run-item-top">
              <span class="status-cell">
                <span class="status-dot" :class="statusClass(item.status)" />
                <span v-if="item.runName || item.runNumber" class="run-name-badge">
                  {{ item.runName || `#${item.runNumber}` }}
                </span>
                <span class="mono">{{ item.status }}</span>
              </span>
              <span class="run-duration mono tabular">
                {{ formatDuration(item.startedAt, item.finishedAt) }}
              </span>
            </div>
            <div class="run-item-bottom">
              <span v-if="item.triggerType" class="run-trigger-label">
                {{ formatTriggerType(item.triggerType) }}
              </span>
              <span class="run-time mono tabular">{{ formatTimestamp(item.startedAt) }}</span>
            </div>
          </button>
        </li>
      </ul>
    </aside>

    <section class="runs-detail">
      <p v-if="errorMessage" class="panel-error" role="alert">
        {{ errorMessage }}
      </p>

      <div v-if="loadingDetail && !runDetail" class="detail-state">
        {{ t('workflows.runs.detailLoading') }}
      </div>

      <div v-else-if="!runDetail" class="detail-state">
        {{ t('workflows.runs.selectHint') }}
      </div>

      <div v-else class="detail-content">
        <section class="summary-card">
          <div class="summary-top">
            <span class="status-badge">
              <span class="status-dot" :class="statusClass(runDetail.status)" />
              <span v-if="runDetail.runName || runDetail.runNumber" class="summary-run-name">
                {{ runDetail.runName || `#${runDetail.runNumber}` }}
              </span>
              <span class="mono">{{ runDetail.status }}</span>
            </span>
            <button
              v-if="isActiveStatus(runDetail.status)"
              type="button"
              class="cancel-run-btn"
              :disabled="cancelling"
              @click="handleCancelRun"
            >
              {{ cancelling ? t('workflows.runs.cancelling') : t('workflows.runs.cancel') }}
            </button>
          </div>

          <dl class="summary-metrics">
            <div class="metric-item">
              <dt>{{ t('workflows.runs.triggerType') }}</dt>
              <dd>{{ formatTriggerType(runDetail.triggerType) }}</dd>
            </div>
            <div class="metric-item">
              <dt>{{ t('workflows.runs.startedAt') }}</dt>
              <dd class="mono tabular">{{ formatTimestamp(runDetail.startedAt) }}</dd>
            </div>
            <div class="metric-item">
              <dt>{{ t('workflows.runs.duration') }}</dt>
              <dd class="mono tabular">
                {{ formatDuration(runDetail.startedAt, runDetail.finishedAt) }}
              </dd>
            </div>
          </dl>

          <p v-if="runDetail.error" class="summary-error mono">
            {{ runDetail.error }}
          </p>
        </section>

        <section class="steps-card">
          <header class="steps-head">
            <h3 class="steps-title">{{ t('workflows.runs.nodesTitle') }}</h3>
            <span class="steps-count tabular">{{ visibleNodes.length }}</span>
          </header>

          <div v-if="visibleNodes.length === 0" class="empty-steps">
            {{ t('workflows.runs.noNodes') }}
          </div>

          <div v-else class="steps-list">
            <div
              v-for="nodeRun in visibleNodes"
              :key="nodeRun.nodeId"
              class="step-row"
              :class="[
                statusClass(nodeRun.status),
                { 'is-skipped': nodeRun.status.toUpperCase() === 'SKIPPED' },
              ]"
            >
              <button
                type="button"
                class="step-trigger"
                :disabled="!hasStepDetails(nodeRun)"
                @click="toggleNodeExpand(nodeRun.nodeId)"
              >
                <span class="step-left">
                  <span class="step-chevron mono">
                    {{
                      !hasStepDetails(nodeRun) ? '' : expandedNodes.has(nodeRun.nodeId) ? '▾' : '▸'
                    }}
                  </span>
                  <span class="step-name">{{ resolveNodeLabel(nodeRun) }}</span>
                </span>

                <span class="step-right">
                  <span class="step-duration mono tabular">
                    {{ formatDuration(nodeRun.startedAt, nodeRun.finishedAt) }}
                  </span>
                </span>
              </button>

              <div
                v-if="hasStepDetails(nodeRun) && expandedNodes.has(nodeRun.nodeId)"
                class="step-body"
              >
                <p v-if="nodeRun.error" class="step-error mono">
                  {{ nodeRun.error }}
                </p>

                <pre v-if="nodeRun.output" class="step-log mono">{{
                  formatStepOutput(nodeRun.output)
                }}</pre>
              </div>
            </div>
          </div>
        </section>
      </div>
    </section>
  </div>
</template>

<style scoped>
.runs-layout {
  height: 100%;
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  background-color: #fafafa;
  text-align: left;
}

.runs-sidebar {
  background-color: #ffffff;
  border-right: 1px solid #e5e7eb;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.sidebar-head {
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid #e5e7eb;
}

.sidebar-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.refresh-btn {
  height: 26px;
  padding: 0 9px;
  font-size: 12px;
  font-weight: 500;
  color: #4b5563;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
}

.refresh-btn:hover:not(:disabled) {
  color: #111827;
  border-color: #d1d5db;
}

.sidebar-state {
  padding: 28px 16px;
  font-size: 13px;
  color: #6b7280;
}

.runs-list {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  flex: 1;
}

.run-item {
  width: 100%;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background-color: #ffffff;
  border: none;
  border-bottom: 1px solid #e5e7eb;
  text-align: left;
  cursor: pointer;
}

.run-item:hover {
  background-color: #fafafa;
}

.run-item.is-selected {
  background-color: #eff6ff;
}

.run-item-top,
.run-item-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.run-name-badge {
  font-size: 12px;
  font-weight: 600;
  color: #111827;
}

.summary-run-name {
  font-size: 14px;
  font-weight: 600;
  color: #111827;
}

.run-trigger-label {
  font-size: 11px;
  color: #4b5563;
}

.run-duration,
.run-time {
  font-size: 11px;
  color: #6b7280;
  flex-shrink: 0;
}

.run-item-id {
  font-size: 12px;
  color: #4b5563;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.runs-detail {
  padding: 24px 32px;
  overflow-y: auto;
}

.panel-error {
  margin: 0 0 16px;
  padding: 10px 12px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.detail-state {
  padding: 40px 24px;
  font-size: 13px;
  color: #6b7280;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.detail-content {
  max-width: 900px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.summary-card {
  padding: 20px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.summary-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 16px;
  margin-bottom: 16px;
  border-bottom: 1px solid #e5e7eb;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.summary-id {
  font-size: 12px;
  color: #6b7280;
}

.summary-metrics {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.metric-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.metric-item dt {
  margin: 0;
  font-size: 12px;
  color: #6b7280;
}

.metric-item dd {
  margin: 0;
  font-size: 13px;
  color: #111827;
}

.summary-error {
  margin: 16px 0 0;
  padding: 10px 12px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.steps-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
}

.steps-head {
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #fafafa;
  border-bottom: 1px solid #e5e7eb;
}

.steps-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.steps-count {
  font-size: 12px;
  color: #6b7280;
}

.empty-steps {
  padding: 24px 16px;
  font-size: 13px;
  color: #6b7280;
}

.step-row {
  border-bottom: 1px solid #e5e7eb;
}

.step-row:last-child {
  border-bottom: none;
}

.step-row.is-skipped {
  opacity: 0.65;
}

.step-trigger {
  width: 100%;
  padding: 10px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: transparent;
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.step-row {
  border-left: 3px solid transparent;
  transition: background-color 0.15s ease;
}

.step-row.is-ok {
  background-color: #f0fdf4;
  border-left-color: #16a34a;
}

.step-row.is-err {
  background-color: #fef2f2;
  border-left-color: #dc2626;
}

.step-row.is-run {
  background-color: #eff6ff;
  border-left-color: #2563eb;
}

.step-row.is-skip,
.step-row.is-off {
  background-color: #f9fafb;
  border-left-color: #d1d5db;
}

.step-row.is-skip .step-name,
.step-row.is-off .step-name {
  color: #6b7280;
}

.step-trigger:hover:not(:disabled) {
  background-color: rgba(0, 0, 0, 0.03);
}

.step-trigger:disabled {
  cursor: default;
}

.step-left,
.step-right {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.step-chevron {
  width: 12px;
  font-size: 11px;
  color: #6b7280;
  text-align: center;
  flex-shrink: 0;
}

.step-name {
  font-size: 13px;
  font-weight: 500;
  color: #111827;
}

.step-type {
  font-size: 11px;
  color: #6b7280;
}

.step-status {
  font-size: 11px;
  color: #4b5563;
}

.step-duration {
  min-width: 44px;
  font-size: 12px;
  color: #6b7280;
  text-align: right;
}

.step-body {
  padding: 0 16px 14px 38px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.step-meta {
  font-size: 12px;
  color: #6b7280;
}

.step-error {
  margin: 0;
  padding: 8px 10px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.step-log {
  margin: 0;
  padding: 10px 12px;
  font-size: 12px;
  line-height: 1.5;
  color: #f9fafb;
  background-color: #111827;
  border-radius: 6px;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

.status-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #374151;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.status-dot.is-ok {
  background-color: #059669;
}

.status-dot.is-run {
  background-color: #2563eb;
}

.status-dot.is-err {
  background-color: #dc2626;
}

.status-dot.is-skip {
  background-color: transparent;
  border: 1.5px solid #9ca3af;
}

.status-dot.is-off {
  background-color: #9ca3af;
}

.cancel-run-btn {
  margin-left: auto;
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
  cursor: pointer;
}

.cancel-run-btn:hover:not(:disabled) {
  background-color: #fee2e2;
}

.cancel-run-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.sidebar-controls {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.status-filter {
  position: relative;
}

.status-filter-btn {
  height: 26px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  color: #4b5563;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    color 0.15s ease;
}

.status-filter-btn:hover:not(:disabled) {
  color: #111827;
  border-color: #d1d5db;
}

.status-filter-btn.is-open {
  color: #111827;
  border-color: #2563eb;
}

.status-filter-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.status-filter-label {
  display: inline-flex;
  align-items: center;
  line-height: 1;
}

.status-filter-caret {
  width: 12px;
  height: 12px;
  color: #6b7280;
  flex-shrink: 0;
  transition: transform 0.15s ease;
}

.status-filter-caret.is-open {
  transform: rotate(180deg);
}

.status-filter-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  min-width: 148px;
  margin: 0;
  padding: 4px;
  list-style: none;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  box-shadow:
    0 10px 25px -5px rgba(17, 24, 39, 0.12),
    0 4px 10px -2px rgba(17, 24, 39, 0.06);
  z-index: 30;
}

.status-filter-option {
  width: 100%;
  padding: 6px 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.4;
  color: #374151;
  background: transparent;
  border: none;
  border-radius: 6px;
  text-align: left;
  cursor: pointer;
}

.status-filter-option:hover {
  background-color: #f3f4f6;
  color: #111827;
}

.status-filter-option.is-active {
  background-color: #eff6ff;
  color: #1d4ed8;
  font-weight: 500;
}

.status-filter-check {
  margin-left: auto;
  font-size: 11px;
  color: #2563eb;
}

@media (max-width: 900px) {
  .runs-layout {
    grid-template-columns: 1fr;
  }

  .runs-sidebar {
    max-height: 260px;
    border-right: none;
    border-bottom: 1px solid #e5e7eb;
  }
}
</style>
