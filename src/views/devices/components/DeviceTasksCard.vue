<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { DeviceTaskSummary } from '../../../api/device'

interface Props {
  tasks: DeviceTaskSummary[]
  loading?: boolean
}

withDefaults(defineProps<Props>(), {
  loading: false,
})

const { t, te, locale } = useI18n()

/**
 * 将设备任务状态枚举值转换为本地化显示文本。
 *
 * @param status 任务状态字符串
 * @return 本地化状态文案
 */
function formatTaskStatus(status: string): string {
  const key = `runStatus.${status.toUpperCase()}`
  return te(key) ? t(key) : status
}

/**
 * 映射设备任务状态为视觉样式类名。
 *
 * @param status 任务状态字符串
 * @return 样式类名
 */
function statusClass(status: string): string {
  const upper = status.toUpperCase()
  if (upper === 'SUCCEEDED') return 'is-ok'
  if (upper === 'FAILED') return 'is-err'
  if (upper === 'DISPATCHED' || upper === 'PENDING') return 'is-run'
  return 'is-off'
}

/**
 * 将 Unix 秒级时间戳格式化为紧凑本地时间。
 *
 * @param timestampSec Unix 秒级时间戳
 * @return 本地化日期时间字符串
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
 * 计算任务起止时间戳之间的耗时文本。
 *
 * @param createdAt 创建时间（Unix 秒）
 * @param finishedAt 完成时间（Unix 秒）
 * @return 格式化后的耗时文本
 */
function formatDuration(createdAt: number, finishedAt: number | null): string {
  if (finishedAt === null) {
    return '—'
  }
  const seconds = Math.max(0, finishedAt - createdAt)
  if (seconds < 60) {
    return `${seconds}s`
  }
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}
</script>

<template>
  <section class="tasks-card" aria-label="Recent Device Tasks">
    <header class="tasks-header">
      <h2 class="tasks-title">{{ t('devices.tasks.title') }}</h2>
      <span class="tasks-count">{{ t('devices.tasks.count', { count: tasks.length }) }}</span>
    </header>

    <div v-if="loading && tasks.length === 0" class="state-box">
      {{ t('devices.tasks.loading') }}
    </div>

    <div v-else-if="tasks.length === 0" class="state-box">
      {{ t('devices.tasks.empty') }}
    </div>

    <div v-else class="table-wrap">
      <table class="tasks-table">
        <thead>
          <tr>
            <th>{{ t('devices.tasks.columns.status') }}</th>
            <th>{{ t('devices.tasks.columns.script') }}</th>
            <th>{{ t('devices.tasks.columns.exitCode') }}</th>
            <th>{{ t('devices.tasks.columns.duration') }}</th>
            <th>{{ t('devices.tasks.columns.createdAt') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="task in tasks" :key="task.taskId">
            <td>
              <span class="status-pill" :class="statusClass(task.status)">
                {{ formatTaskStatus(task.status) }}
              </span>
            </td>
            <td class="cell-script">
              <code class="script-preview" :title="task.script">{{ task.script }}</code>
              <span v-if="task.error" class="task-error">{{ task.error }}</span>
            </td>
            <td class="mono tabular">
              {{ task.exitCode !== null ? task.exitCode : '—' }}
            </td>
            <td class="mono tabular">
              {{ formatDuration(task.createdAt, task.finishedAt) }}
            </td>
            <td class="mono tabular">
              {{ formatTimestamp(task.createdAt) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.tasks-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
  text-align: left;
}

.tasks-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid #e5e7eb;
  background-color: #fafafa;
}

.tasks-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: #111827;
}

.tasks-count {
  font-size: 12px;
  color: #6b7280;
}

.state-box {
  padding: 32px 24px;
  font-size: 13px;
  color: #6b7280;
}

.table-wrap {
  overflow-x: auto;
}

.tasks-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.tasks-table th {
  padding: 10px 20px;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  background-color: #fafafa;
  border-bottom: 1px solid #e5e7eb;
}

.tasks-table td {
  padding: 12px 20px;
  font-size: 13px;
  color: #374151;
  border-bottom: 1px solid #e5e7eb;
  vertical-align: top;
}

.tasks-table tbody tr:last-child td {
  border-bottom: none;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.status-pill.is-ok {
  background-color: #ecfdf5;
  color: #047857;
}

.status-pill.is-err {
  background-color: #fef2f2;
  color: #b91c1c;
}

.status-pill.is-run {
  background-color: #eff6ff;
  color: #1d4ed8;
}

.status-pill.is-off {
  background-color: #f3f4f6;
  color: #4b5563;
}

.cell-script {
  max-width: 420px;
}

.script-preview {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: #111827;
}

.task-error {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #dc2626;
}
</style>
