<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import type { WorkflowSummary } from '../../../api/workflow'
import BuildHistoryBars from './BuildHistoryBars.vue'

interface Props {
  workflows: WorkflowSummary[]
  loading?: boolean
  triggeringId?: string
  togglingId?: string
  removingId?: string
}

withDefaults(defineProps<Props>(), {
  loading: false,
  triggeringId: '',
  togglingId: '',
  removingId: '',
})

const emit = defineEmits<{
  'toggle-active': [workflow: WorkflowSummary]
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
 * 判断工作流是否包含可手动触发的节点类型。
 *
 * @param workflow 工作流摘要
 * @return 包含手动触发器返回 true
 */
function hasManualTrigger(workflow: WorkflowSummary): boolean {
  return workflow.triggerTypes.includes('trigger.manual')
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
            <th>{{ t('workflows.columns.active') }}</th>
            <th>{{ t('workflows.columns.lastRun') }}</th>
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
            <td>
              <button
                type="button"
                class="active-pill"
                :class="{ 'is-active': workflow.active }"
                :disabled="togglingId === workflow.id"
                @click="emit('toggle-active', workflow)"
              >
                <span class="active-dot" />
                {{
                  workflow.active
                    ? t('workflows.activeState.enabled')
                    : t('workflows.activeState.disabled')
                }}
              </button>
            </td>
            <td class="cell-meta">
              <BuildHistoryBars :workflow-id="workflow.id" :runs="workflow.recentRuns ?? []" />
            </td>
            <td class="cell-time mono tabular">{{ formatTimestamp(workflow.updatedAt) }}</td>
            <td class="col-actions">
              <div class="row-actions">
                <RouterLink
                  :to="{
                    name: 'workflow-editor',
                    params: { id: workflow.id },
                    query: { tab: 'runs' },
                  }"
                  class="link-btn"
                >
                  {{ t('workflows.actions.runs') }}
                </RouterLink>
                <button
                  type="button"
                  class="link-btn"
                  :disabled="
                    triggeringId === workflow.id ||
                    removingId === workflow.id ||
                    !hasManualTrigger(workflow)
                  "
                  :title="
                    !hasManualTrigger(workflow) ? t('workflows.actions.noManualTrigger') : undefined
                  "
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

.cell-meta {
  font-size: 12px;
  color: #4b5563;
  white-space: nowrap;
}

.active-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  background-color: #f3f4f6;
  border: 1px solid #e5e7eb;
  border-radius: 9999px;
  cursor: pointer;
}

.active-pill.is-active {
  color: #15803d;
  background-color: #dcfce7;
  border-color: #bbf7d0;
}

.active-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: currentColor;
}

.run-badge {
  display: inline-block;
  padding: 1px 8px;
  font-size: 11px;
  font-weight: 600;
  border-radius: 9999px;
  background-color: #f3f4f6;
  color: #4b5563;
}

.run-badge.is-succeeded {
  background-color: #dcfce7;
  color: #15803d;
}

.run-badge.is-failed {
  background-color: #fee2e2;
  color: #b91c1c;
}

.run-badge.is-running {
  background-color: #dbeafe;
  color: #1d4ed8;
}
</style>
