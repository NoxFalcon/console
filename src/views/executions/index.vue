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

type FilterMenuKind = 'workflow' | 'trigger' | 'status' | null

const { t, locale } = useI18n()

const STATUS_OPTIONS = ['', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED'] as const
const TRIGGER_OPTIONS = ['', 'trigger.manual', 'trigger.schedule'] as const

const runs = ref<GlobalWorkflowRunSummary[]>([])
const loading = ref(false)
const loadingDetail = ref(false)
const cancellingId = ref('')
const searchQuery = ref('')
const statusFilter = ref<(typeof STATUS_OPTIONS)[number]>('')
const workflowFilter = ref('')
const triggerFilter = ref('')
const openMenu = ref<FilterMenuKind>(null)
const toolbarRef = ref<HTMLElement | null>(null)
const selectedRun = ref<GlobalWorkflowRunSummary | null>(null)
const runDetail = ref<WorkflowRunDetail | null>(null)
const expandedNodes = ref<Set<string>>(new Set())
const pageError = ref('')

let pollTimer: number | null = null
let pollingBusy = false
let unmounted = false

// 从已加载的运行记录中提取去重工作流列表供筛选
const workflowOptions = computed(() => {
  const map = new Map<string, string>()
  for (const item of runs.value) {
    if (!map.has(item.workflowId)) {
      map.set(item.workflowId, item.workflowName)
    }
  }
  return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
})

// 按搜索关键词、工作流、触发方式及状态过滤运行列表
const filteredRuns = computed(() => {
  const keyword = searchQuery.value.trim().toLowerCase()
  return runs.value.filter((item) => {
    if (workflowFilter.value && item.workflowId !== workflowFilter.value) {
      return false
    }
    if (triggerFilter.value && item.triggerType !== triggerFilter.value) {
      return false
    }
    if (!keyword) {
      return true
    }
    const nameMatch = (item.runName ?? '').toLowerCase().includes(keyword)
    const wfMatch = item.workflowName.toLowerCase().includes(keyword)
    const numMatch = item.runNumber ? `#${item.runNumber}`.includes(keyword) : false
    return nameMatch || wfMatch || numMatch
  })
})

const autoRefreshSeconds = computed(() =>
  runs.value.some((item) => isActiveStatus(item.status)) ? 3 : 5,
)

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
  if (upper === 'RUNNING' || upper === 'PENDING' || upper === 'QUEUED') return 'is-run'
  if (upper === 'SKIPPED') return 'is-skip'
  return 'is-off'
}

/**
 * 映射运行状态为紧凑状态图标字符。
 *
 * @param status 运行状态字符串
 * @return 状态图标文本
 */
function statusGlyph(status: string): string {
  const upper = status.toUpperCase()
  if (upper === 'SUCCEEDED') return '✓'
  if (upper === 'FAILED') return '✕'
  if (upper === 'RUNNING' || upper === 'PENDING' || upper === 'QUEUED') return '●'
  return '−'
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
 * 生成单次运行的主标题（优先单次运行名称，否则显示工作流名称）。
 *
 * @param item 全局运行摘要记录
 * @return 主标题文本
 */
function formatRunHeading(item: GlobalWorkflowRunSummary): string {
  if (item.runName && item.runName !== `#${item.runNumber}`) {
    return item.runName
  }
  if (item.runNumber) {
    return `${item.workflowName} #${item.runNumber}`
  }
  return item.runName || item.workflowName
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

/**
 * 切换顶部列表筛选下拉菜单的展开状态。
 *
 * @param kind 目标菜单类型
 * @return 无返回值
 */
function toggleFilterMenu(kind: Exclude<FilterMenuKind, null>): void {
  openMenu.value = openMenu.value === kind ? null : kind
}

/**
 * 选择工作流筛选条件并关闭菜单。
 *
 * @param workflowId 工作流 ID，空字符串表示全部
 * @return 无返回值
 */
function selectWorkflowFilter(workflowId: string): void {
  workflowFilter.value = workflowId
  openMenu.value = null
}

/**
 * 选择触发方式筛选条件并关闭菜单。
 *
 * @param triggerType 触发器类型，空字符串表示全部
 * @return 无返回值
 */
function selectTriggerFilter(triggerType: string): void {
  triggerFilter.value = triggerType
  openMenu.value = null
}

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
 * 从运行详情返回全部运行列表视图。
 *
 * @return 无返回值
 */
function handleBackToList(): void {
  selectedRun.value = null
  runDetail.value = null
  expandedNodes.value = new Set()
}

/**
 * 加载全局工作流运行记录列表，并在详情态下同步刷新当前选中运行。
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
        limit: 100,
      })) ?? []
    if (selectedRun.value) {
      const matched = runs.value.find((item) => item.runId === selectedRun.value?.runId)
      if (matched) {
        await selectRun(matched, true)
      }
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
  openMenu.value = null
  await loadRuns(runs.value.length > 0)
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
 * 点击筛选器外部区域时关闭下拉菜单。
 *
 * @param event 鼠标点击事件
 * @return 无返回值
 */
function handleDocumentClick(event: MouseEvent): void {
  if (!openMenu.value) {
    return
  }
  const target = event.target as Node | null
  if (toolbarRef.value && target && !toolbarRef.value.contains(target)) {
    openMenu.value = null
  }
}

/**
 * 按下 Esc 键时关闭下拉菜单。
 *
 * @param event 键盘事件
 * @return 无返回值
 */
function handleDocumentKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && openMenu.value) {
    openMenu.value = null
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
  const delayMs = autoRefreshSeconds.value * 1000
  pollTimer = window.setTimeout(() => {
    void loadRuns(true).finally(() => {
      scheduleNextPoll()
    })
  }, delayMs)
}

onMounted(() => {
  unmounted = false
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleDocumentKeydown)
  void loadRuns().finally(() => {
    scheduleNextPoll()
  })
})

onBeforeUnmount(() => {
  unmounted = true
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleDocumentKeydown)
  stopPolling()
})
</script>

<template>
  <div>
    <!-- 详情态：全宽展示单次运行摘要与执行步骤 -->
    <template v-if="selectedRun">
      <header class="detail-topbar">
        <div class="detail-topbar-left">
          <button type="button" class="back-btn" @click="handleBackToList">
            ← {{ t('executions.backToList') }}
          </button>
          <span class="detail-divider" />
          <h1 class="detail-title">{{ formatRunHeading(selectedRun) }}</h1>
          <RouterLink
            :to="{ name: 'workflow-editor', params: { id: selectedRun.workflowId } }"
            class="wf-link"
          >
            {{ selectedRun.workflowName }} →
          </RouterLink>
        </div>

        <div class="detail-topbar-actions">
          <button
            v-if="runDetail && isActiveStatus(runDetail.status)"
            type="button"
            class="cancel-run-btn"
            :disabled="cancellingId === runDetail.runId"
            @click="handleCancel(selectedRun)"
          >
            {{ t('workflows.runs.cancel') }}
          </button>
          <button
            type="button"
            class="refresh-btn"
            :disabled="loadingDetail"
            @click="selectRun(selectedRun, true)"
          >
            {{ t('executions.refresh') }}
          </button>
        </div>
      </header>

      <p v-if="pageError" class="page-error" role="alert">
        {{ pageError }}
      </p>

      <div v-if="loadingDetail && !runDetail" class="panel-card state-box">
        {{ t('workflows.runs.detailLoading') }}
      </div>

      <div v-else-if="runDetail" class="detail-stack">
        <section class="panel-card summary-card">
          <div class="summary-strip">
            <span class="summary-status">
              <span class="action-badge" :class="statusClass(runDetail.status)">
                {{ statusGlyph(runDetail.status) }}
              </span>
              <span class="mono">{{ runDetail.status }}</span>
            </span>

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
          </div>

          <p v-if="runDetail.error" class="summary-error" role="alert">
            {{ runDetail.error }}
          </p>
        </section>

        <section class="panel-card steps-card">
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
    </template>

    <!-- 列表态：全宽运行列表 -->
    <template v-else>
      <header class="exec-header">
        <h1 class="exec-title">{{ t('executions.title') }}</h1>
        <button
          type="button"
          class="refresh-btn"
          :disabled="loading"
          @click="loadRuns(runs.length > 0)"
        >
          {{ t('executions.refresh') }}
        </button>
      </header>

      <div class="search-row">
        <input
          v-model="searchQuery"
          type="search"
          class="search-input"
          :placeholder="t('executions.searchPlaceholder')"
        />
      </div>

      <p v-if="pageError" class="page-error" role="alert">
        {{ pageError }}
      </p>

      <section class="panel-card runs-panel" aria-label="Execution Runs">
        <header ref="toolbarRef" class="panel-toolbar">
          <div class="toolbar-left">
            <span class="toolbar-count tabular">
              {{ t('executions.count', { count: filteredRuns.length }) }}
            </span>
            <span class="toolbar-autorefresh mono tabular">
              {{ t('executions.autoRefresh', { seconds: autoRefreshSeconds }) }}
            </span>
          </div>

          <div class="toolbar-filters">
            <div class="filter-dropdown">
              <button
                type="button"
                class="filter-btn"
                :class="{
                  'is-active': Boolean(workflowFilter),
                  'is-open': openMenu === 'workflow',
                }"
                @click="toggleFilterMenu('workflow')"
              >
                <span>{{ t('executions.filterWorkflow') }}</span>
                <span class="filter-caret">▾</span>
              </button>
              <ul v-if="openMenu === 'workflow'" class="filter-menu" role="listbox">
                <li>
                  <button
                    type="button"
                    class="filter-option"
                    :class="{ 'is-selected': workflowFilter === '' }"
                    @click="selectWorkflowFilter('')"
                  >
                    <span>{{ t('executions.allWorkflows') }}</span>
                    <span v-if="workflowFilter === ''" class="option-check">✓</span>
                  </button>
                </li>
                <li v-for="wf in workflowOptions" :key="wf.id">
                  <button
                    type="button"
                    class="filter-option"
                    :class="{ 'is-selected': workflowFilter === wf.id }"
                    @click="selectWorkflowFilter(wf.id)"
                  >
                    <span class="option-text">{{ wf.name }}</span>
                    <span v-if="workflowFilter === wf.id" class="option-check">✓</span>
                  </button>
                </li>
              </ul>
            </div>

            <div class="filter-dropdown">
              <button
                type="button"
                class="filter-btn"
                :class="{ 'is-active': Boolean(triggerFilter), 'is-open': openMenu === 'trigger' }"
                @click="toggleFilterMenu('trigger')"
              >
                <span>{{ t('executions.filterTrigger') }}</span>
                <span class="filter-caret">▾</span>
              </button>
              <ul v-if="openMenu === 'trigger'" class="filter-menu" role="listbox">
                <li v-for="opt in TRIGGER_OPTIONS" :key="opt || 'all'">
                  <button
                    type="button"
                    class="filter-option"
                    :class="{ 'is-selected': triggerFilter === opt }"
                    @click="selectTriggerFilter(opt)"
                  >
                    <span>{{ opt ? formatTriggerType(opt) : t('executions.allTriggers') }}</span>
                    <span v-if="triggerFilter === opt" class="option-check">✓</span>
                  </button>
                </li>
              </ul>
            </div>

            <div class="filter-dropdown">
              <button
                type="button"
                class="filter-btn"
                :class="{ 'is-active': Boolean(statusFilter), 'is-open': openMenu === 'status' }"
                @click="toggleFilterMenu('status')"
              >
                <span>{{ t('executions.filterStatus') }}</span>
                <span class="filter-caret">▾</span>
              </button>
              <ul v-if="openMenu === 'status'" class="filter-menu" role="listbox">
                <li v-for="opt in STATUS_OPTIONS" :key="opt || 'all'">
                  <button
                    type="button"
                    class="filter-option"
                    :class="{ 'is-selected': statusFilter === opt }"
                    @click="handleSelectStatus(opt)"
                  >
                    <span v-if="opt" class="status-dot" :class="statusClass(opt)" />
                    <span>{{ opt || t('executions.allStatuses') }}</span>
                    <span v-if="statusFilter === opt" class="option-check">✓</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </header>

        <div v-if="loading && runs.length === 0" class="state-box">
          {{ t('executions.loading') }}
        </div>

        <div v-else-if="filteredRuns.length === 0" class="state-box">
          {{ t('executions.empty') }}
        </div>

        <ul v-else class="gh-runs-list">
          <li v-for="item in filteredRuns" :key="item.runId" class="gh-run-item">
            <button type="button" class="gh-run-row" @click="selectRun(item)">
              <div class="gh-row-main">
                <span class="action-badge" :class="statusClass(item.status)">
                  {{ statusGlyph(item.status) }}
                </span>
                <div class="gh-row-text">
                  <div class="gh-row-title">{{ formatRunHeading(item) }}</div>
                  <div class="gh-row-sub">
                    <span>{{ item.workflowName }}</span>
                    <template v-if="item.runNumber">
                      <span class="mono">#{{ item.runNumber }}</span>
                    </template>
                    <template v-if="item.triggerType">
                      <span>· {{ formatTriggerType(item.triggerType) }}</span>
                    </template>
                  </div>
                </div>
              </div>

              <div class="gh-row-tags">
                <span
                  v-if="item.triggerType"
                  class="trigger-pill"
                  :class="item.triggerType === 'trigger.manual' ? 'is-manual' : 'is-schedule'"
                >
                  {{ formatTriggerType(item.triggerType) }}
                </span>
              </div>

              <div class="gh-row-meta">
                <span class="meta-time mono tabular">{{ formatShortTime(item.startedAt) }}</span>
                <span class="meta-duration mono tabular">
                  {{ formatDuration(item.startedAt, item.finishedAt) }}
                </span>
              </div>
            </button>

            <button
              v-if="isActiveStatus(item.status)"
              type="button"
              class="row-cancel-btn"
              :disabled="cancellingId === item.runId"
              @click.stop="handleCancel(item)"
            >
              {{ t('workflows.runs.cancel') }}
            </button>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.exec-header,
.detail-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}

.exec-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: #111827;
}

.detail-topbar-left,
.detail-topbar-actions {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.back-btn,
.refresh-btn {
  height: 30px;
  padding: 0 12px;
  font-size: 12px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
}

.back-btn:hover,
.refresh-btn:hover:not(:disabled) {
  background-color: #f9fafb;
  color: #111827;
}

.refresh-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.detail-divider {
  width: 1px;
  height: 16px;
  background-color: #e5e7eb;
}

.detail-title {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  color: #111827;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wf-link {
  font-size: 12px;
  font-weight: 500;
  color: #2563eb;
  text-decoration: none;
  white-space: nowrap;
}

.wf-link:hover {
  text-decoration: underline;
}

.search-row {
  margin-bottom: 14px;
}

.search-input {
  width: 100%;
  height: 36px;
  padding: 0 12px;
  font-size: 13px;
  color: #111827;
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  outline: none;
  box-sizing: border-box;
}

.search-input:focus {
  border-color: #2563eb;
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.12);
}

.page-error {
  margin: 0 0 14px;
  padding: 10px 14px;
  font-size: 13px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.panel-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: visible;
}

.panel-toolbar {
  padding: 10px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background-color: #f9fafb;
  border-bottom: 1px solid #e5e7eb;
  border-radius: 8px 8px 0 0;
}

.toolbar-left {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.toolbar-count {
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.toolbar-autorefresh {
  font-size: 12px;
  color: #6b7280;
}

.toolbar-filters {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.filter-dropdown {
  position: relative;
}

.filter-btn {
  height: 28px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 500;
  color: #4b5563;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
}

.filter-btn:hover,
.filter-btn.is-open {
  color: #111827;
  border-color: #d1d5db;
}

.filter-btn.is-active {
  color: #1d4ed8;
  background-color: #eff6ff;
  border-color: #bfdbfe;
}

.filter-caret {
  font-size: 10px;
  color: #6b7280;
}

.filter-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  min-width: 168px;
  max-height: 260px;
  overflow-y: auto;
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

.filter-option {
  width: 100%;
  padding: 6px 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #374151;
  background: transparent;
  border: none;
  border-radius: 6px;
  text-align: left;
  cursor: pointer;
}

.filter-option:hover {
  background-color: #f3f4f6;
}

.filter-option.is-selected {
  background-color: #eff6ff;
  color: #1d4ed8;
  font-weight: 500;
}

.option-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.option-check {
  margin-left: auto;
  font-size: 11px;
  color: #2563eb;
}

.gh-runs-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.gh-run-item {
  display: flex;
  align-items: center;
  border-bottom: 1px solid #e5e7eb;
  transition: background-color 0.12s ease;
}

.gh-run-item:last-child {
  border-bottom: none;
  border-radius: 0 0 8px 8px;
}

.gh-run-item:hover {
  background-color: #f9fafb;
}

.gh-run-row {
  flex: 1;
  min-width: 0;
  padding: 12px 16px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 132px;
  align-items: center;
  gap: 16px;
  background: transparent;
  border: none;
  text-align: left;
  cursor: pointer;
}

.gh-row-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.action-badge {
  width: 18px;
  height: 18px;
  margin-top: 2px;
  border-radius: 9999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  color: #ffffff;
  background-color: #9ca3af;
  flex-shrink: 0;
}

.action-badge.is-ok {
  background-color: #16a34a;
}

.action-badge.is-err {
  background-color: #dc2626;
}

.action-badge.is-run {
  background-color: #2563eb;
}

.action-badge.is-off,
.action-badge.is-skip {
  background-color: #9ca3af;
}

.gh-row-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gh-row-title {
  font-size: 14px;
  font-weight: 600;
  color: #111827;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gh-row-sub {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #6b7280;
}

.gh-row-tags {
  display: flex;
  align-items: center;
}

.trigger-pill {
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 500;
  border-radius: 9999px;
  white-space: nowrap;
}

.trigger-pill.is-manual {
  color: #1d4ed8;
  background-color: #eff6ff;
}

.trigger-pill.is-schedule {
  color: #4b5563;
  background-color: #f3f4f6;
}

.gh-row-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  font-size: 12px;
  color: #6b7280;
}

.meta-time {
  color: #4b5563;
}

.meta-duration {
  font-size: 11px;
  color: #6b7280;
}

.row-cancel-btn,
.cancel-run-btn {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
}

.row-cancel-btn {
  margin-right: 14px;
}

.row-cancel-btn:hover:not(:disabled),
.cancel-run-btn:hover:not(:disabled) {
  background-color: #fee2e2;
}

.detail-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.summary-card {
  padding: 16px 20px;
}

.summary-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
}

.summary-status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.summary-metrics {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 28px;
  flex-wrap: wrap;
}

.metric-item dt {
  font-size: 11px;
  color: #6b7280;
  margin-bottom: 2px;
}

.metric-item dd {
  margin: 0;
  font-size: 13px;
  color: #111827;
}

.summary-error {
  margin: 12px 0 0;
  padding: 8px 10px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border-radius: 6px;
}

.steps-card {
  overflow: hidden;
}

.steps-head {
  padding: 12px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #f9fafb;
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
  padding: 11px 16px;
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
  padding: 40px 20px;
  text-align: center;
  font-size: 13px;
  color: #6b7280;
}

.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background-color: #9ca3af;
  flex-shrink: 0;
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

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 760px) {
  .panel-toolbar {
    flex-direction: column;
    align-items: flex-start;
  }

  .gh-run-row {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .gh-row-tags {
    display: none;
  }
}
</style>
