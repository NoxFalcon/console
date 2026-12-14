<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import type { DeviceSummary } from '../../../api/device'

interface Props {
  devices: DeviceSummary[]
  loading?: boolean
  removingId?: string
}

withDefaults(defineProps<Props>(), {
  loading: false,
  removingId: '',
})

const emit = defineEmits<{
  remove: [id: string]
}>()

const { t } = useI18n()
const pendingRemoveId = ref('')

/**
 * 截断展示过长的 Base64URL 公钥标识，保留首尾字符便于辨识。
 *
 * @param id 完整设备公钥标识
 * @return 截断后的展示文本
 */
function formatShortId(id: string): string {
  if (id.length <= 24) {
    return id
  }
  return `${id.slice(0, 12)}...${id.slice(-8)}`
}

/**
 * 触发行内移除二次确认状态。
 *
 * @param id 目标设备唯一标识
 * @return 无返回值
 */
function handleRequestRemove(id: string): void {
  pendingRemoveId.value = id
}

/**
 * 确认移除目标设备并重置待确认状态。
 *
 * @param id 目标设备唯一标识
 * @return 无返回值
 */
function handleConfirmRemove(id: string): void {
  pendingRemoveId.value = ''
  emit('remove', id)
}

/**
 * 取消当前移除二次确认。
 *
 * @return 无返回值
 */
function handleCancelRemove(): void {
  pendingRemoveId.value = ''
}
</script>

<template>
  <section class="list-card" aria-label="Registered Devices">
    <div v-if="loading && devices.length === 0" class="state-box">
      {{ t('devices.loading') }}
    </div>

    <div v-else-if="devices.length === 0" class="state-box">
      {{ t('devices.empty') }}
    </div>

    <div v-else class="table-wrap">
      <table class="device-table">
        <thead>
          <tr>
            <th>{{ t('devices.columns.name') }}</th>
            <th>{{ t('devices.columns.id') }}</th>
            <th>{{ t('devices.columns.status') }}</th>
            <th class="col-actions">{{ t('devices.columns.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="device in devices" :key="device.id">
            <td class="cell-name">{{ device.name }}</td>
            <td class="cell-id mono" :title="device.id">
              {{ formatShortId(device.id) }}
            </td>
            <td>
              <span class="status-cell">
                <span class="status-dot" :class="device.online ? 'is-online' : 'is-offline'" />
                <span>{{
                  device.online ? t('devices.status.online') : t('devices.status.offline')
                }}</span>
              </span>
            </td>
            <td class="col-actions">
              <div class="row-actions">
                <RouterLink
                  :to="{ name: 'device-detail', params: { id: device.id } }"
                  class="link-btn"
                >
                  {{ t('devices.actions.detail') }}
                </RouterLink>

                <template v-if="pendingRemoveId === device.id">
                  <button
                    type="button"
                    class="link-btn is-danger"
                    :disabled="removingId === device.id"
                    @click="handleConfirmRemove(device.id)"
                  >
                    {{ t('devices.actions.confirmRemove') }}
                  </button>
                  <button
                    type="button"
                    class="link-btn"
                    :disabled="removingId === device.id"
                    @click="handleCancelRemove"
                  >
                    {{ t('devices.actions.cancel') }}
                  </button>
                </template>
                <button
                  v-else
                  type="button"
                  class="link-btn is-danger"
                  :disabled="removingId === device.id"
                  @click="handleRequestRemove(device.id)"
                >
                  {{ t('devices.actions.remove') }}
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

.device-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.device-table th {
  padding: 12px 20px;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  background-color: #fafafa;
  border-bottom: 1px solid #e5e7eb;
}

.device-table td {
  padding: 14px 20px;
  font-size: 13px;
  color: #374151;
  border-bottom: 1px solid #e5e7eb;
}

.device-table tbody tr:last-child td {
  border-bottom: none;
}

.cell-name {
  font-weight: 500;
  color: #111827;
}

.cell-id {
  font-size: 12px;
  color: #4b5563;
}

.status-cell {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: #374151;
  white-space: nowrap;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.status-dot.is-online {
  background-color: #059669;
}

.status-dot.is-offline {
  background-color: #9ca3af;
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
