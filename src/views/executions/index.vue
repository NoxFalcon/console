<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ApiError } from '../../api/types'
import {
  cancelWorkflowRun,
  getWorkflowRun,
  listAllWorkflowRuns,
  type GlobalWorkflowRunSummary,
  type WorkflowNodeRun,
  type WorkflowRunDetail,
} from '../../api/workflow'

const { t, te, locale } = useI18n()

/**
 * 将运行状态枚举值转换为本地化显示文本。
 *
 * @param status 状态字符串
 * @return 本地化状态文案
 */
function formatRunStatus(status: string): string {
  const key = `runStatus.${status.toUpperCase()}`
  return te(key) ? t(key) : status
}

const STATUS_OPTIONS = ['', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED'] as const

const runs = ref<GlobalWorkflowRunSummary[]>([])
const loading = ref(false)
const loadingDetail = ref(false)
const cancellingId = ref('')
const statusFilter = ref<(typeof STATUS_OPTIONS)[number]>('')
const selectedRun = ref<GlobalWorkflowRunSummary | null>(null)
const runDetail = ref<WorkflowRunDetail | null>(null)
const expandedNodes = ref<Set<string>>(new Set())
const pageError = ref('')

// 过滤掉本次运行未激活的触发器节点（如多触发器场景下处于 SKIPPED 的其他触发器）
const visibleNodes = computed(() =>
  (runDetail.value?.nodes ?? []).filter(
    (nodeRun) =>
      !(nodeRun.nodeType.startsWith('trigger.') && nodeRun.status.toUpperCase() === 'SKIPPED'),
  ),
)

/**
 * 判断运行状态是否仍处于非终态。
 *
 * @param status 运行状态字符串
 * @return 运行中或排队中返回 true
 */
function isActiveStatus(status: string): boolean {
  const upper = status.toUpperCase()
  return upper === 'RUNNING' || upper === 'PENDING' || upper === 'QUEUED'
}

/**
 * 映射运行状态为页面样式类名。
 *
 * @param status 运行状态字符串
 * @return 对应的样式类名
 */
function statusClass(status: string): string {
  const upper = status.toUpperCase()
  if (upper === 'SUCCEEDED') return 'is-ok'
  if (upper === 'FAILED') return 'is-err'
  if (upper === 'RUNNING') return 'is-run'
  if (upper === 'SKIPPED') return 'is-skip'
  return 'is-off'
}

/**
 * 将 Unix 秒级时间戳格式化为完整日期时间。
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
 * 将 Unix 秒级时间戳格式化为列表用紧凑时间。
 *
 * @param timestampSec Unix 秒级时间戳
 * @return 不含年份的本地化时间字符串
 */
function formatShortTime(timestampSec: number): string {
  return new Intl.DateTimeFormat(locale.value, {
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
 * @param finishedAt 结束时间戳（秒），为空时按当前时间估算
 * @return 格式化后的耗时文本
 */
function formatDuration(startedAt: number, finishedAt: number | null): string {
  const end = finishedAt ?? Math.floor(Date.now() / 1000)
  const seconds = Math.max(0, end - startedAt)
  if (seconds < 60) {
    return `${seconds}s`
  }
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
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
 * 判断节点运行记录是否包含可展开的日志或错误信息。
 *
 * @param nodeRun 节点运行记录
 * @return 存在错误或输出时返回 true
 */
function hasStepDetails(nodeRun: WorkflowNodeRun): boolean {
  return Boolean(nodeRun.error || nodeRun.output)
}

/**
 * 将节点输出对象格式化为易读的终端日志文本。
 *
 * @param output 节点输出对象
 * @return 格式化后的输出文本
 */
function formatStepOutput(output: Record<string, unknown>): string {
  const parts: string[] = []
  if (typeof output.exitCode === 'number') {
    parts.push(`${t('workflows.runs.exitCode')}: ${output.exitCode}`)
  }
  if (typeof output.stdout === 'string' && output.stdout.length > 0) {
    parts.push(output.stdout.trimEnd())
  }
  if (typeof output.stderr === 'string' && output.stderr.length > 0) {
    parts.push(`[stderr]\n${output.stderr.trimEnd()}`)
  }
  if (typeof output.branch === 'boolean' || typeof output.branch === 'string') {
    const conditionParts = [output.left, output.operator, output.right]
      .filter((v) => v !== undefined && v !== null)
      .map((v) => String(v))
    const detail = conditionParts.length > 0 ? ` (${conditionParts.join(' ')})` : ''
    parts.push(`branch: ${output.branch}${detail}`)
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

let pollTimer: number | null = null
let pollingBusy = false
let unmounted = false

/**
 * 选中运行记录并加载其节点执行步骤详情。
 *
 * @param item 运行摘要记录
 * @param silent 是否静默刷新（不展示加载态并保留展开状态）
 * @return 异步操作 Promise
 */
async function selectRun(item: GlobalWorkflowRunSummary, silent = false): Promise<void> {
  selectedRun.value = item
  if (!silent) {
    loadingDetail.value = true
  }
  pageError.value = ''

  try {
    const detail = await getWorkflowRun(item.workflowId, item.runId)
    runDetail.value = detail
    if (!silent) {
      // 默认仅展开失败或运行中的步骤，成功与跳过步骤保持折叠
      const autoExpanded = new Set<string>()
      for (const nodeRun of detail.nodes) {
        if (
          (nodeRun.status === 'FAILED' || nodeRun.status === 'RUNNING') &&
          hasStepDetails(nodeRun)
        ) {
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
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to load run tasks'
    }
  } finally {
    if (!silent) {
      loadingDetail.value = false
    }
  }
}

/**
 * 加载全局工作流运行记录列表并同步当前选中详情。
 *
 * @param silent 是否静默刷新（不闪烁加载状态）
 * @return 异步操作 Promise
 */
async function loadRuns(silent = false): Promise<void> {
  if (silent && (loading.value || pollingBusy)) {
    return
  }
  if (silent) {
    pollingBusy = true
  } else {
    loading.value = true
  }
  pageError.value = ''

  try {
    runs.value =
      (await listAllWorkflowRuns({
        status: statusFilter.value || undefined,
        limit: 50,
      })) ?? []
    const currentId = selectedRun.value?.runId
    const matched = currentId ? runs.value.find((item) => item.runId === currentId) : undefined
    const target = matched ?? runs.value[0] ?? null
    if (target) {
      await selectRun(target, silent && Boolean(matched))
    } else {
      selectedRun.value = null
      runDetail.value = null
    }
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to load executions'
    }
  } finally {
    if (silent) {
      pollingBusy = false
    } else {
      loading.value = false
    }
  }
}

/**
 * 切换状态筛选条件并重新加载运行记录。
 *
 * @param nextStatus 目标筛选状态
 * @return 异步操作 Promise
 */
async function handleSelectStatus(nextStatus: (typeof STATUS_OPTIONS)[number]): Promise<void> {
  statusFilter.value = nextStatus
  await loadRuns()
}

/**
 * 取消正在运行的工作流实例并更新列表与详情状态。
 *
 * @param item 待取消的运行摘要记录
 * @return 异步操作 Promise
 */
async function handleCancel(item: GlobalWorkflowRunSummary): Promise<void> {
  cancellingId.value = item.runId
  pageError.value = ''

  try {
    const updated = await cancelWorkflowRun(item.workflowId, item.runId)
    runs.value = runs.value.map((row) =>
      row.runId === updated.runId
        ? { ...row, status: updated.status, error: updated.error, finishedAt: updated.finishedAt }
        : row,
    )
    if (runDetail.value?.runId === updated.runId) {
      runDetail.value = updated
    }
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to cancel run'
    }
  } finally {
    cancellingId.value = ''
  }
}

/**
 * 清理后台静默轮询定时器。
 *
 * @return 无返回值
 */
function stopPolling(): void {
  if (pollTimer !== null) {
    window.clearTimeout(pollTimer)
    pollTimer = null
  }
}

/**
 * 按当前是否存在运行中任务动态安排下一次静默轮询。
 *
 * @return 无返回值
 */
function scheduleNextPoll(): void {
  if (unmounted) {
    return
  }
  stopPolling()
  const hasActive = runs.value.some((item) => isActiveStatus(item.status))
  const delayMs = hasActive ? 3000 : 5000
  pollTimer = window.setTimeout(() => {
    void loadRuns(true).finally(() => {
      scheduleNextPoll()
    })
  }, delayMs)
}

onMounted(() => {
  unmounted = false
  void loadRuns().finally(() => {
    scheduleNextPoll()
  })
})

onBeforeUnmount(() => {
  unmounted = true
  stopPolling()
})
</script>

<template>
  <div>
    <header class="exec-header">
      <div class="header-left">
        <h1 class="exec-title">{{ t('executions.title') }}</h1>
        <span class="exec-count tabular">{{
          t('executions.count', { count: runs.length }, runs.length)
        }}</span>
      </div>

      <div class="header-actions">
        <div class="filter-pills" role="group" aria-label="Status Filter">
          <button
            v-for="opt in STATUS_OPTIONS"
            :key="opt || 'ALL'"
            type="button"
            class="filter-pill"
            :class="{ 'is-active': statusFilter === opt }"
            @click="handleSelectStatus(opt)"
          >
            {{ opt || t('executions.allStatuses') }}
          </button>
        </div>

        <button
          type="button"
          class="refresh-btn"
          :disabled="loading"
          @click="loadRuns(runs.length > 0)"
        >
          {{ t('executions.refresh') }}
        </button>
      </div>
    </header>

    <p v-if="pageError" class="page-error" role="alert">
      {{ pageError }}
    </p>

    <div class="exec-split">
      <aside class="exec-sidebar" aria-label="Execution Runs">
        <header class="sidebar-head">
          <span class="sidebar-title">{{ t('workflows.runs.title') }}</span>
          <span class="sidebar-count mono tabular">{{ runs.length }}</span>
        </header>

        <div v-if="loading && runs.length === 0" class="state-box">
          {{ t('executions.loading') }}
        </div>

        <div v-else-if="runs.length === 0" class="state-box">
          {{ t('executions.empty') }}
        </div>

        <ul v-else class="runs-list">
          <li v-for="item in runs" :key="item.runId">
            <button
              type="button"
              class="run-item"
              :class="{ 'is-selected': selectedRun?.runId === item.runId }"
              @click="selectRun(item)"
            >
              <div class="run-item-top">
                <span class="run-title-group">
                  <span class="status-dot" :class="statusClass(item.status)" />
                  <span class="run-wf-name">{{ item.workflowName }}</span>
                  <span v-if="item.runName || item.runNumber" class="run-name-tag mono">
                    {{ item.runName || `#${item.runNumber}` }}
                  </span>
                </span>
                <span class="run-duration mono tabular">
                  {{ formatDuration(item.startedAt, item.finishedAt) }}
                </span>
              </div>
              <div class="run-item-mid">
                <span class="run-meta-left">
                  <span>{{ formatRunStatus(item.status) }}</span>
                  <template v-if="item.triggerType">
                    · {{ formatTriggerType(item.triggerType) }}
                  </template>
                </span>
                <span class="run-time mono tabular">{{ formatShortTime(item.startedAt) }}</span>
              </div>
            </button>
          </li>
        </ul>
      </aside>

      <section class="exec-detail" aria-label="Execution Tasks">
        <div v-if="loadingDetail && !runDetail" class="state-box">
          {{ t('workflows.runs.detailLoading') }}
        </div>

        <div v-else-if="!runDetail || !selectedRun" class="state-box">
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
                <span>{{ formatRunStatus(runDetail.status) }}</span>
              </span>
              <RouterLink
                :to="{ name: 'workflow-editor', params: { id: selectedRun.workflowId } }"
                class="wf-link"
              >
                {{ selectedRun.workflowName }} →
              </RouterLink>
              <button
                v-if="isActiveStatus(runDetail.status)"
                type="button"
                class="cancel-run-btn"
                :disabled="cancellingId === runDetail.runId"
                @click="handleCancel(selectedRun)"
              >
                {{ t('workflows.runs.cancel') }}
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

            <p v-if="runDetail.error" class="summary-error" role="alert">
              {{ runDetail.error }}
            </p>
          </section>

          <section class="steps-card">
            <header class="steps-head">
              <h2 class="steps-title">{{ t('workflows.runs.nodesTitle') }}</h2>
              <span class="steps-count mono tabular">{{ visibleNodes.length }}</span>
            </header>

            <div v-if="visibleNodes.length === 0" class="state-box">
              {{ t('workflows.runs.noNodes') }}
            </div>

            <ul v-else class="steps-list">
              <li
                v-for="nodeRun in visibleNodes"
                :key="nodeRun.nodeId"
                class="step-item"
                :class="statusClass(nodeRun.status)"
              >
                <button
                  type="button"
                  class="step-header"
                  :disabled="!hasStepDetails(nodeRun)"
                  @click="toggleNodeExpand(nodeRun.nodeId)"
                >
                  <div class="step-left">
                    <span
                      v-if="hasStepDetails(nodeRun)"
                      class="step-chevron"
                      :class="{ expanded: expandedNodes.has(nodeRun.nodeId) }"
                    >
                      ▸
                    </span>
                    <span v-else class="step-chevron placeholder" />
                    <span class="step-name">{{ nodeRun.nodeLabel || nodeRun.nodeId }}</span>
                  </div>

                  <div class="step-right">
                    <span v-if="nodeRun.startedAt !== null" class="step-duration mono tabular">
                      {{ formatDuration(nodeRun.startedAt, nodeRun.finishedAt) }}
                    </span>
                  </div>
                </button>

                <div
                  v-if="expandedNodes.has(nodeRun.nodeId) && hasStepDetails(nodeRun)"
                  class="step-details"
                >
                  <p v-if="nodeRun.error" class="step-error">{{ nodeRun.error }}</p>
                  <pre v-if="nodeRun.output" class="step-output mono">{{
                    formatStepOutput(nodeRun.output)
                  }}</pre>
                </div>
              </li>
            </ul>
          </section>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.exec-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 20px;
}

.header-left {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.exec-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: #111827;
}

.exec-count {
  font-size: 13px;
  color: #6b7280;
}

.header-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.filter-pills {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  background-color: #f3f4f6;
  border-radius: 8px;
}

.filter-pill {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #4b5563;
  background: transparent;
  border: none;
  border-radius: 6px;
  cursor: pointer;
}

.filter-pill.is-active {
  color: #111827;
  background-color: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

.refresh-btn {
  height: 34px;
  padding: 0 14px;
  font-size: 13px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
}

.page-error {
  margin: 0 0 16px;
  padding: 10px 14px;
  font-size: 13px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.exec-split {
  display: grid;
  grid-template-columns: 310px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.exec-sidebar,
.summary-card,
.steps-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
}

.sidebar-head {
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #fafafa;
  border-bottom: 1px solid #e5e7eb;
}

.sidebar-title {
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.sidebar-count {
  font-size: 12px;
  color: #6b7280;
}

.runs-list {
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 620px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: #d1d5db transparent;
}

.runs-list::-webkit-scrollbar {
  width: 5px;
}

.runs-list::-webkit-scrollbar-track {
  background: transparent;
}

.runs-list::-webkit-scrollbar-thumb {
  background-color: #d1d5db;
  border-radius: 9999px;
}

.runs-list li + li {
  border-top: 1px solid #f3f4f6;
}

.run-item {
  width: 100%;
  padding: 11px 14px 11px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
  background: transparent;
  border: none;
  border-left: 3px solid transparent;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}

.run-item:hover {
  background-color: #f9fafb;
}

.run-item.is-selected {
  background-color: #eff6ff;
  border-left-color: #2563eb;
}

.run-item-top,
.run-item-mid {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.run-title-group {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.run-wf-name {
  font-size: 13px;
  font-weight: 500;
  color: #111827;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.run-item.is-selected .run-wf-name {
  font-weight: 600;
}

.run-duration {
  font-size: 11px;
  color: #6b7280;
  flex-shrink: 0;
}

.run-meta-left {
  font-size: 11px;
  color: #6b7280;
}

.run-time {
  font-size: 11px;
  color: #9ca3af;
  flex-shrink: 0;
}

.exec-detail {
  min-width: 0;
}

.detail-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.summary-card {
  padding: 16px 20px;
}

.summary-top {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  font-size: 12px;
  font-weight: 600;
  background-color: #f3f4f6;
  border-radius: 9999px;
}

.run-name-tag {
  font-size: 11px;
  color: #6b7280;
  flex-shrink: 0;
}

.summary-run-name {
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.wf-link {
  font-size: 13px;
  font-weight: 500;
  color: #2563eb;
  text-decoration: none;
}

.wf-link:hover {
  text-decoration: underline;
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

.summary-metrics {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.metric-item dt {
  font-size: 11px;
  color: #6b7280;
  margin-bottom: 2px;
}

.metric-item dd {
  margin: 0;
  font-size: 12px;
  color: #111827;
  overflow: hidden;
  text-overflow: ellipsis;
}

.summary-error {
  margin: 12px 0 0;
  padding: 8px 10px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border-radius: 6px;
}

.steps-head {
  padding: 12px 20px;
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

.steps-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.step-item {
  border-left: 3px solid transparent;
  transition: background-color 0.15s ease;
}

.step-item + .step-item {
  border-top: 1px solid #e5e7eb;
}

.step-item.is-ok {
  background-color: #f0fdf4;
  border-left-color: #16a34a;
}

.step-item.is-err {
  background-color: #fef2f2;
  border-left-color: #dc2626;
}

.step-item.is-run {
  background-color: #eff6ff;
  border-left-color: #2563eb;
}

.step-item.is-skip,
.step-item.is-off {
  background-color: #f9fafb;
  border-left-color: #d1d5db;
}

.step-item.is-skip .step-name,
.step-item.is-off .step-name {
  color: #6b7280;
}

.step-header {
  width: 100%;
  padding: 10px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: transparent;
  border: none;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.step-item.is-ok .step-header:hover:not(:disabled) {
  background-color: #dcfce7;
}

.step-item.is-err .step-header:hover:not(:disabled) {
  background-color: #fee2e2;
}

.step-item.is-run .step-header:hover:not(:disabled) {
  background-color: #dbeafe;
}

.step-item.is-skip .step-header:hover:not(:disabled),
.step-item.is-off .step-header:hover:not(:disabled) {
  background-color: #f3f4f6;
}

.step-header:disabled {
  cursor: default;
}

.step-left,
.step-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.step-chevron {
  width: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  color: #6b7280;
  transition: transform 0.15s ease;
}

.step-chevron.expanded {
  transform: rotate(90deg);
}

.step-chevron.placeholder {
  visibility: hidden;
}

.step-name {
  font-size: 13px;
  font-weight: 500;
  color: #111827;
}

.step-duration {
  font-size: 12px;
  color: #6b7280;
}

.step-details {
  padding: 4px 16px 12px 38px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.step-error {
  margin: 0;
  font-size: 12px;
  color: #dc2626;
}

.step-output {
  margin: 0;
  padding: 10px 12px;
  font-size: 12px;
  line-height: 1.5;
  color: #f9fafb;
  background-color: #111827;
  border-radius: 6px;
  overflow-x: auto;
  white-space: pre-wrap;
}

.state-box {
  padding: 36px 20px;
  text-align: center;
  font-size: 13px;
  color: #6b7280;
}

.status-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background-color: #9ca3af;
}

.status-dot.is-ok {
  background-color: #16a34a;
}

.status-dot.is-err {
  background-color: #dc2626;
}

.status-dot.is-run {
  background-color: #2563eb;
}

.status-dot.is-skip {
  background-color: transparent;
  border: 1.5px solid #9ca3af;
}

@media (max-width: 960px) {
  .exec-split {
    grid-template-columns: 1fr;
  }
}
</style>
