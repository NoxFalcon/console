<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '../../../api/types'
import {
  getWorkflowRun,
  listWorkflowRuns,
  type WorkflowRunDetail,
  type WorkflowRunSummary,
} from '../../../api/workflow'

interface Props {
  workflowId: string
  focusRunId?: string
}

const props = withDefaults(defineProps<Props>(), {
  focusRunId: '',
})

const { t, locale } = useI18n()

const runs = ref<WorkflowRunSummary[]>([])
const loadingList = ref(false)
const selectedRunId = ref('')
const runDetail = ref<WorkflowRunDetail | null>(null)
const loadingDetail = ref(false)
const errorMessage = ref('')

let pollTimer: number | undefined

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
 * 格式化节点输出 JSON 载荷用于只读展示。
 *
 * @param output 节点输出对象
 * @return 格式化后的 JSON 字符串
 */
function formatOutput(output: Record<string, unknown>): string {
  try {
    return JSON.stringify(output, null, 2)
  } catch {
    return String(output)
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
    runs.value = (await listWorkflowRuns(props.workflowId)) ?? []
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
    runDetail.value = await getWorkflowRun(props.workflowId, runId)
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

onMounted(() => {
  void loadRuns()
  pollTimer = window.setInterval(() => {
    if (
      !document.hidden &&
      !loadingList.value &&
      !loadingDetail.value &&
      runDetail.value &&
      isActiveStatus(runDetail.value.status)
    ) {
      void loadRuns(true)
    }
  }, 3000)
})

onBeforeUnmount(() => {
  if (pollTimer !== undefined) {
    window.clearInterval(pollTimer)
  }
})
</script>

<template>
  <div class="runs-layout">
    <aside class="runs-sidebar">
      <header class="sidebar-head">
        <h2 class="sidebar-title">{{ t('workflows.runs.title') }}</h2>
        <button type="button" class="refresh-btn" :disabled="loadingList" @click="loadRuns()">
          {{ t('workflows.runs.refresh') }}
        </button>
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
                <span class="mono">{{ item.status }}</span>
              </span>
              <span class="run-time mono tabular">{{ formatTimestamp(item.startedAt) }}</span>
            </div>
            <div class="run-item-id mono">{{ item.runId }}</div>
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
          <dl class="summary-grid">
            <div class="summary-item">
              <dt>{{ t('workflows.runs.status') }}</dt>
              <dd class="status-cell">
                <span class="status-dot" :class="statusClass(runDetail.status)" />
                <span class="mono">{{ runDetail.status }}</span>
              </dd>
            </div>
            <div class="summary-item">
              <dt>{{ t('workflows.runs.startedAt') }}</dt>
              <dd class="mono tabular">{{ formatTimestamp(runDetail.startedAt) }}</dd>
            </div>
            <div class="summary-item">
              <dt>{{ t('workflows.runs.finishedAt') }}</dt>
              <dd class="mono tabular">
                {{ runDetail.finishedAt !== null ? formatTimestamp(runDetail.finishedAt) : '—' }}
              </dd>
            </div>
            <div class="summary-item is-full">
              <dt>{{ t('workflows.runs.runId') }}</dt>
              <dd class="mono">{{ runDetail.runId }}</dd>
            </div>
            <div v-if="runDetail.error" class="summary-item is-full">
              <dt>{{ t('workflows.runs.error') }}</dt>
              <dd class="error-text mono">{{ runDetail.error }}</dd>
            </div>
          </dl>
        </section>

        <section class="nodes-section">
          <h3 class="nodes-title">{{ t('workflows.runs.nodesTitle') }}</h3>

          <div v-if="runDetail.nodes.length === 0" class="empty-nodes">
            {{ t('workflows.runs.noNodes') }}
          </div>

          <div v-else class="nodes-list">
            <article
              v-for="nodeRun in runDetail.nodes"
              :key="nodeRun.nodeId"
              class="node-run-card"
              :class="{ 'is-skipped': nodeRun.status.toUpperCase() === 'SKIPPED' }"
            >
              <header class="node-run-head">
                <div class="node-run-id">
                  <span class="mono">{{ nodeRun.nodeId }}</span>
                  <span class="node-run-type mono">{{ nodeRun.nodeType }}</span>
                </div>
                <span class="status-cell">
                  <span class="status-dot" :class="statusClass(nodeRun.status)" />
                  <span class="mono">{{ nodeRun.status }}</span>
                </span>
              </header>

              <div v-if="nodeRun.taskId" class="node-run-meta mono">
                {{ t('workflows.runs.taskId') }}: {{ nodeRun.taskId }}
              </div>

              <p v-if="nodeRun.error" class="node-run-error mono">
                {{ nodeRun.error }}
              </p>

              <div v-if="nodeRun.output" class="node-run-output">
                <div class="output-label">{{ t('workflows.runs.output') }}</div>
                <pre class="output-pre mono">{{ formatOutput(nodeRun.output) }}</pre>
              </div>
            </article>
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

.run-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.run-time {
  font-size: 11px;
  color: #6b7280;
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
  max-width: 860px;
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

.summary-grid {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.summary-item.is-full {
  grid-column: 1 / -1;
}

.summary-item dt {
  margin: 0;
  font-size: 12px;
  color: #6b7280;
}

.summary-item dd {
  margin: 0;
  font-size: 13px;
  color: #111827;
  word-break: break-all;
}

.error-text {
  color: #dc2626 !important;
}

.nodes-title {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 600;
  color: #111827;
}

.empty-nodes {
  padding: 24px;
  font-size: 13px;
  color: #6b7280;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.nodes-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.node-run-card {
  padding: 16px 20px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.node-run-card.is-skipped {
  background-color: #fafafa;
  opacity: 0.72;
}

.node-run-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.node-run-id {
  display: inline-flex;
  align-items: baseline;
  gap: 10px;
  font-size: 13px;
  font-weight: 500;
  color: #111827;
}

.node-run-type {
  font-size: 11px;
  color: #6b7280;
}

.node-run-meta {
  margin-top: 8px;
  font-size: 12px;
  color: #6b7280;
}

.node-run-error {
  margin: 10px 0 0;
  padding: 8px 10px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.node-run-output {
  margin-top: 12px;
}

.output-label {
  margin-bottom: 6px;
  font-size: 12px;
  color: #6b7280;
}

.output-pre {
  margin: 0;
  padding: 10px 12px;
  font-size: 12px;
  color: #111827;
  background-color: #fafafa;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  overflow-x: auto;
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
