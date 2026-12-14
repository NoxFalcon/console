<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import type { WorkflowRecentRunItem } from '../../../api/workflow'

interface Props {
  workflowId: string
  runs?: WorkflowRecentRunItem[]
  maxBars?: number
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  runs: () => [],
  maxBars: 20,
  compact: false,
})

const { locale } = useI18n()

const visibleRuns = computed(() => {
  if (props.runs.length <= props.maxBars) {
    return props.runs
  }
  return props.runs.slice(-props.maxBars)
})

const maxDurationSec = computed(() => {
  let max = 1
  for (const run of visibleRuns.value) {
    const duration = getDurationSeconds(run)
    if (duration > max) {
      max = duration
    }
  }
  return max
})

/**
 * 计算单次运行的耗时秒数。
 *
 * @param run 近期运行摘要项
 * @return 耗时秒数
 */
function getDurationSeconds(run: WorkflowRecentRunItem): number {
  const end = run.finishedAt ?? Math.floor(Date.now() / 1000)
  return Math.max(0, end - run.startedAt)
}

/**
 * 格式化耗时文本用于悬停提示。
 *
 * @param run 近期运行摘要项
 * @return 耗时字符串
 */
function formatDuration(run: WorkflowRecentRunItem): string {
  const seconds = getDurationSeconds(run)
  if (seconds < 60) {
    return `${seconds}s`
  }
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

/**
 * 格式化运行开始时间用于悬停提示。
 *
 * @param startedAt 开始时间（Unix 秒）
 * @return 本地化短时间文本
 */
function formatTime(startedAt: number): string {
  return new Intl.DateTimeFormat(locale.value, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(startedAt * 1000))
}

/**
 * 映射运行状态为条形图颜色类名。
 *
 * @param status 运行状态字符串
 * @return 颜色类名
 */
function statusClass(status: string): string {
  const upper = status.toUpperCase()
  if (upper === 'SUCCEEDED') return 'is-ok'
  if (upper === 'FAILED') return 'is-err'
  if (upper === 'RUNNING' || upper === 'PENDING' || upper === 'QUEUED') return 'is-run'
  return 'is-off'
}

/**
 * 按耗时比例计算构建条高度百分比。
 *
 * @param run 近期运行摘要项
 * @return CSS 高度百分比字符串
 */
function barHeight(run: WorkflowRecentRunItem): string {
  const duration = getDurationSeconds(run)
  if (duration === 0) {
    return '40%'
  }
  const ratio = Math.min(1, duration / maxDurationSec.value)
  return `${Math.round(40 + ratio * 60)}%`
}

/**
 * 生成构建条悬停提示文本。
 *
 * @param run 近期运行摘要项
 * @return 悬停提示字符串
 */
function barTooltip(run: WorkflowRecentRunItem): string {
  const name = run.runName || (run.runNumber ? `#${run.runNumber}` : '')
  const prefix = name ? `${name} · ` : ''
  return `${prefix}${run.status} · ${formatDuration(run)} · ${formatTime(run.startedAt)}`
}
</script>

<template>
  <span v-if="visibleRuns.length === 0" class="bars-empty">—</span>
  <div v-else class="build-bars" :class="{ 'is-compact': compact }" role="list">
    <RouterLink
      v-for="run in visibleRuns"
      :key="run.runId"
      :to="{
        name: 'workflow-editor',
        params: { id: workflowId },
        query: { tab: 'runs', runId: run.runId },
      }"
      class="build-bar-slot"
      :title="barTooltip(run)"
      :aria-label="barTooltip(run)"
      role="listitem"
    >
      <span
        class="build-bar"
        :class="statusClass(run.status)"
        :style="{ height: barHeight(run) }"
      />
    </RouterLink>
  </div>
</template>

<style scoped>
.bars-empty {
  color: #9ca3af;
  font-size: 12px;
}

.build-bars {
  height: 22px;
  display: inline-flex;
  align-items: flex-end;
  gap: 3px;
}

.build-bars.is-compact {
  height: 18px;
  gap: 2px;
}

.build-bar-slot {
  height: 100%;
  display: inline-flex;
  align-items: flex-end;
  text-decoration: none;
  padding: 1px 0;
}

.build-bar {
  width: 5px;
  min-height: 7px;
  border-radius: 2px;
  background-color: #9ca3af;
  transition:
    transform 0.12s ease,
    filter 0.12s ease;
}

.build-bars.is-compact .build-bar {
  width: 4px;
  min-height: 6px;
}

.build-bar-slot:hover .build-bar {
  transform: scaleY(1.12);
  filter: brightness(0.92);
}

.build-bar.is-ok {
  background-color: #16a34a;
}

.build-bar.is-err {
  background-color: #dc2626;
}

.build-bar.is-run {
  background-color: #2563eb;
}

.build-bar.is-off {
  background-color: #9ca3af;
}
</style>
