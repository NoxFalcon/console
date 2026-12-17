<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  createPipeline,
  getPipeline,
  listPipelineCompletions,
  updatePipeline,
  type PipelineDslCompletion,
} from '../../api/pipeline'
import { ApiError } from '../../api/types'
import PipelineScriptEditor from '../../components/pipeline/PipelineScriptEditor.vue'

type DetailSection = 'general' | 'pipeline'

const DEFAULT_PIPELINE_TEMPLATE = `pipeline {
  
}
`

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const activeSection = ref<DetailSection>('general')
const loading = ref(false)
const saving = ref(false)
const errorMessage = ref('')
const savedNotice = ref(false)

const name = ref('')
const savedName = ref('')
const description = ref('')
const script = ref('')
const nameLocked = ref(false)
const descriptionLocked = ref(false)
const triggers = ref<string[]>([])
const completions = ref<PipelineDslCompletion[]>([])
let savedTimer: number | undefined

const pipelineId = computed(() => {
  const raw = route.params.id
  return typeof raw === 'string' && raw.length > 0 ? raw : null
})

const isCreateMode = computed(() => pipelineId.value === null)

const pageTitle = computed(() => {
  if (isCreateMode.value) {
    return t('pipelines.detail.createTitle')
  }
  return savedName.value || `#${pipelineId.value?.slice(0, 8)}`
})

onMounted(() => {
  void loadCompletions()
  void loadDetail()
})

onBeforeUnmount(() => {
  if (savedTimer !== undefined) {
    window.clearTimeout(savedTimer)
  }
})

watch(
  () => route.params.id,
  () => {
    void loadDetail()
  },
)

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
 * 根据当前路由参数加载流水线详情或初始化默认脚本。
 *
 * @return 异步加载完成 Promise
 */
async function loadDetail(): Promise<void> {
  errorMessage.value = ''
  savedNotice.value = false

  if (!pipelineId.value) {
    name.value = ''
    savedName.value = ''
    description.value = ''
    nameLocked.value = false
    descriptionLocked.value = false
    triggers.value = []
    script.value = DEFAULT_PIPELINE_TEMPLATE
    return
  }

  loading.value = true
  try {
    const detail = await getPipeline(pipelineId.value)
    name.value = detail.name
    savedName.value = detail.name
    description.value = detail.description
    nameLocked.value = Boolean(detail.nameLocked)
    descriptionLocked.value = Boolean(detail.descriptionLocked)
    triggers.value = detail.triggers ?? []
    script.value = detail.script
  } catch (err) {
    errorMessage.value = err instanceof ApiError || err instanceof Error ? err.message : String(err)
  } finally {
    loading.value = false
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
 * 校验并保存流水线（新建或更新），成功后在新建模式跳转至详情路由。
 *
 * @return 异步保存完成 Promise
 */
async function handleSave(): Promise<void> {
  errorMessage.value = ''
  savedNotice.value = false

  const trimmedName = name.value.trim()
  const declaresNameInScript = /^\s*name\s*(?:\(|['"])/m.test(script.value)
  if (!trimmedName && !nameLocked.value && !declaresNameInScript) {
    activeSection.value = 'general'
    errorMessage.value = t('pipelines.detail.nameRequired')
    return
  }
  if (!script.value.trim()) {
    activeSection.value = 'pipeline'
    errorMessage.value = t('pipelines.detail.scriptRequired')
    return
  }

  saving.value = true
  try {
    const payload = {
      name: trimmedName,
      description: description.value.trim(),
      script: script.value,
    }
    if (isCreateMode.value) {
      const created = await createPipeline(payload)
      name.value = created.name
      savedName.value = created.name
      description.value = created.description
      nameLocked.value = Boolean(created.nameLocked)
      descriptionLocked.value = Boolean(created.descriptionLocked)
      triggers.value = created.triggers ?? []
      await router.replace({ name: 'pipeline-detail', params: { id: created.id } })
      showSavedNotice()
    } else if (pipelineId.value) {
      const updated = await updatePipeline(pipelineId.value, payload)
      name.value = updated.name
      savedName.value = updated.name
      description.value = updated.description
      nameLocked.value = Boolean(updated.nameLocked)
      descriptionLocked.value = Boolean(updated.descriptionLocked)
      triggers.value = updated.triggers ?? []
      script.value = updated.script
      showSavedNotice()
    }
  } catch (err) {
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
            :class="{ 'is-active': activeSection === 'general' }"
            @click="activeSection = 'general'"
          >
            {{ t('pipelines.detail.nav.general') }}
          </button>

          <button
            type="button"
            class="sidebar-item"
            :class="{ 'is-active': activeSection === 'pipeline' }"
            @click="activeSection = 'pipeline'"
          >
            {{ t('pipelines.detail.nav.pipeline') }}
          </button>
        </nav>
      </aside>

      <section class="detail-content">
        <template v-if="activeSection === 'general'">
          <h2 class="section-heading">{{ t('pipelines.detail.generalTitle') }}</h2>

          <p v-if="errorMessage" class="page-error" role="alert">
            {{ errorMessage }}
          </p>

          <div class="settings-form">
            <label class="field">
              <span class="field-label-row">
                <span class="field-label">{{ t('pipelines.detail.nameLabel') }}</span>
                <span v-if="nameLocked" class="locked-badge">{{ t('pipelines.detail.lockedBadge') }}</span>
              </span>
              <input
                v-model="name"
                type="text"
                class="field-input"
                :disabled="nameLocked"
                :placeholder="t('pipelines.detail.namePlaceholder')"
              />
              <span class="field-hint">
                {{ nameLocked ? t('pipelines.detail.lockedByScriptHint') : t('pipelines.detail.nameHint') }}
              </span>
            </label>

            <label class="field">
              <span class="field-label-row">
                <span class="field-label">{{ t('pipelines.detail.descriptionLabel') }}</span>
                <span v-if="descriptionLocked" class="locked-badge">{{ t('pipelines.detail.lockedBadge') }}</span>
              </span>
              <textarea
                v-model="description"
                rows="3"
                class="field-textarea"
                :disabled="descriptionLocked"
                :placeholder="t('pipelines.detail.descriptionPlaceholder')"
              />
              <span class="field-hint">
                {{ descriptionLocked ? t('pipelines.detail.lockedByScriptHint') : t('pipelines.detail.descriptionHint') }}
              </span>
            </label>

            <div class="field">
              <span class="field-label">{{ t('pipelines.detail.triggersLabel') }}</span>
              <div class="trigger-list">
                <span v-if="triggers.length === 0" class="trigger-empty">
                  {{ t('pipelines.detail.triggersEmpty') }}
                </span>
                <span v-for="trigger in triggers" v-else :key="trigger" class="trigger-pill">
                  {{ formatTriggerLabel(trigger) }}
                </span>
              </div>
              <span class="field-hint">{{ t('pipelines.detail.triggersHint') }}</span>
            </div>
          </div>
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

.page-error {
  margin: 0;
  padding: 10px 12px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.settings-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-width: 520px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.field-label {
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.locked-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border: 1px solid #e5e7eb;
  border-radius: 9999px;
  background-color: #f3f4f6;
  font-size: 11px;
  font-weight: 500;
  color: #4b5563;
}

.field-input:disabled,
.field-textarea:disabled {
  background-color: #f3f4f6;
  color: #6b7280;
  cursor: not-allowed;
}

.field-input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background-color: #ffffff;
  font-size: 13px;
  color: #111827;
  outline: none;
}

.field-textarea {
  padding: 8px 10px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background-color: #ffffff;
  font-family: inherit;
  font-size: 13px;
  color: #111827;
  outline: none;
  resize: vertical;
}

.field-input:focus,
.field-textarea:focus {
  border-color: #2563eb;
}

.field-hint {
  font-size: 12px;
  color: #6b7280;
}

.trigger-list {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-height: 28px;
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

.trigger-empty {
  font-size: 13px;
  color: #9ca3af;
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
