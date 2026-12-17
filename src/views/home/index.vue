<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { listDevices, type DeviceSummary } from '../../api/device'
import {
  listPipelines,
  listRecentPipelineRuns,
  type PipelineItem,
  type PipelineRunItem,
} from '../../api/pipeline'
import { ApiError } from '../../api/types'

type RunFilter = 'all' | 'failed' | 'running'

const { t, te, locale } = useI18n()

const loading = ref(false)
const pageError = ref('')
const devices = ref<DeviceSummary[]>([])
const pipelines = ref<PipelineItem[]>([])
const recentRuns = ref<PipelineRunItem[]>([])
const runFilter = ref<RunFilter>('all')

const onlineDevicesCount = computed(() => devices.value.filter((d) => d.online).length)
const recentSucceededCount = computed(
  () => recentRuns.value.filter((run) => run.status === 'SUCCEEDED').length,
)
const recentFailedCount = computed(
  () => recentRuns.value.filter((run) => run.status === 'FAILED' || run.status === 'TIMED_OUT').length,
)
const recentActiveCount = computed(
  () => recentRuns.value.filter((run) => run.status === 'RUNNING' || run.status === 'QUEUED').length,
)

const filteredRuns = computed<PipelineRunItem[]>(() => {
  if (runFilter.value === 'failed') {
    return recentRuns.value.filter((run) => run.status === 'FAILED' || run.status === 'TIMED_OUT')
  }
  if (runFilter.value === 'running') {
    return recentRuns.value.filter((run) => run.status === 'RUNNING' || run.status === 'QUEUED')
  }
  return recentRuns.value
})

/**
 * 加载概览页所需的设备列表、流水线列表与全局最近运行记录。
 *
 * @return 异步加载完成 Promise
 */
async function loadOverview(): Promise<void> {
  loading.value = true
  pageError.value = ''

  try {
    const [deviceList, pipelineList, runList] = await Promise.all([
      listDevices(),
      listPipelines(),
      listRecentPipelineRuns(20),
    ])
    devices.value = deviceList ?? []
    pipelines.value = pipelineList ?? []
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

/**
 * 将运行状态枚举名映射为本地化文案。
 *
 * @param status 运行状态枚举名
 * @return 本地化状态文案
 */
function formatRunStatus(status: string): string {
  const upper = status.toUpperCase()
  const key = `runStatus.${upper}`
  return te(key) ? t(key) : status
}

/**
 * 返回运行状态对应的圆点与徽章样式类名。
 *
 * @param status 运行状态枚举名
 * @return 样式类名
 */
function statusClass(status: string): string {
  const upper = status.toUpperCase()
  if (upper === 'SUCCEEDED') return 'is-ok'
  if (upper === 'FAILED' || upper === 'TIMED_OUT') return 'is-err'
  if (upper === 'RUNNING' || upper === 'QUEUED') return 'is-run'
  return 'is-off'
}

/**
 * 格式化运行耗时文本。
 *
 * @param durationMs 耗时毫秒数
 * @return 格式化耗时字符串
 */
function formatDuration(durationMs: number | null): string {
  if (durationMs === null) return '—'
  if (durationMs < 1000) return `${durationMs}ms`
  return `${(durationMs / 1000).toFixed(2)}s`
}

/**
 * 将 Unix 秒级时间戳格式化为本地紧凑时间。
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

      <RouterLink :to="{ name: 'pipelines' }" class="kpi-card">
        <div class="kpi-label">{{ t('overview.cards.pipelinesTotal') }}</div>
        <div class="kpi-value mono tabular">{{ pipelines.length }}</div>
      </RouterLink>

      <div class="kpi-card">
        <div class="kpi-label">{{ t('overview.cards.recentSucceeded') }}</div>
        <div class="kpi-value mono tabular is-ok">
          {{ recentSucceededCount }}<span class="kpi-total"> / {{ recentRuns.length }}</span>
        </div>
      </div>

      <div class="kpi-card" :class="{ 'has-alert': recentFailedCount > 0 }">
        <div class="kpi-label">{{ t('overview.cards.recentFailed') }}</div>
        <div class="kpi-value mono tabular" :class="{ 'is-err': recentFailedCount > 0 }">
          {{ recentFailedCount }}<span class="kpi-total"> / {{ recentActiveCount }}</span>
        </div>
      </div>
    </section>

    <p v-if="recentFailedCount > 0" class="failure-alert" role="status">
      {{ t('overview.sections.failedBanner', { count: recentFailedCount }) }}
    </p>

    <div class="overview-panels">
      <section class="panel-card" aria-label="Recent Executions">
        <header class="panel-head">
          <h2 class="panel-title">{{ t('overview.sections.recentRuns') }}</h2>
          <div class="filter-tabs" role="tablist">
            <button
              type="button"
              class="filter-tab"
              :class="{ 'is-active': runFilter === 'all' }"
              @click="runFilter = 'all'"
            >
              {{ t('overview.sections.filterAll') }}
            </button>
            <button
              type="button"
              class="filter-tab"
              :class="{ 'is-active': runFilter === 'failed' }"
              @click="runFilter = 'failed'"
            >
              {{ t('overview.sections.filterFailed') }}
            </button>
            <button
              type="button"
              class="filter-tab"
              :class="{ 'is-active': runFilter === 'running' }"
              @click="runFilter = 'running'"
            >
              {{ t('overview.sections.filterRunning') }}
            </button>
          </div>
        </header>

        <div v-if="loading && recentRuns.length === 0" class="state-box">
          {{ t('overview.loading') }}
        </div>
        <div v-else-if="filteredRuns.length === 0" class="state-box">
          {{ t('overview.sections.noRuns') }}
        </div>
        <ul v-else class="compact-list">
          <li v-for="run in filteredRuns.slice(0, 12)" :key="run.runId" class="compact-item">
            <RouterLink
              :to="{
                name: 'pipeline-detail',
                params: { id: run.pipelineId },
                query: { section: 'runs', runId: run.runId },
              }"
              class="run-row-link"
            >
              <div class="run-row-left">
                <span class="status-dot" :class="statusClass(run.status)" />
                <span class="run-pipeline-name">
                  {{ run.pipelineName || `#${run.pipelineId.slice(0, 8)}` }}
                </span>
                <span class="run-id-tag mono">#{{ run.runId.slice(0, 8) }}</span>
                <span v-if="run.errorMessage" class="run-error-snippet">
                  {{ run.errorMessage }}
                </span>
              </div>

              <div class="run-row-right tabular">
                <span class="run-status-text" :class="statusClass(run.status)">
                  {{ formatRunStatus(run.status) }}
                </span>
                <span class="run-duration">{{ formatDuration(run.durationMs) }}</span>
                <span class="run-time">{{ formatTimestamp(run.queuedAt) }}</span>
              </div>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section class="panel-card" aria-label="Devices Overview">
        <header class="panel-head">
          <h2 class="panel-title">{{ t('overview.sections.devices') }}</h2>
          <RouterLink :to="{ name: 'devices' }" class="panel-link">
            {{ t('overview.viewAll') }} →
          </RouterLink>
        </header>

        <div v-if="loading && devices.length === 0" class="state-box">
          {{ t('overview.loading') }}
        </div>
        <div v-else-if="devices.length === 0" class="state-box">
          {{ t('overview.sections.noDevices') }}
        </div>
        <ul v-else class="compact-list">
          <li v-for="device in devices.slice(0, 8)" :key="device.id" class="compact-item">
            <RouterLink :to="{ name: 'device-detail', params: { id: device.id } }" class="row-link">
              {{ device.name }}
            </RouterLink>
            <span class="status-cell">
              <span class="status-dot" :class="device.online ? 'is-ok' : 'is-off'" />
              <span>
                {{ device.online ? t('overview.sections.online') : t('overview.sections.offline') }}
              </span>
            </span>
          </li>
        </ul>
      </section>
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
  letter-spacing: -0.02em;
  color: #111827;
}

.refresh-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  cursor: pointer;
}

.refresh-btn:hover:not(:disabled) {
  background-color: #f3f4f6;
}

.refresh-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.page-error {
  margin: 0 0 16px;
  padding: 10px 14px;
  border-radius: 6px;
  font-size: 13px;
  color: #b91c1c;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.kpi-card {
  display: block;
  padding: 16px 18px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  text-decoration: none;
  color: inherit;
  transition: border-color 120ms ease-out;
}

.kpi-card:hover {
  border-color: #d1d5db;
}

.kpi-card.has-alert {
  border-color: #fecaca;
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
  margin-bottom: 4px;
}

.kpi-value.is-ok {
  color: #15803d;
}

.kpi-value.is-err {
  color: #b91c1c;
}

.kpi-total {
  font-size: 14px;
  font-weight: 400;
  color: #9ca3af;
}

.failure-alert {
  margin: 0 0 16px;
  padding: 10px 14px;
  border-radius: 6px;
  font-size: 12px;
  color: #b91c1c;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
}

.overview-panels {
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
  padding: 12px 18px;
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

.filter-tabs {
  display: inline-flex;
  gap: 4px;
}

.filter-tab {
  height: 26px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  background-color: transparent;
  border: 1px solid transparent;
  border-radius: 5px;
  cursor: pointer;
}

.filter-tab:hover {
  color: #111827;
  background-color: #f3f4f6;
}

.filter-tab.is-active {
  color: #1d4ed8;
  background-color: #eff6ff;
  border-color: #bfdbfe;
}

.state-box {
  padding: 28px 18px;
  text-align: center;
  font-size: 13px;
  color: #6b7280;
}

.row-link {
  color: #111827;
  font-weight: 500;
  text-decoration: none;
}

.row-link:hover {
  color: #2563eb;
}

.run-row-link {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  text-decoration: none;
  color: inherit;
}

.run-row-link:hover .run-pipeline-name {
  color: #2563eb;
}

.run-row-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.run-pipeline-name {
  font-weight: 500;
  color: #111827;
  white-space: nowrap;
}

.run-id-tag {
  font-size: 12px;
  color: #6b7280;
  white-space: nowrap;
}

.run-error-snippet {
  font-size: 12px;
  color: #b91c1c;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.run-row-right {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
  font-size: 12px;
  color: #6b7280;
}

.run-status-text {
  font-weight: 500;
}

.run-status-text.is-ok {
  color: #15803d;
}

.run-status-text.is-err {
  color: #b91c1c;
}

.run-status-text.is-run {
  color: #1d4ed8;
}

.run-duration {
  min-width: 52px;
  text-align: right;
  color: #374151;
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
  flex-shrink: 0;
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

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.tabular {
  font-variant-numeric: tabular-nums;
}
</style>
