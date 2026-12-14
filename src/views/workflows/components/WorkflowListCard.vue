<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import type { WorkflowSummary } from '../../../api/workflow'

interface Props {
  workflows: WorkflowSummary[]
  loading?: boolean
  triggeringId?: string
  removingId?: string
}

withDefaults(defineProps<Props>(), {
  loading: false,
  triggeringId: '',
  removingId: '',
})

const emit = defineEmits<{
  trigger: [id: string]
  remove: [id: string]
}>()

const { t, locale } = useI18n()
const pendingRemoveId = ref('')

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
    hour12: false,
  }).format(new Date(timestampSec * 1000))
}

/**
 * 确认删除指定工作流并重置二次确认状态。
 *
 * @param id 工作流唯一标识
 * @return 无返回值
 */
function handleConfirmRemove(id: string): void {
  pendingRemoveId.value = ''
  emit('remove', id)
}
</script>

<template>
  <section class="list-card" aria-label="Workflows">
    <div v-if="loading && workflows.length === 0" class="state-box">
      {{ t('workflows.loading') }}
    </div>

    <div v-else-if="workflows.length === 0" class="state-box">
      {{ t('workflows.empty') }}
    </div>

    <div v-else class="table-wrap">
      <table class="workflow-table">
        <thead>
          <tr>
            <th>{{ t('workflows.columns.name') }}</th>
            <th>{{ t('workflows.columns.description') }}</th>
            <th>{{ t('workflows.columns.updatedAt') }}</th>
            <th class="col-actions">{{ t('workflows.columns.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="workflow in workflows" :key="workflow.id">
            <td class="cell-name">
              <RouterLink
                :to="{ name: 'workflow-editor', params: { id: workflow.id } }"
                class="name-link"
              >
                {{ workflow.name }}
              </RouterLink>
            </td>
            <td class="cell-desc">{{ workflow.description || '—' }}</td>
            <td class="cell-time mono tabular">{{ formatTimestamp(workflow.updatedAt) }}</td>
            <td class="col-actions">
              <div class="row-actions">
                <RouterLink
                  :to="{ name: 'workflow-editor', params: { id: workflow.id } }"
                  class="link-btn"
                >
                  {{ t('workflows.actions.edit') }}
                </RouterLink>
                <button
                  type="button"
                  class="link-btn"
                  :disabled="triggeringId === workflow.id || removingId === workflow.id"
                  @click="emit('trigger', workflow.id)"
                >
                  {{
                    triggeringId === workflow.id
                      ? t('workflows.actions.running')
                      : t('workflows.actions.run')
                  }}
                </button>

                <template v-if="pendingRemoveId === workflow.id">
                  <button
                    type="button"
                    class="link-btn is-danger"
                    :disabled="removingId === workflow.id"
                    @click="handleConfirmRemove(workflow.id)"
                  >
                    {{ t('workflows.actions.confirmRemove') }}
                  </button>
                  <button
                    type="button"
                    class="link-btn"
                    :disabled="removingId === workflow.id"
                    @click="pendingRemoveId = ''"
                  >
                    {{ t('workflows.actions.cancel') }}
                  </button>
                </template>
                <button
                  v-else
                  type="button"
                  class="link-btn is-danger"
                  :disabled="removingId === workflow.id"
                  @click="pendingRemoveId = workflow.id"
                >
                  {{ t('workflows.actions.remove') }}
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.list-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
  text-align: left;
}

.state-box {
  padding: 40px 24px;
  font-size: 13px;
  color: #6b7280;
}

.table-wrap {
  overflow-x: auto;
}

.workflow-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.workflow-table th {
  padding: 12px 20px;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  background-color: #fafafa;
  border-bottom: 1px solid #e5e7eb;
}

.workflow-table td {
  padding: 14px 20px;
  font-size: 13px;
  color: #374151;
  border-bottom: 1px solid #e5e7eb;
}

.workflow-table tbody tr:last-child td {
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

.cell-desc {
  color: #4b5563;
}

.cell-time {
  font-size: 12px;
  color: #6b7280;
  white-space: nowrap;
}

.col-actions {
  text-align: right;
  white-space: nowrap;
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
  text-decoration: none;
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
</style>
