<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  createPipeline,
  getPipeline,
  listPipelineCompletions,
  listPipelineRuns,
  triggerPipelineRun,
  updatePipeline,
  type PipelineDslCompletion,
  type PipelineRunItem,
} from '../../api/pipeline'
import { ApiError } from '../../api/types'
import PipelineScriptEditor from '../../components/pipeline/PipelineScriptEditor.vue'

type DetailSection = 'overview' | 'pipeline' | 'runs'

const DEFAULT_PIPELINE_TEMPLATE = `pipeline {
  name ''
}
`

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

const loading = ref(false)
const saving = ref(false)
const triggering = ref(false)
const runsLoading = ref(false)
const errorMessage = ref('')
const runsError = ref('')
const savedNotice = ref(false)

const name = ref('')
const description = ref('')
const script = ref('')
const triggers = ref<string[]>([])
const runs = ref<PipelineRunItem[]>([])
const completions = ref<PipelineDslCompletion[]>([])
let savedTimer: number | undefined
let runsPollTimer: number | undefined

const pipelineId = computed(() => {
  const raw = route.params.id
  return typeof raw === 'string' && raw.length > 0 ? raw : null
})

const isCreateMode = computed(() => pipelineId.value === null)
const canManualRun = computed(() => !isCreateMode.value && triggers.value.includes('MANUAL'))
const activeSection = ref<DetailSection>(isCreateMode.value ? 'pipeline' : 'overview')

const pageTitle = computed(() => {
  if (isCreateMode.value) {
    return t('pipelines.detail.createTitle')
  }
  return name.value || `#${pipelineId.value?.slice(0, 8)}`
})

onMounted(() => {
  void loadCompletions()
  void loadDetail()
})

onBeforeUnmount(() => {
  if (savedTimer !== undefined) {
    window.clearTimeout(savedTimer)
  }
  stopRunsPolling()
})

watch(
  () => route.params.id,
  () => {
    stopRunsPolling()
    void loadDetail()
  },
)

watch(activeSection, (section) => {
  if (section === 'runs' && pipelineId.value) {
    void loadRuns()
  } else {
    stopRunsPolling()
  }
})

/**
 * 加载后端 DSL 语法补全元信息列表。
 *
 * @return 异步加载完成 Promise
 */
async function loadCompletions(): Promise<void> {
  try {
    completions.value = await listPipelineCompletions()
  } catch {
    completions.value = []
  }
}

/**
 * 根据当前路由参数加载流水线详情或初始化新建模板。
 *
 * @return 异步加载完成 Promise
 */
async function loadDetail(): Promise<void> {
  errorMessage.value = ''
  runsError.value = ''
  savedNotice.value = false

  if (!pipelineId.value) {
    activeSection.value = 'pipeline'
    name.value = ''
    description.value = ''
    triggers.value = []
    runs.value = []
    script.value = DEFAULT_PIPELINE_TEMPLATE
    return
  }

  loading.value = true
  try {
    const detail = await getPipeline(pipelineId.value)
    name.value = detail.name
    description.value = detail.description
    triggers.value = detail.triggers ?? []
    script.value = detail.script
    if (activeSection.value === 'runs') {
      void loadRuns()
    }
  } catch (err) {
    errorMessage.value = err instanceof ApiError || err instanceof Error ? err.message : String(err)
  } finally {
    loading.value = false
  }
}

/**
 * 加载当前流水线的内存态运行记录列表，若存在排队或运行中任务则开启短轮询。
 *
 * @param silent 是否为后台轮询刷新
 * @return 异步加载完成 Promise
 */
async function loadRuns(silent = false): Promise<void> {
  if (!pipelineId.value) {
    return
  }
  if (!silent) {
    runsLoading.value = true
  }
  runsError.value = ''
  try {
    runs.value = await listPipelineRuns(pipelineId.value)
    const hasActive = runs.value.some(
      (item) => item.status === 'QUEUED' || item.status === 'RUNNING',
    )
    if (hasActive && activeSection.value === 'runs') {
      scheduleRunsPolling()
    } else {
      stopRunsPolling()
    }
  } catch (err) {
    runsError.value = err instanceof ApiError || err instanceof Error ? err.message : String(err)
    stopRunsPolling()
  } finally {
    if (!silent) {
      runsLoading.value = false
    }
  }
}

/**
 * 启动 1.5 秒运行状态轮询定时器。
 *
 * @return 无返回值
 */
function scheduleRunsPolling(): void {
  if (runsPollTimer !== undefined) {
    return
  }
  runsPollTimer = window.setInterval(() => {
    void loadRuns(true)
  }, 1500)
}

/**
 * 停止运行状态轮询定时器。
 *
 * @return 无返回值
 */
function stopRunsPolling(): void {
  if (runsPollTimer !== undefined) {
    window.clearInterval(runsPollTimer)
    runsPollTimer = undefined
  }
}

/**
 * 触发一次手动流水线运行并切换至运行记录视图。
 *
 * @return 异步触发完成 Promise
 */
async function handleManualRun(): Promise<void> {
  if (!pipelineId.value || triggering.value) {
    return
  }
  triggering.value = true
  runsError.value = ''
  try {
    await triggerPipelineRun(pipelineId.value)
    activeSection.value = 'runs'
    await loadRuns()
  } catch (err) {
    runsError.value = err instanceof ApiError || err instanceof Error ? err.message : String(err)
    activeSection.value = 'runs'
  } finally {
    triggering.value = false
  }
}

/**
 * 展示短暂的保存成功提示，2 秒后自动隐藏。
 *
 * @return 无返回值
 */
function showSavedNotice(): void {
  savedNotice.value = true
  if (savedTimer !== undefined) {
    window.clearTimeout(savedTimer)
  }
  savedTimer = window.setTimeout(() => {
    savedNotice.value = false
    savedTimer = undefined
  }, 2000)
}

/**
 * 将后端返回的触发器标识映射为本地化展示名称。
 *
 * @param trigger 触发器标识
 * @return 本地化显示文本
 */
function formatTriggerLabel(trigger: string): string {
  const key = `pipelines.detail.triggerTypes.${trigger}`
  const translated = t(key)
  return translated === key ? trigger : translated
}

/**
 * 将运行状态枚举值映射为本地化展示文案。
 *
 * @param status 运行状态枚举名
 * @return 本地化状态文本
 */
function formatRunStatus(status: string): string {
  const key = `runStatus.${status}`
  const translated = t(key)
  return translated === key ? status : translated
}

/**
 * 返回运行状态对应的样式类名。
 *
 * @param status 运行状态枚举名
 * @return 样式类名
 */
function runStatusClass(status: string): string {
  if (status === 'SUCCEEDED') return 'is-succeeded'
  if (status === 'FAILED' || status === 'TIMED_OUT') return 'is-failed'
  if (status === 'RUNNING') return 'is-running'
  if (status === 'CANCELLED') return 'is-cancelled'
  return 'is-queued'
}

/**
 * 将 Unix 秒级时间戳格式化为本地日期时间字符串。
 *
 * @param timestampSec Unix 秒级时间戳
 * @return 本地化时间字符串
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
 * 格式化执行耗时显示文本。
 *
 * @param durationMs 耗时毫秒数
 * @return 格式化耗时文本
 */
function formatDuration(durationMs: number | null): string {
  if (durationMs === null) {
    return '—'
  }
  if (durationMs < 1000) {
    return `${durationMs}ms`
  }
  return `${(durationMs / 1000).toFixed(2)}s`
}

/**
 * 校验并保存流水线脚本（新建或更新），成功后在新建模式跳转至详情路由。
 *
 * @return 异步保存完成 Promise
 */
async function handleSave(): Promise<void> {
  errorMessage.value = ''
  savedNotice.value = false

  if (!script.value.trim()) {
    activeSection.value = 'pipeline'
    errorMessage.value = t('pipelines.detail.scriptRequired')
    return
  }

  saving.value = true
  try {
    const payload = { script: script.value }
    if (isCreateMode.value) {
      const created = await createPipeline(payload)
      name.value = created.name
      description.value = created.description
      triggers.value = created.triggers ?? []
      await router.replace({ name: 'pipeline-detail', params: { id: created.id } })
      showSavedNotice()
    } else if (pipelineId.value) {
      const updated = await updatePipeline(pipelineId.value, payload)
      name.value = updated.name
      description.value = updated.description
      triggers.value = updated.triggers ?? []
      script.value = updated.script
      showSavedNotice()
    }
  } catch (err) {
    activeSection.value = 'pipeline'
    errorMessage.value = err instanceof ApiError || err instanceof Error ? err.message : String(err)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <header class="detail-header">
      <div class="header-left">
        <RouterLink to="/pipelines" class="back-link">
          ← {{ t('pipelines.detail.back') }}
        </RouterLink>
        <h1 class="detail-title">{{ pageTitle }}</h1>
      </div>

      <div class="header-actions">
        <button
          v-if="canManualRun"
          type="button"
          class="run-btn"
          :disabled="loading || triggering"
          @click="handleManualRun"
        >
          {{ triggering ? t('pipelines.detail.triggering') : t('pipelines.detail.run') }}
        </button>

        <button
          type="button"
          class="save-btn"
          :class="{ 'is-saving': saving, 'is-saved': savedNotice }"
          :disabled="loading || saving"
          @click="handleSave"
        >
          <svg
            v-if="saving"
            class="btn-spinner"
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-opacity="0.3" stroke-width="2" />
            <path
              d="M14 8a6 6 0 0 0-6-6"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
          </svg>
          <svg
            v-else-if="savedNotice"
            class="btn-check"
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M3.5 8.5 6.5 11.5 12.5 4.5"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span>
            {{
              saving
                ? t('pipelines.detail.saving')
                : savedNotice
                  ? t('pipelines.detail.savedNotice')
                  : t('pipelines.detail.save')
            }}
          </span>
        </button>
      </div>
    </header>

    <div v-if="loading" class="state-box">
      {{ t('pipelines.detail.loading') }}
    </div>

    <div v-else class="detail-layout">
      <aside class="detail-sidebar">
        <nav class="sidebar-nav" aria-label="Pipeline sections">
          <button
            type="button"
            class="sidebar-item"
            :class="{ 'is-active': activeSection === 'overview' }"
            @click="activeSection = 'overview'"
          >
            {{ t('pipelines.detail.nav.overview') }}
          </button>

          <button
            type="button"
            class="sidebar-item"
            :class="{ 'is-active': activeSection === 'pipeline' }"
            @click="activeSection = 'pipeline'"
          >
            {{ t('pipelines.detail.nav.pipeline') }}
          </button>

          <button
            v-if="!isCreateMode"
            type="button"
            class="sidebar-item"
            :class="{ 'is-active': activeSection === 'runs' }"
            @click="activeSection = 'runs'"
          >
            {{ t('pipelines.detail.nav.runs') }}
          </button>
        </nav>
      </aside>

      <section class="detail-content">
        <template v-if="activeSection === 'overview'">
          <h2 class="section-heading">{{ t('pipelines.detail.overviewTitle') }}</h2>

          <dl class="overview-list">
            <div class="overview-item">
              <dt class="overview-label">{{ t('pipelines.detail.nameLabel') }}</dt>
              <dd class="overview-value">{{ name || '—' }}</dd>
            </div>

            <div class="overview-item">
              <dt class="overview-label">{{ t('pipelines.detail.descriptionLabel') }}</dt>
              <dd class="overview-value" :class="{ 'is-muted': !description }">
                {{ description || '—' }}
              </dd>
            </div>

            <div class="overview-item">
              <dt class="overview-label">{{ t('pipelines.detail.triggersLabel') }}</dt>
              <dd class="overview-value">
                <div class="trigger-list">
                  <span v-if="triggers.length === 0" class="is-muted">
                    {{ t('pipelines.detail.triggersEmpty') }}
                  </span>
                  <span v-for="trigger in triggers" v-else :key="trigger" class="trigger-pill">
                    {{ formatTriggerLabel(trigger) }}
                  </span>
                </div>
              </dd>
            </div>
          </dl>
        </template>

        <template v-else-if="activeSection === 'pipeline'">
          <h2 class="section-heading">{{ t('pipelines.detail.sectionTitle') }}</h2>

          <PipelineScriptEditor
            v-model="script"
            :completions="completions"
            :placeholder="t('pipelines.detail.scriptPlaceholder')"
            :error="errorMessage"
            min-height="500px"
            @update:model-value="errorMessage = ''"
          />
        </template>

        <template v-else-if="activeSection === 'runs'">
          <div class="section-head-row">
            <h2 class="section-heading">{{ t('pipelines.detail.runsTitle') }}</h2>
            <button
              type="button"
              class="secondary-btn"
              :disabled="runsLoading"
              @click="loadRuns()"
            >
              {{ t('pipelines.detail.runsRefresh') }}
            </button>
          </div>

          <p v-if="runsError" class="runs-error" role="alert">
            {{ runsError }}
          </p>

          <div class="runs-card">
            <div v-if="runsLoading && runs.length === 0" class="runs-empty">
              {{ t('pipelines.detail.runsLoading') }}
            </div>
            <div v-else-if="runs.length === 0" class="runs-empty">
              {{ t('pipelines.detail.runsEmpty') }}
            </div>
            <ul v-else class="runs-list">
              <li v-for="run in runs" :key="run.runId" class="runs-row">
                <div class="runs-row-main">
                  <div class="runs-row-title">
                    <span class="run-status-pill" :class="runStatusClass(run.status)">
                      {{ formatRunStatus(run.status) }}
                    </span>
                    <span class="run-id mono">#{{ run.runId.slice(0, 8) }}</span>
                  </div>
                  <p v-if="run.workspacePath" class="runs-meta mono">
                    {{ t('pipelines.detail.runsWorkspace') }}: {{ run.workspacePath }}
                  </p>
                  <p v-if="run.errorMessage" class="runs-error-text">
                    {{ run.errorMessage }}
                  </p>
                </div>

                <div class="runs-row-aside tabular">
                  <span class="runs-time">{{ formatTimestamp(run.queuedAt) }}</span>
                  <span class="runs-duration">{{ formatDuration(run.durationMs) }}</span>
                </div>
              </li>
            </ul>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
.detail-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 16px;
  margin-bottom: 24px;
  border-bottom: 1px solid #e5e7eb;
  text-align: left;
}

.header-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.back-link {
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  text-decoration: none;
  width: fit-content;
}

.back-link:hover {
  color: #111827;
}

.detail-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.25;
  color: #111827;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.run-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  cursor: pointer;
  transition:
    background-color 120ms ease-out,
    color 120ms ease-out;
}

.run-btn:hover:not(:disabled) {
  background-color: #f3f4f6;
  color: #111827;
}

.run-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.save-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 72px;
  height: 32px;
  padding: 0 14px;
  font-size: 13px;
  font-weight: 500;
  color: #ffffff;
  background-color: #2563eb;
  border: 1px solid #2563eb;
  border-radius: 6px;
  cursor: pointer;
  transition:
    background-color 180ms ease-out,
    border-color 180ms ease-out,
    transform 120ms ease-out;
}

.save-btn:hover:not(:disabled) {
  background-color: #1d4ed8;
}

.save-btn.is-saved {
  background-color: #059669;
  border-color: #059669;
}

.save-btn.is-saved:hover:not(:disabled) {
  background-color: #047857;
  border-color: #047857;
}

.save-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.btn-spinner {
  animation: spin 0.75s linear infinite;
}

.btn-check {
  animation: popIn 180ms ease-out;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes popIn {
  from {
    opacity: 0;
    transform: scale(0.75);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

.state-box {
  padding: 40px 0;
  font-size: 13px;
  color: #6b7280;
  text-align: left;
}

.detail-layout {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 32px;
  align-items: start;
}

.detail-sidebar {
  position: sticky;
  top: 20px;
  padding-left: 6px;
}

.sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sidebar-item {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  padding: 7px 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  font-size: 13px;
  font-weight: 400;
  color: #374151;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 120ms ease-out,
    color 120ms ease-out;
}

.sidebar-item:hover {
  background-color: #f3f4f6;
  color: #111827;
}

.sidebar-item.is-active {
  background-color: #f3f4f6;
  color: #111827;
  font-weight: 600;
}

.sidebar-item.is-active::before {
  content: '';
  position: absolute;
  left: -6px;
  top: 6px;
  bottom: 6px;
  width: 3px;
  border-radius: 9999px;
  background-color: #2563eb;
}

.detail-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  text-align: left;
}

.section-heading {
  margin: 0;
  padding-bottom: 10px;
  font-size: 18px;
  font-weight: 500;
  line-height: 1.3;
  color: #111827;
  border-bottom: 1px solid #e5e7eb;
}

.section-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 1px solid #e5e7eb;
}

.section-head-row .section-heading {
  padding-bottom: 0;
  border-bottom: none;
}

.secondary-btn {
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

.secondary-btn:hover:not(:disabled) {
  background-color: #f3f4f6;
  color: #111827;
}

.secondary-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.overview-list {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 560px;
}

.overview-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.overview-label {
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
}

.overview-value {
  margin: 0;
  font-size: 14px;
  color: #111827;
}

.is-muted {
  color: #9ca3af;
}

.trigger-list {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.trigger-pill {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  border: 1px solid #bfdbfe;
  border-radius: 9999px;
  background-color: #eff6ff;
  font-size: 12px;
  font-weight: 500;
  color: #1d4ed8;
}

.runs-error {
  margin: 0;
  padding: 10px 12px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.runs-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
}

.runs-empty {
  padding: 36px 20px;
  font-size: 13px;
  color: #6b7280;
}

.runs-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.runs-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  border-bottom: 1px solid #e5e7eb;
}

.runs-row:last-child {
  border-bottom: none;
}

.runs-row-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.runs-row-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.run-status-pill {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 600;
}

.run-status-pill.is-succeeded {
  background-color: #ecfdf5;
  color: #047857;
}

.run-status-pill.is-failed {
  background-color: #fef2f2;
  color: #b91c1c;
}

.run-status-pill.is-running {
  background-color: #eff6ff;
  color: #1d4ed8;
}

.run-status-pill.is-cancelled {
  background-color: #f3f4f6;
  color: #4b5563;
}

.run-status-pill.is-queued {
  background-color: #fffbeb;
  color: #b45309;
}

.run-id {
  font-size: 13px;
  font-weight: 500;
  color: #111827;
}

.runs-meta {
  margin: 0;
  font-size: 12px;
  color: #6b7280;
  word-break: break-all;
}

.runs-error-text {
  margin: 0;
  font-size: 12px;
  color: #dc2626;
}

.runs-row-aside {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
  font-size: 12px;
  color: #6b7280;
}

.runs-duration {
  color: #374151;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 840px) {
  .detail-layout {
    grid-template-columns: 1fr;
    gap: 16px;
  }

  .detail-sidebar {
    position: static;
  }
}
</style>
