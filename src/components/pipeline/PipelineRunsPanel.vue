<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PipelineRunItem, PipelineTaskRunItem } from '../../api/pipeline'
import PipelineStageGraph, {
  type PipelineStageItem,
  type PipelineStageStatus,
} from './PipelineStageGraph.vue'

interface Props {
  runs: PipelineRunItem[]
  loading?: boolean
  selectedRunId?: string | null
  cancellingRunId?: string | null
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  selectedRunId: null,
  cancellingRunId: null,
})

const emit = defineEmits<{
  'update:selectedRunId': [runId: string | null]
  'cancel-run': [runId: string]
}>()

const { t, te, locale } = useI18n()

const expandedTaskIds = ref<Record<string, boolean>>({})

const activeRun = computed<PipelineRunItem | null>(() => {
  if (!props.selectedRunId) {
    return null
  }
  return props.runs.find((item) => item.runId === props.selectedRunId) ?? null
})

const activeRunIndex = computed<number>(() => {
  if (!activeRun.value) {
    return -1
  }
  return props.runs.findIndex((item) => item.runId === activeRun.value?.runId)
})

const activeBuildNumber = computed<number>(() =>
  activeRunIndex.value >= 0 ? props.runs.length - activeRunIndex.value : 0,
)

watch(
  () => activeRun.value?.runId,
  () => {
    syncDefaultExpandedSteps(activeRun.value?.tasks ?? [])
  },
  { immediate: true },
)

watch(
  () => activeRun.value?.tasks.map((task) => `${task.id}:${task.status}`).join(','),
  () => {
    const tasks = activeRun.value?.tasks ?? []
    for (const task of tasks) {
      if (
        (task.status === 'FAILED' || task.status === 'RUNNING') &&
        expandedTaskIds.value[task.id] === undefined
      ) {
        expandedTaskIds.value[task.id] = true
      }
    }
  },
)

const stageItems = computed<PipelineStageItem[]>(() => {
  const tasks = activeRun.value?.tasks ?? []
  return tasks.map((task) => ({
    id: task.id,
    name: task.taskName,
    status: mapStageStatus(task.status),
    durationText: formatStepDuration(task.startedAt, task.finishedAt),
    subtitle:
      task.exitCode !== null
        ? t('pipelines.detail.runsPanel.exitCode', { code: task.exitCode })
        : task.script.split('\n')[0] || '',
  }))
})

const allStepsExpanded = computed<boolean>(() => {
  const tasks = activeRun.value?.tasks ?? []
  return tasks.length > 0 && tasks.every((task) => Boolean(expandedTaskIds.value[task.id]))
})

/**
 * 选中指定运行记录并进入全宽构建详情视图。
 *
 * @param runId 运行唯一标识
 * @return 无返回值
 */
function selectRun(runId: string): void {
  emit('update:selectedRunId', runId)
}

/**
 * 返回全宽构建历史列表视图。
 *
 * @return 无返回值
 */
function backToList(): void {
  emit('update:selectedRunId', null)
}

/**
 * 为当前选中的运行记录初始化步骤默认展开状态（失败、运行中或步骤较少时默认展开）。
 *
 * @param tasks 当前运行的任务步骤列表
 * @return 无返回值
 */
function syncDefaultExpandedSteps(tasks: PipelineTaskRunItem[]): void {
  const next: Record<string, boolean> = {}
  const autoExpandAll = tasks.length <= 3
  for (const task of tasks) {
    next[task.id] = autoExpandAll || task.status === 'FAILED' || task.status === 'RUNNING'
  }
  expandedTaskIds.value = next
}

/**
 * 切换单个任务步骤的展开或折叠状态。
 *
 * @param taskId 任务步骤记录 ID
 * @return 无返回值
 */
function toggleTaskStep(taskId: string): void {
  expandedTaskIds.value[taskId] = !expandedTaskIds.value[taskId]
}

/**
 * 全部展开或全部收起当前运行下的任务步骤日志。
 *
 * @return 无返回值
 */
function toggleAllSteps(): void {
  const tasks = activeRun.value?.tasks ?? []
  const target = !allStepsExpanded.value
  const next: Record<string, boolean> = {}
  for (const task of tasks) {
    next[task.id] = target
  }
  expandedTaskIds.value = next
}

/**
 * 将后端任务状态映射为阶段图组件支持的状态枚举。
 *
 * @param status 任务执行状态
 * @return 阶段图状态值
 */
function mapStageStatus(status: string): PipelineStageStatus {
  const upper = status.toUpperCase()
  if (upper === 'SUCCEEDED') return 'succeeded'
  if (upper === 'FAILED' || upper === 'TIMED_OUT') return 'failed'
  if (upper === 'RUNNING' || upper === 'DISPATCHED') return 'running'
  if (upper === 'CANCELLED') return 'skipped'
  return 'pending'
}

/**
 * 将运行或步骤状态枚举值映射为本地化文本。
 *
 * @param status 状态枚举名
 * @return 本地化状态文案
 */
function formatStatus(status: string): string {
  const upper = status.toUpperCase()
  const key = `runStatus.${upper}`
  return te(key) ? t(key) : status
}

/**
 * 返回运行或步骤状态对应的视觉样式类名。
 *
 * @param status 状态枚举名
 * @return 样式类名
 */
function statusClass(status: string): string {
  const upper = status.toUpperCase()
  if (upper === 'SUCCEEDED') return 'is-succeeded'
  if (upper === 'FAILED' || upper === 'TIMED_OUT') return 'is-failed'
  if (upper === 'RUNNING' || upper === 'DISPATCHED') return 'is-running'
  if (upper === 'CANCELLED') return 'is-cancelled'
  return 'is-queued'
}

/**
 * 将 Unix 秒级时间戳格式化为紧凑本地日期时间字符串。
 *
 * @param timestampSec Unix 秒级时间戳
 * @return 本地化时间文本
 */
function formatTimestamp(timestampSec: number): string {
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
 * 格式化运行总耗时（毫秒）。
 *
 * @param durationMs 耗时毫秒数
 * @return 格式化耗时文本
 */
function formatRunDuration(durationMs: number | null): string {
  if (durationMs === null) {
    return '—'
  }
  if (durationMs < 1000) {
    return `${durationMs}ms`
  }
  return `${(durationMs / 1000).toFixed(2)}s`
}

/**
 * 计算并格式化单个任务步骤耗时。
 *
 * @param startedAt 开始时间（Unix 秒）
 * @param finishedAt 完成时间（Unix 秒）
 * @return 格式化耗时文本
 */
function formatStepDuration(startedAt: number, finishedAt: number | null): string {
  if (finishedAt === null) {
    return '—'
  }
  const seconds = Math.max(0, finishedAt - startedAt)
  if (seconds === 0) {
    return '<1s'
  }
  if (seconds < 60) {
    return `${seconds}s`
  }
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

/**
 * 判断步骤是否存在可展示的控制台输出内容。
 *
 * @param task 任务步骤记录
 * @return 是否存在输出或错误文本
 */
function hasConsoleOutput(task: PipelineTaskRunItem): boolean {
  return Boolean(task.stdout || task.stderr || task.errorMessage)
}

/**
 * 判断运行是否处于可取消状态（排队中或运行中）。
 *
 * @param status 运行状态枚举名
 * @return 可取消返回 `true`
 */
function canCancelRun(status: string): boolean {
  const upper = status.toUpperCase()
  return upper === 'QUEUED' || upper === 'RUNNING'
}
</script>

<template>
  <div class="runs-panel">
    <div v-if="loading && runs.length === 0" class="runs-empty-card">
      {{ t('pipelines.detail.runsLoading') }}
    </div>

    <div v-else-if="runs.length === 0" class="runs-empty-card">
      {{ t('pipelines.detail.runsEmpty') }}
    </div>

    <div v-else-if="!activeRun" class="runs-list-card">
      <ul class="runs-list">
        <li v-for="(run, index) in runs" :key="run.runId" class="runs-list-item">
          <button type="button" class="runs-row-btn" @click="selectRun(run.runId)">
            <div class="runs-row-main">
              <div class="runs-row-top">
                <span class="build-dot" :class="statusClass(run.status)" aria-hidden="true" />
                <span class="build-num tabular">
                  {{ t('pipelines.detail.runsPanel.buildLabel', { num: runs.length - index }) }}
                </span>
                <span class="status-pill" :class="statusClass(run.status)">
                  {{ formatStatus(run.status) }}
                </span>
                <span class="run-id mono">#{{ run.runId.slice(0, 8) }}</span>
              </div>

              <p v-if="run.errorMessage" class="row-subtitle is-error">
                {{ run.errorMessage }}
              </p>
              <p v-else-if="run.workspacePath" class="row-subtitle mono">
                {{ run.workspacePath }}
              </p>
            </div>

            <div class="runs-row-aside tabular">
              <span v-if="run.tasks.length > 0" class="row-tasks-count">
                {{ t('pipelines.detail.runsPanel.tasksCount', { count: run.tasks.length }) }}
              </span>
              <span class="row-time">{{ formatTimestamp(run.queuedAt) }}</span>
              <span class="row-duration">{{ formatRunDuration(run.durationMs) }}</span>
              <span class="row-chevron" aria-hidden="true">›</span>
            </div>
          </button>
        </li>
      </ul>
    </div>

    <div v-else class="build-detail">
      <div class="build-topbar">
        <button type="button" class="back-list-btn" @click="backToList">
          ← {{ t('pipelines.detail.runsPanel.backToList') }}
        </button>

        <div class="build-pager">
          <button
            type="button"
            class="pager-btn tabular"
            :disabled="activeRunIndex <= 0"
            @click="selectRun(runs[activeRunIndex - 1]!.runId)"
          >
            ‹ #{{ activeBuildNumber + 1 }}
          </button>
          <button
            type="button"
            class="pager-btn tabular"
            :disabled="activeRunIndex >= runs.length - 1"
            @click="selectRun(runs[activeRunIndex + 1]!.runId)"
          >
            #{{ activeBuildNumber - 1 }} ›
          </button>
        </div>
      </div>

      <div class="summary-card">
        <div class="summary-head">
          <div class="summary-title-group">
            <span class="build-badge tabular">
              {{ t('pipelines.detail.runsPanel.buildLabel', { num: activeBuildNumber }) }}
            </span>
            <span class="status-pill" :class="statusClass(activeRun.status)">
              {{ formatStatus(activeRun.status) }}
            </span>
            <span class="summary-run-id mono">#{{ activeRun.runId.slice(0, 8) }}</span>
          </div>

          <button
            v-if="canCancelRun(activeRun.status)"
            type="button"
            class="cancel-run-btn"
            :disabled="cancellingRunId === activeRun.runId"
            @click="emit('cancel-run', activeRun.runId)"
          >
            {{
              cancellingRunId === activeRun.runId
                ? t('pipelines.detail.runsPanel.cancellingRun')
                : t('pipelines.detail.runsPanel.cancelRun')
            }}
          </button>
        </div>

        <dl class="summary-meta-grid">
          <div class="summary-meta-item">
            <dt>{{ t('pipelines.detail.runsPanel.queuedAtLabel') }}</dt>
            <dd class="tabular">{{ formatTimestamp(activeRun.queuedAt) }}</dd>
          </div>
          <div class="summary-meta-item">
            <dt>{{ t('pipelines.detail.runsPanel.durationLabel') }}</dt>
            <dd class="tabular">{{ formatRunDuration(activeRun.durationMs) }}</dd>
          </div>
          <div v-if="activeRun.devicePublicKey" class="summary-meta-item">
            <dt>{{ t('pipelines.detail.runsPanel.agentLabel') }}</dt>
            <dd class="mono">{{ activeRun.devicePublicKey.slice(0, 12) }}</dd>
          </div>
          <div v-if="activeRun.workspacePath" class="summary-meta-item summary-meta-wide">
            <dt>{{ t('pipelines.detail.runsWorkspace') }}</dt>
            <dd class="mono">{{ activeRun.workspacePath }}</dd>
          </div>
        </dl>

        <p
          v-if="activeRun.errorMessage"
          class="summary-alert"
          :class="activeRun.status === 'QUEUED' ? 'is-waiting' : 'is-error'"
        >
          {{ activeRun.errorMessage }}
        </p>
      </div>

      <div v-if="activeRun.tasks.length > 0" class="stage-card-box">
        <div class="box-header">
          <h3 class="box-title">{{ t('pipelines.detail.runsPanel.stageGraphTitle') }}</h3>
        </div>
        <div class="stage-graph-wrap">
          <PipelineStageGraph :stages="stageItems" />
        </div>
      </div>

      <div class="steps-card-box">
        <div class="box-header">
          <h3 class="box-title">{{ t('pipelines.detail.runsPanel.stepsTitle') }}</h3>
          <button
            v-if="activeRun.tasks.length > 0"
            type="button"
            class="text-action-btn"
            @click="toggleAllSteps"
          >
            {{
              allStepsExpanded
                ? t('pipelines.detail.runsPanel.collapseAll')
                : t('pipelines.detail.runsPanel.expandAll')
            }}
          </button>
        </div>

        <div v-if="activeRun.tasks.length === 0" class="steps-empty">
          {{ t('pipelines.detail.runsPanel.noTasks') }}
        </div>

        <div v-else class="steps-accordion">
          <div
            v-for="task in activeRun.tasks"
            :key="task.id"
            class="step-item"
            :class="{ 'is-expanded': expandedTaskIds[task.id] }"
          >
            <button
              type="button"
              class="step-header"
              :aria-expanded="Boolean(expandedTaskIds[task.id])"
              @click="toggleTaskStep(task.id)"
            >
              <span class="step-chevron" aria-hidden="true">
                {{ expandedTaskIds[task.id] ? '▾' : '▸' }}
              </span>
              <span class="build-dot" :class="statusClass(task.status)" aria-hidden="true" />
              <span class="step-index tabular">#{{ task.stepIndex }}</span>
              <span class="step-name">{{ task.taskName }}</span>
              <span class="step-script-preview mono">{{ task.script.split('\n')[0] }}</span>

              <span class="step-right">
                <span v-if="task.exitCode !== null" class="exit-badge mono">
                  {{ t('pipelines.detail.runsPanel.exitCode', { code: task.exitCode }) }}
                </span>
                <span class="step-duration tabular">
                  {{ formatStepDuration(task.startedAt, task.finishedAt) }}
                </span>
                <span class="status-pill is-compact" :class="statusClass(task.status)">
                  {{ formatStatus(task.status) }}
                </span>
              </span>
            </button>

            <div v-if="expandedTaskIds[task.id]" class="step-console">
              <div class="console-cmd mono">
                <span class="console-prompt">$</span>
                <span>{{ task.script }}</span>
              </div>

              <div v-if="task.stdout" class="console-stream">
                <div class="stream-label">{{ t('pipelines.detail.runsPanel.stdoutLabel') }}</div>
                <pre class="console-pre mono">{{ task.stdout }}</pre>
              </div>

              <div v-if="task.stderr" class="console-stream is-stderr">
                <div class="stream-label">{{ t('pipelines.detail.runsPanel.stderrLabel') }}</div>
                <pre class="console-pre mono">{{ task.stderr }}</pre>
              </div>

              <div v-if="task.errorMessage && task.errorMessage !== task.stderr" class="console-err">
                {{ task.errorMessage }}
              </div>

              <div v-if="!hasConsoleOutput(task)" class="console-empty">
                {{ t('pipelines.detail.runsPanel.noOutput') }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.runs-panel {
  width: 100%;
}

.runs-empty-card {
  padding: 40px 24px;
  text-align: center;
  font-size: 13px;
  color: #6b7280;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
}

.runs-list-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  overflow: hidden;
}

.runs-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.runs-list-item + .runs-list-item {
  border-top: 1px solid #e5e7eb;
}

.runs-row-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 13px 16px;
  background-color: #ffffff;
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}

.runs-row-btn:hover {
  background-color: #f9fafb;
}

.runs-row-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.runs-row-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.build-num {
  font-size: 14px;
  font-weight: 600;
  color: #111827;
}

.run-id {
  font-size: 12px;
  color: #6b7280;
}

.row-subtitle {
  margin: 0;
  padding-left: 16px;
  font-size: 12px;
  color: #6b7280;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-subtitle.is-error {
  color: #b91c1c;
}

.runs-row-aside {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
  font-size: 12px;
  color: #6b7280;
}

.row-tasks-count {
  padding: 2px 8px;
  border-radius: 999px;
  background-color: #f3f4f6;
  color: #374151;
  font-size: 11px;
  font-weight: 500;
}

.row-duration {
  min-width: 52px;
  text-align: right;
  color: #111827;
  font-weight: 500;
}

.row-chevron {
  font-size: 16px;
  line-height: 1;
  color: #9ca3af;
}

.build-detail {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.build-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.back-list-btn {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  cursor: pointer;
}

.back-list-btn:hover {
  background-color: #f3f4f6;
  color: #111827;
}

.build-pager {
  display: flex;
  align-items: center;
  gap: 6px;
}

.pager-btn {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  cursor: pointer;
}

.pager-btn:hover:not(:disabled) {
  background-color: #f3f4f6;
  color: #111827;
}

.pager-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.summary-card,
.stage-card-box,
.steps-card-box {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  overflow: hidden;
}

.summary-card {
  padding: 14px 16px;
}

.summary-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.summary-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.build-badge {
  font-size: 15px;
  font-weight: 600;
  color: #111827;
}

.summary-run-id {
  font-size: 12px;
  color: #6b7280;
}

.cancel-run-btn {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #b91c1c;
  background-color: #ffffff;
  border: 1px solid #fecaca;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}

.cancel-run-btn:hover:not(:disabled) {
  background-color: #fef2f2;
}

.cancel-run-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.summary-meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 10px 16px;
  margin: 0;
}

.summary-meta-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.summary-meta-wide {
  grid-column: 1 / -1;
}

.summary-meta-item dt {
  font-size: 11px;
  font-weight: 500;
  color: #6b7280;
}

.summary-meta-item dd {
  margin: 0;
  font-size: 12px;
  color: #111827;
  word-break: break-all;
}

.summary-alert {
  margin: 12px 0 0;
  padding: 8px 10px;
  border-radius: 5px;
  font-size: 12px;
  line-height: 1.45;
  word-break: break-word;
}

.summary-alert.is-error {
  color: #b91c1c;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
}

.summary-alert.is-waiting {
  color: #92400e;
  background-color: #fffbeb;
  border: 1px solid #fde68a;
}

.box-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid #e5e7eb;
  background-color: #f9fafb;
}

.box-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.text-action-btn {
  padding: 2px 8px;
  font-size: 12px;
  font-weight: 500;
  color: #2563eb;
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.text-action-btn:hover {
  background-color: #eff6ff;
}

.stage-graph-wrap {
  height: 156px;
  padding: 8px;
}

.stage-graph-wrap :deep(.stage-graph-shell) {
  height: 100%;
  border: none;
  background-color: #fafafa;
}

.steps-empty {
  padding: 24px 16px;
  text-align: center;
  font-size: 13px;
  color: #6b7280;
}

.steps-accordion {
  display: flex;
  flex-direction: column;
}

.step-item + .step-item {
  border-top: 1px solid #e5e7eb;
}

.step-header {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background-color: #ffffff;
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}

.step-header:hover {
  background-color: #f9fafb;
}

.step-chevron {
  font-size: 11px;
  color: #6b7280;
  width: 12px;
  flex-shrink: 0;
}

.step-index {
  font-size: 12px;
  font-weight: 600;
  color: #6b7280;
}

.step-name {
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.step-script-preview {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: #6b7280;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.step-right {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.exit-badge {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  color: #374151;
  background-color: #f3f4f6;
  border: 1px solid #e5e7eb;
}

.step-duration {
  font-size: 12px;
  color: #6b7280;
}

.step-console {
  background-color: #0f172a;
  color: #e2e8f0;
  padding: 12px 14px;
  border-top: 1px solid #1e293b;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.console-cmd {
  display: flex;
  gap: 8px;
  font-size: 12px;
  color: #93c5fd;
  white-space: pre-wrap;
  word-break: break-all;
}

.console-prompt {
  color: #64748b;
  user-select: none;
}

.console-stream {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stream-label {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #94a3b8;
}

.console-stream.is-stderr .stream-label {
  color: #fca5a5;
}

.console-pre {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  color: #f8fafc;
  max-height: 320px;
  overflow-y: auto;
}

.console-stream.is-stderr .console-pre {
  color: #fecaca;
}

.console-err {
  font-size: 12px;
  color: #fca5a5;
  padding: 6px 10px;
  border-radius: 4px;
  background-color: rgba(127, 29, 29, 0.35);
  border: 1px solid rgba(248, 113, 113, 0.3);
}

.console-empty {
  font-size: 12px;
  color: #94a3b8;
  font-style: italic;
}

.build-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
  background-color: #9ca3af;
}

.build-dot.is-succeeded {
  background-color: #16a34a;
}

.build-dot.is-failed {
  background-color: #dc2626;
}

.build-dot.is-running {
  background-color: #2563eb;
}

.build-dot.is-queued {
  background-color: #d97706;
}

.build-dot.is-cancelled {
  background-color: #6b7280;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
}

.status-pill.is-compact {
  height: 18px;
  padding: 0 7px;
  font-size: 11px;
}

.status-pill.is-succeeded {
  color: #15803d;
  background-color: #f0fdf4;
  border: 1px solid #bbf7d0;
}

.status-pill.is-failed {
  color: #b91c1c;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
}

.status-pill.is-running {
  color: #1d4ed8;
  background-color: #eff6ff;
  border: 1px solid #bfdbfe;
}

.status-pill.is-queued {
  color: #92400e;
  background-color: #fffbeb;
  border: 1px solid #fde68a;
}

.status-pill.is-cancelled {
  color: #4b5563;
  background-color: #f3f4f6;
  border: 1px solid #e5e7eb;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 720px) {
  .runs-row-btn {
    flex-direction: column;
    align-items: flex-start;
  }

  .runs-row-aside {
    padding-left: 16px;
  }
}
</style>
