<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { deletePipeline, listPipelines, type PipelineItem } from '../../api/pipeline'

const { t, locale } = useI18n()

const pipelines = ref<PipelineItem[]>([])
const loading = ref(false)
const errorMessage = ref('')
const searchQuery = ref('')
const pendingRemoveId = ref('')
const removingId = ref('')

const filteredPipelines = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) {
    return pipelines.value
  }
  return pipelines.value.filter(
    (item) =>
      item.name.toLowerCase().includes(query) ||
      item.description.toLowerCase().includes(query) ||
      item.id.toLowerCase().includes(query),
  )
})

onMounted(() => {
  void loadPipelines()
})

/**
 * 从后端加载全部流水线列表。
 *
 * @return 异步加载完成 Promise
 */
async function loadPipelines(): Promise<void> {
  loading.value = true
  errorMessage.value = ''
  try {
    pipelines.value = await listPipelines()
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err)
  } finally {
    loading.value = false
  }
}

/**
 * 将 Unix 秒级时间戳格式化为本地日期时间文本。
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
    hour12: false,
  }).format(new Date(timestampSec * 1000))
}

/**
 * 截取流水线 ID 前 8 位用于紧凑展示。
 *
 * @param id 流水线完整 ID
 * @return 短 ID 文本
 */
function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id
}

/**
 * 触发指定流水线的行内删除二次确认。
 *
 * @param id 流水线唯一标识
 * @return 无返回值
 */
function requestRemove(id: string): void {
  pendingRemoveId.value = id
}

/**
 * 取消行内删除确认状态。
 *
 * @return 无返回值
 */
function cancelRemove(): void {
  pendingRemoveId.value = ''
}

/**
 * 确认删除指定流水线并刷新列表。
 *
 * @param id 流水线唯一标识
 * @return 异步删除完成 Promise
 */
async function confirmRemove(id: string): Promise<void> {
  removingId.value = id
  errorMessage.value = ''
  try {
    await deletePipeline(id)
    pendingRemoveId.value = ''
    pipelines.value = pipelines.value.filter((item) => item.id !== id)
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err)
  } finally {
    removingId.value = ''
  }
}
</script>

<template>
  <div>
    <header class="pipelines-header">
      <div class="header-left">
        <h1 class="pipelines-title">{{ t('pipelines.title') }}</h1>
        <span class="pipelines-count tabular">
          {{ t('pipelines.count', { count: pipelines.length }) }}
        </span>
      </div>

      <div class="header-actions">
        <button type="button" class="refresh-btn" :disabled="loading" @click="loadPipelines">
          {{ t('pipelines.refresh') }}
        </button>
      </div>
    </header>

    <p v-if="errorMessage" class="page-error" role="alert">
      {{ errorMessage }}
    </p>

    <section class="list-card">
      <div class="filter-bar">
        <input
          v-model="searchQuery"
          type="search"
          class="search-input"
          :placeholder="t('pipelines.searchPlaceholder')"
        />
        <span class="filter-count tabular">
          {{ t('pipelines.count', { count: filteredPipelines.length }) }}
        </span>
      </div>

      <div v-if="loading && pipelines.length === 0" class="state-box">
        {{ t('pipelines.loading') }}
      </div>

      <div v-else-if="pipelines.length === 0" class="state-box">
        {{ t('pipelines.empty') }}
      </div>

      <div v-else-if="filteredPipelines.length === 0" class="state-box">
        {{ t('pipelines.emptyFiltered') }}
      </div>

      <ul v-else class="actions-list">
        <li v-for="item in filteredPipelines" :key="item.id" class="actions-row">
          <div class="row-main">
            <span class="row-icon" aria-hidden="true">
              <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor">
                <path
                  d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm4.879-2.773 4.264 2.559a.25.25 0 0 1 0 .428l-4.264 2.559A.25.25 0 0 1 6 10.559V5.442a.25.25 0 0 1 .379-.215Z"
                />
              </svg>
            </span>

            <div class="row-content">
              <div class="row-title-line">
                <span class="row-title">{{ item.name }}</span>
                <span class="dsl-badge mono">{{ t('pipelines.dslBadge') }}</span>
              </div>

              <p class="row-description" :class="{ 'is-empty': !item.description }">
                {{ item.description || t('pipelines.noDescription') }}
              </p>

              <div class="row-meta">
                <span class="meta-id mono" :title="item.id">#{{ shortId(item.id) }}</span>
                <span aria-hidden="true">·</span>
                <span class="tabular">
                  {{ t('pipelines.createdAt') }} {{ formatTimestamp(item.createdAt) }}
                </span>
              </div>
            </div>
          </div>

          <div class="row-aside">
            <div class="row-updated tabular">
              <span class="updated-label">{{ t('pipelines.updatedAt') }}</span>
              <span class="updated-value">{{ formatTimestamp(item.updatedAt) }}</span>
            </div>

            <div class="row-actions">
              <template v-if="pendingRemoveId === item.id">
                <button
                  type="button"
                  class="link-btn is-danger"
                  :disabled="removingId === item.id"
                  @click="confirmRemove(item.id)"
                >
                  {{ t('pipelines.actions.confirmRemove') }}
                </button>
                <button
                  type="button"
                  class="link-btn"
                  :disabled="removingId === item.id"
                  @click="cancelRemove"
                >
                  {{ t('pipelines.actions.cancel') }}
                </button>
              </template>
              <button
                v-else
                type="button"
                class="link-btn is-danger"
                @click="requestRemove(item.id)"
              >
                {{ t('pipelines.actions.remove') }}
              </button>
            </div>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.pipelines-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 16px;
  margin-bottom: 24px;
  border-bottom: 1px solid #e5e7eb;
  text-align: left;
}

.header-left {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.pipelines-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.25;
  color: #111827;
}

.pipelines-count {
  font-size: 13px;
  color: #6b7280;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.refresh-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
  transition:
    border-color 120ms ease-out,
    color 120ms ease-out;
}

.refresh-btn:hover:not(:disabled) {
  color: #111827;
  border-color: #d1d5db;
}

.refresh-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.page-error {
  margin: 0 0 16px;
  padding: 10px 12px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
  text-align: left;
}

.list-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
  text-align: left;
}

.filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid #e5e7eb;
  background-color: #fafafa;
  flex-wrap: wrap;
}

.search-input {
  min-width: 220px;
  max-width: 320px;
  flex: 1;
  height: 32px;
  padding: 0 10px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background-color: #ffffff;
  font-size: 13px;
  color: #111827;
  outline: none;
}

.search-input:focus {
  border-color: #2563eb;
}

.filter-count {
  font-size: 12px;
  color: #6b7280;
}

.state-box {
  padding: 40px 24px;
  font-size: 13px;
  color: #6b7280;
}

.actions-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.actions-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 20px;
  border-bottom: 1px solid #e5e7eb;
  transition: background-color 120ms ease-out;
}

.actions-row:last-child {
  border-bottom: none;
}

.actions-row:hover {
  background-color: #fafafa;
}

.row-main {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.row-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 2px;
  color: #6b7280;
  flex-shrink: 0;
}

.row-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.row-title-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.row-title {
  font-size: 14px;
  font-weight: 500;
  color: #111827;
  word-break: break-word;
}

.dsl-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border: 1px solid #e5e7eb;
  border-radius: 9999px;
  background-color: #fafafa;
  font-size: 11px;
  font-weight: 500;
  color: #4b5563;
}

.row-description {
  margin: 0;
  font-size: 13px;
  color: #4b5563;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-description.is-empty {
  color: #9ca3af;
}

.row-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #6b7280;
  flex-wrap: wrap;
}

.meta-id {
  color: #4b5563;
}

.row-aside {
  display: flex;
  align-items: center;
  gap: 20px;
  flex-shrink: 0;
}

.row-updated {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  font-size: 12px;
  color: #6b7280;
}

.updated-value {
  color: #374151;
}

.row-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}

.link-btn {
  padding: 0;
  font-size: 12px;
  font-weight: 500;
  color: #2563eb;
  background: transparent;
  border: none;
  cursor: pointer;
}

.link-btn:hover:not(:disabled) {
  text-decoration: underline;
}

.link-btn.is-danger {
  color: #dc2626;
}

.link-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 720px) {
  .actions-row {
    flex-direction: column;
    align-items: flex-start;
  }

  .row-aside {
    width: 100%;
    justify-content: space-between;
  }

  .row-updated {
    align-items: flex-start;
  }
}
</style>
