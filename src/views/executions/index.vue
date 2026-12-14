<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ApiError } from '../../api/types'
import {
  cancelWorkflowRun,
  listAllWorkflowRuns,
  type GlobalWorkflowRunSummary,
} from '../../api/workflow'

const { t, locale } = useI18n()

const STATUS_OPTIONS = ['', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED'] as const

const runs = ref<GlobalWorkflowRunSummary[]>([])
const loading = ref(false)
const cancellingId = ref('')
const statusFilter = ref<(typeof STATUS_OPTIONS)[number]>('')
const pageError = ref('')

function statusClass(status: string): string {
  const upper = status.toUpperCase()
  if (upper === 'SUCCEEDED') return 'is-ok'
  if (upper === 'FAILED') return 'is-err'
  if (upper === 'RUNNING') return 'is-run'
  return 'is-off'
}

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

function formatDuration(startedAt: number, finishedAt: number | null): string {
  const end = finishedAt ?? Math.floor(Date.now() / 1000)
  const seconds = Math.max(0, end - startedAt)
  if (seconds < 60) {
    return `${seconds}s`
  }
  const minutes = Math.floor(seconds / 60)
  return `${minutes}m ${seconds % 60}s`
}

async function loadRuns(): Promise<void> {
  loading.value = true
  pageError.value = ''

  try {
    runs.value =
      (await listAllWorkflowRuns({
        status: statusFilter.value || undefined,
        limit: 50,
      })) ?? []
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to load executions'
    }
  } finally {
    loading.value = false
  }
}

async function handleSelectStatus(nextStatus: (typeof STATUS_OPTIONS)[number]): Promise<void> {
  statusFilter.value = nextStatus
  await loadRuns()
}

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

onMounted(() => {
  void loadRuns()
})
</script>

<template>
  <div>
    <header class="exec-header">
      <div class="header-left">
        <h1 class="exec-title">{{ t('executions.title') }}</h1>
        <span class="exec-count tabular">{{ t('executions.count', { count: runs.length }) }}</span>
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

        <button type="button" class="refresh-btn" :disabled="loading" @click="loadRuns">
          {{ t('executions.refresh') }}
        </button>
      </div>
    </header>

    <p v-if="pageError" class="page-error" role="alert">
      {{ pageError }}
    </p>

    <section class="list-card" aria-label="Executions">
      <div v-if="loading && runs.length === 0" class="state-box">
        {{ t('executions.loading') }}
      </div>

      <div v-else-if="runs.length === 0" class="state-box">
        {{ t('executions.empty') }}
      </div>

      <div v-else class="table-wrap">
        <table class="exec-table">
          <thead>
            <tr>
              <th>{{ t('executions.columns.workflow') }}</th>
              <th>{{ t('executions.columns.status') }}</th>
              <th>{{ t('executions.columns.runId') }}</th>
              <th>{{ t('executions.columns.startedAt') }}</th>
              <th>{{ t('executions.columns.duration') }}</th>
              <th class="col-actions">{{ t('executions.columns.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in runs" :key="item.runId">
              <td class="cell-name">
                <RouterLink
                  :to="{ name: 'workflow-editor', params: { id: item.workflowId } }"
                  class="name-link"
                >
                  {{ item.workflowName }}
                </RouterLink>
              </td>
              <td>
                <span class="status-cell">
                  <span class="status-dot" :class="statusClass(item.status)" />
                  <span class="mono">{{ item.status }}</span>
                </span>
              </td>
              <td class="cell-id mono">{{ item.runId }}</td>
              <td class="cell-time mono tabular">{{ formatTimestamp(item.startedAt) }}</td>
              <td class="cell-time mono tabular">
                {{ formatDuration(item.startedAt, item.finishedAt) }}
              </td>
              <td class="col-actions">
                <div class="row-actions">
                  <button
                    v-if="item.status === 'RUNNING'"
                    type="button"
                    class="link-btn is-danger"
                    :disabled="cancellingId === item.runId"
                    @click="handleCancel(item)"
                  >
                    {{ t('workflows.runs.cancel') }}
                  </button>
                  <RouterLink
                    :to="{ name: 'workflow-editor', params: { id: item.workflowId } }"
                    class="link-btn"
                  >
                    {{ t('executions.openWorkflow') }}
                  </RouterLink>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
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

.list-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
}

.state-box {
  padding: 40px 24px;
  text-align: center;
  font-size: 13px;
  color: #6b7280;
}

.table-wrap {
  overflow-x: auto;
}

.exec-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.exec-table th {
  padding: 12px 20px;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  background-color: #fafafa;
  border-bottom: 1px solid #e5e7eb;
}

.exec-table td {
  padding: 13px 20px;
  font-size: 13px;
  color: #374151;
  border-bottom: 1px solid #e5e7eb;
}

.exec-table tbody tr:last-child td {
  border-bottom: none;
}

.cell-name {
  font-weight: 500;
  color: #111827;
}

.name-link {
  color: inherit;
  text-decoration: none;
}

.name-link:hover {
  color: #2563eb;
}

.cell-id {
  font-size: 12px;
  color: #6b7280;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cell-time {
  font-size: 12px;
  color: #6b7280;
  white-space: nowrap;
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

.col-actions {
  text-align: right;
  white-space: nowrap;
}

.row-actions {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.link-btn {
  padding: 0;
  font-size: 12px;
  font-weight: 500;
  color: #2563eb;
  background: transparent;
  border: none;
  text-decoration: none;
  cursor: pointer;
}

.link-btn.is-danger {
  color: #dc2626;
}
</style>
