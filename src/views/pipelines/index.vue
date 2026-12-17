<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { deletePipeline, listPipelines, type PipelineItem } from '../../api/pipeline'

const { t } = useI18n()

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
      item.description.toLowerCase().includes(query),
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
      </div>

      <div class="header-actions">
        <button type="button" class="refresh-btn" :disabled="loading" @click="loadPipelines">
          {{ t('pipelines.refresh') }}
        </button>
        <RouterLink to="/pipelines/new" class="create-btn">
          {{ t('pipelines.create') }}
        </RouterLink>
      </div>
    </header>

    <p v-if="errorMessage" class="page-error" role="alert">
      {{ errorMessage }}
    </p>

    <section class="list-card">
      <div class="filter-bar">
        <span class="filter-count tabular">
          {{ t('pipelines.count', { count: filteredPipelines.length }) }}
        </span>
        <input
          v-model="searchQuery"
          type="search"
          class="search-input"
          :placeholder="t('pipelines.searchPlaceholder')"
        />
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
            <RouterLink
              :to="{ name: 'pipeline-detail', params: { id: item.id } }"
              class="row-title"
            >
              {{ item.name }}
            </RouterLink>
            <p v-if="item.description" class="row-description">
              {{ item.description }}
            </p>
          </div>

          <div class="row-actions">
            <template v-if="pendingRemoveId === item.id">
              <button
                type="button"
                class="row-btn is-danger"
                :disabled="removingId === item.id"
                @click="confirmRemove(item.id)"
              >
                {{ t('pipelines.actions.confirmRemove') }}
              </button>
              <button
                type="button"
                class="row-btn"
                :disabled="removingId === item.id"
                @click="cancelRemove"
              >
                {{ t('pipelines.actions.cancel') }}
              </button>
            </template>
            <template v-else>
              <RouterLink
                :to="{ name: 'pipeline-detail', params: { id: item.id } }"
                class="row-btn"
              >
                {{ t('pipelines.actions.edit') }}
              </RouterLink>
              <button
                type="button"
                class="row-btn is-danger"
                @click="requestRemove(item.id)"
              >
                {{ t('pipelines.actions.remove') }}
              </button>
            </template>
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

.create-btn {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: #ffffff;
  background-color: #2563eb;
  border: 1px solid #2563eb;
  border-radius: 6px;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}

.create-btn:hover {
  background-color: #1d4ed8;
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

.filter-count {
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.search-input {
  width: 260px;
  max-width: 100%;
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
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.row-title {
  width: fit-content;
  font-size: 14px;
  font-weight: 600;
  color: #111827;
  text-decoration: none;
  word-break: break-word;
}

.row-title:hover {
  color: #2563eb;
}

.row-description {
  margin: 0;
  font-size: 12.5px;
  color: #6b7280;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.row-btn {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  text-decoration: none;
  cursor: pointer;
  transition:
    background-color 120ms ease-out,
    border-color 120ms ease-out,
    color 120ms ease-out;
}

.row-btn:hover:not(:disabled) {
  background-color: #f3f4f6;
  color: #111827;
}

.row-btn.is-danger {
  color: #dc2626;
}

.row-btn.is-danger:hover:not(:disabled) {
  background-color: #fef2f2;
  border-color: #fecaca;
}

.row-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 720px) {
  .actions-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .row-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
