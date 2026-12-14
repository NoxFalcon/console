<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { listDevices, type DeviceSummary } from '../../api/device'
import { ApiError } from '../../api/types'
import {
  listAllWorkflowRuns,
  listWorkflows,
  type GlobalWorkflowRunSummary,
  type WorkflowSummary,
} from '../../api/workflow'
import BuildHistoryBars from '../workflows/components/BuildHistoryBars.vue'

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

const loading = ref(false)
const pageError = ref('')
const devices = ref<DeviceSummary[]>([])
const workflows = ref<WorkflowSummary[]>([])
const recentRuns = ref<GlobalWorkflowRunSummary[]>([])

const onlineDevicesCount = computed(() => devices.value.filter((d) => d.online).length)
const activeWorkflowsCount = computed(() => workflows.value.filter((w) => w.active).length)
const scheduledWorkflowsCount = computed(
  () => workflows.value.filter((w) => w.triggerTypes.includes('trigger.schedule')).length,
)
const succeededRunsCount = computed(
  () => recentRuns.value.filter((r) => r.status === 'SUCCEEDED').length,
)
const failedRunsCount = computed(() => recentRuns.value.filter((r) => r.status === 'FAILED').length)
const runningRunsCount = computed(
  () => recentRuns.value.filter((r) => r.status === 'RUNNING').length,
)

function statusClass(status: string): string {
  const upper = status.toUpperCase()
  if (upper === 'SUCCEEDED') return 'is-ok'
  if (upper === 'FAILED') return 'is-err'
  if (upper === 'RUNNING') return 'is-run'
  return 'is-off'
}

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

function formatDuration(startedAt: number, finishedAt: number | null): string {
  const end = finishedAt ?? Math.floor(Date.now() / 1000)
  const seconds = Math.max(0, end - startedAt)
  if (seconds < 60) {
    return `${seconds}s`
  }
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

async function loadOverview(): Promise<void> {
  loading.value = true
  pageError.value = ''

  try {
    const [deviceList, workflowList, runList] = await Promise.all([
      listDevices(),
      listWorkflows(),
      listAllWorkflowRuns({ limit: 10 }),
    ])
    devices.value = deviceList ?? []
    workflows.value = workflowList ?? []
    recentRuns.value = runList ?? []
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to load overview'
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadOverview()
})
</script>

<template>
  <div>
    <header class="overview-header">
      <h1 class="overview-title">{{ t('overview.title') }}</h1>

      <button type="button" class="refresh-btn" :disabled="loading" @click="loadOverview">
        {{ t('overview.refresh') }}
      </button>
    </header>

    <p v-if="pageError" class="page-error" role="alert">
      {{ pageError }}
    </p>

    <section class="kpi-grid" aria-label="Overview Metrics">
      <RouterLink :to="{ name: 'devices' }" class="kpi-card">
        <div class="kpi-label">{{ t('overview.cards.devicesOnline') }}</div>
        <div class="kpi-value mono tabular">
          {{ onlineDevicesCount }}<span class="kpi-total"> / {{ devices.length }}</span>
        </div>
      </RouterLink>

      <RouterLink :to="{ name: 'workflows' }" class="kpi-card">
        <div class="kpi-label">{{ t('overview.cards.activeWorkflows') }}</div>
        <div class="kpi-value mono tabular">
          {{ activeWorkflowsCount }}<span class="kpi-total"> / {{ workflows.length }}</span>
        </div>
        <div class="kpi-meta">
          {{
            t('overview.cards.workflowsMeta', {
              scheduled: scheduledWorkflowsCount,
            })
          }}
        </div>
      </RouterLink>

      <RouterLink :to="{ name: 'executions' }" class="kpi-card">
        <div class="kpi-label">{{ t('overview.cards.recentSucceeded') }}</div>
        <div class="kpi-value is-ok mono tabular">{{ succeededRunsCount }}</div>
        <div class="kpi-meta">
          {{ t('overview.cards.recentTotal', { total: recentRuns.length }, recentRuns.length) }}
        </div>
      </RouterLink>

      <RouterLink :to="{ name: 'executions' }" class="kpi-card">
        <div class="kpi-label">{{ t('overview.cards.recentFailed') }}</div>
        <div class="kpi-value mono tabular" :class="{ 'is-err': failedRunsCount > 0 }">
          {{ failedRunsCount }}
        </div>
        <div class="kpi-meta">
          {{ t('overview.cards.runningHint', { running: runningRunsCount }) }}
        </div>
      </RouterLink>
    </section>

    <div class="content-grid">
      <section class="panel-card" aria-label="Recent Executions">
        <header class="panel-head">
          <h2 class="panel-title">{{ t('overview.sections.recentRuns') }}</h2>
          <RouterLink :to="{ name: 'executions' }" class="panel-link">
            {{ t('overview.viewAll') }} →
          </RouterLink>
        </header>

        <div v-if="loading && recentRuns.length === 0" class="state-box">
          {{ t('overview.loading') }}
        </div>
        <div v-else-if="recentRuns.length === 0" class="state-box">
          {{ t('overview.sections.noRuns') }}
        </div>
        <div v-else class="table-wrap">
          <table class="mini-table">
            <tbody>
              <tr v-for="run in recentRuns.slice(0, 8)" :key="run.runId">
                <td class="cell-name">
                  <RouterLink
                    :to="{
                      name: 'workflow-editor',
                      params: { id: run.workflowId },
                      query: { tab: 'runs', runId: run.runId },
                    }"
                    class="row-link"
                  >
                    {{ run.workflowName }}
                  </RouterLink>
                  <span v-if="run.runName || run.runNumber" class="run-name-tag mono">
                    {{ run.runName || `#${run.runNumber}` }}
                  </span>
                </td>
                <td>
                  <span class="status-cell">
                    <span class="status-dot" :class="statusClass(run.status)" />
                    <span>{{ formatRunStatus(run.status) }}</span>
                  </span>
                </td>
                <td class="cell-meta mono tabular">
                  {{ formatDuration(run.startedAt, run.finishedAt) }}
                </td>
                <td class="cell-meta mono tabular">{{ formatTimestamp(run.startedAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="side-stack">
        <section class="panel-card" aria-label="Devices Overview">
          <header class="panel-head">
            <h2 class="panel-title">{{ t('overview.sections.devices') }}</h2>
            <RouterLink :to="{ name: 'devices' }" class="panel-link">
              {{ t('overview.viewAll') }} →
            </RouterLink>
          </header>

          <div v-if="devices.length === 0" class="state-box">
            {{ t('overview.sections.noDevices') }}
          </div>
          <ul v-else class="compact-list">
            <li v-for="device in devices.slice(0, 5)" :key="device.id" class="compact-item">
              <RouterLink
                :to="{ name: 'device-detail', params: { id: device.id } }"
                class="row-link"
              >
                {{ device.name }}
              </RouterLink>
              <span class="status-cell">
                <span class="status-dot" :class="device.online ? 'is-ok' : 'is-off'" />
                <span>
                  {{
                    device.online ? t('overview.sections.online') : t('overview.sections.offline')
                  }}
                </span>
              </span>
            </li>
          </ul>
        </section>

        <section class="panel-card" aria-label="Workflows Overview">
          <header class="panel-head">
            <h2 class="panel-title">{{ t('overview.sections.workflows') }}</h2>
            <RouterLink :to="{ name: 'workflows' }" class="panel-link">
              {{ t('overview.viewAll') }} →
            </RouterLink>
          </header>

          <div v-if="workflows.length === 0" class="state-box">
            {{ t('overview.sections.noWorkflows') }}
          </div>
          <ul v-else class="compact-list">
            <li v-for="wf in workflows.slice(0, 5)" :key="wf.id" class="compact-item">
              <RouterLink :to="{ name: 'workflow-editor', params: { id: wf.id } }" class="row-link">
                {{ wf.name }}
              </RouterLink>
              <div class="wf-overview-right">
                <BuildHistoryBars
                  :workflow-id="wf.id"
                  :runs="wf.recentRuns ?? []"
                  :max-bars="10"
                  compact
                />
                <span class="wf-pill" :class="{ 'is-active': wf.active }">
                  {{
                    wf.active
                      ? t('workflows.activeState.enabled')
                      : t('workflows.activeState.disabled')
                  }}
                </span>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.overview-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: #111827;
}

.overview-subtitle {
  margin: 0;
  font-size: 13px;
  color: #6b7280;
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

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 20px;
}

.kpi-card {
  display: block;
  padding: 16px 18px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  text-decoration: none;
  transition: border-color 120ms ease-out;
}

.kpi-card:hover {
  border-color: #d1d5db;
}

.kpi-label {
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  margin-bottom: 8px;
}

.kpi-value {
  font-size: 26px;
  font-weight: 600;
  line-height: 1.2;
  color: #111827;
  margin-bottom: 6px;
}

.kpi-value.is-ok {
  color: #15803d;
}

.kpi-value.is-err {
  color: #dc2626;
}

.kpi-total {
  font-size: 14px;
  font-weight: 400;
  color: #9ca3af;
}

.kpi-meta {
  font-size: 12px;
  color: #6b7280;
}

.content-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.side-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
}

.panel-head {
  padding: 13px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background-color: #fafafa;
  border-bottom: 1px solid #e5e7eb;
}

.panel-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.panel-link {
  font-size: 12px;
  font-weight: 500;
  color: #2563eb;
  text-decoration: none;
}

.panel-link:hover {
  text-decoration: underline;
}

.state-box {
  padding: 28px 18px;
  text-align: center;
  font-size: 13px;
  color: #6b7280;
}

.table-wrap {
  overflow-x: auto;
}

.mini-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.mini-table td {
  padding: 11px 18px;
  font-size: 13px;
  color: #374151;
  border-bottom: 1px solid #e5e7eb;
}

.mini-table tbody tr:last-child td {
  border-bottom: none;
}

.cell-name {
  font-weight: 500;
  color: #111827;
}

.cell-meta {
  font-size: 12px;
  color: #6b7280;
  white-space: nowrap;
}

.row-link {
  color: #111827;
  font-weight: 500;
  text-decoration: none;
}

.row-link:hover {
  color: #2563eb;
}

.run-name-tag {
  margin-left: 6px;
  font-size: 11px;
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

.compact-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.compact-item {
  padding: 11px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  border-bottom: 1px solid #e5e7eb;
}

.compact-item:last-child {
  border-bottom: none;
}

.wf-overview-right {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.wf-pill {
  padding: 1px 8px;
  font-size: 11px;
  font-weight: 500;
  color: #6b7280;
  background-color: #f3f4f6;
  border-radius: 9999px;
}

.wf-pill.is-active {
  color: #15803d;
  background-color: #dcfce7;
}

@media (max-width: 1024px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .content-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .kpi-grid {
    grid-template-columns: 1fr;
  }
}
</style>
