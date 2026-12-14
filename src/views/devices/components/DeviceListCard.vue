<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import type { DeviceSummary } from '../../../api/device'

interface Props {
  devices: DeviceSummary[]
  loading?: boolean
  removingId?: string
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  removingId: '',
})

const emit = defineEmits<{
  remove: [id: string]
}>()

const { t, locale } = useI18n()
const pendingRemoveId = ref('')
const searchQuery = ref('')
const statusFilter = ref<'all' | 'online' | 'offline'>('all')
const nowSec = ref(Math.floor(Date.now() / 1000))
let tickTimer: number | undefined

const filteredDevices = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  return props.devices.filter((device) => {
    if (statusFilter.value === 'online' && !device.online) {
      return false
    }
    if (statusFilter.value === 'offline' && device.online) {
      return false
    }
    if (query && !device.name.toLowerCase().includes(query)) {
      return false
    }
    return true
  })
})

onMounted(() => {
  tickTimer = window.setInterval(() => {
    nowSec.value = Math.floor(Date.now() / 1000)
  }, 30000)
})

onBeforeUnmount(() => {
  if (tickTimer !== undefined) {
    window.clearInterval(tickTimer)
  }
})

/**
 * 组合展示操作系统与 CPU 架构，缺失时返回占位符。
 *
 * @param os 操作系统名称
 * @param arch CPU 架构
 * @return 平台标识文本
 */
function formatPlatform(os: string | null, arch: string | null): string {
  if (os && arch) {
    return `${os}/${arch}`
  }
  return os || arch || '—'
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
 * 将 Unix 秒级时间戳格式化为模糊时间区间。
 *
 * @param timestampSec Unix 秒级时间戳
 * @return 模糊时间区间描述文本
 */
function formatFuzzyHeartbeat(timestampSec: number): string {
  const diffSec = Math.max(0, nowSec.value - timestampSec)
  if (diffSec < 60) {
    return t('devices.heartbeat.withinMinute')
  }
  if (diffSec < 600) {
    return t('devices.heartbeat.withinTenMinutes')
  }
  if (diffSec < 3600) {
    return t('devices.heartbeat.withinHour')
  }
  if (diffSec < 86400) {
    return t('devices.heartbeat.withinDay')
  }
  if (diffSec < 7 * 86400) {
    return t('devices.heartbeat.withinWeek')
  }
  if (diffSec < 30 * 86400) {
    return t('devices.heartbeat.withinMonth')
  }
  return t('devices.heartbeat.overMonth')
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
    <div v-if="devices.length > 0" class="filter-bar">
      <input
        v-model="searchQuery"
        type="search"
        class="search-input"
        :placeholder="t('devices.filter.searchPlaceholder')"
      />

      <div class="status-pills" role="group">
        <button
          type="button"
          class="pill-btn"
          :class="{ 'is-active': statusFilter === 'all' }"
          @click="statusFilter = 'all'"
        >
          {{ t('devices.filter.all') }}
        </button>
        <button
          type="button"
          class="pill-btn"
          :class="{ 'is-active': statusFilter === 'online' }"
          @click="statusFilter = 'online'"
        >
          {{ t('devices.filter.online') }}
        </button>
        <button
          type="button"
          class="pill-btn"
          :class="{ 'is-active': statusFilter === 'offline' }"
          @click="statusFilter = 'offline'"
        >
          {{ t('devices.filter.offline') }}
        </button>
      </div>
    </div>

    <div v-if="loading && devices.length === 0" class="state-box">
      {{ t('devices.loading') }}
    </div>

    <div v-else-if="devices.length === 0" class="state-box">
      {{ t('devices.empty') }}
    </div>

    <div v-else-if="filteredDevices.length === 0" class="state-box">
      {{ t('devices.emptyFiltered') }}
    </div>

    <div v-else class="table-wrap">
      <table class="device-table">
        <thead>
          <tr>
            <th>{{ t('devices.columns.name') }}</th>
            <th>{{ t('devices.columns.status') }}</th>
            <th>{{ t('devices.columns.platform') }}</th>
            <th>{{ t('devices.columns.agentVersion') }}</th>
            <th>{{ t('devices.columns.lastSeenAt') }}</th>
            <th class="col-actions">{{ t('devices.columns.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="device in filteredDevices" :key="device.id">
            <td class="cell-name">
              <RouterLink
                :to="{ name: 'device-detail', params: { id: device.id } }"
                class="name-link"
              >
                {{ device.name }}
              </RouterLink>
            </td>
            <td>
              <span class="status-cell">
                <span class="status-dot" :class="device.online ? 'is-online' : 'is-offline'" />
                <span>{{
                  device.online ? t('devices.status.online') : t('devices.status.offline')
                }}</span>
              </span>
            </td>
            <td class="mono tabular">{{ formatPlatform(device.os, device.arch) }}</td>
            <td class="mono tabular">{{ device.agentVersion || '—' }}</td>
            <td
              class="tabular"
              :title="device.lastSeenAt !== null ? formatTimestamp(device.lastSeenAt) : undefined"
            >
              {{ device.lastSeenAt !== null ? formatFuzzyHeartbeat(device.lastSeenAt) : '—' }}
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

.status-pills {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.pill-btn {
  height: 28px;
  padding: 0 10px;
  border: 1px solid #d1d5db;
  border-radius: 9999px;
  background-color: #ffffff;
  color: #4b5563;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.pill-btn:hover {
  background-color: #f3f4f6;
}

.pill-btn.is-active {
  background-color: #2563eb;
  border-color: #2563eb;
  color: #ffffff;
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

.name-link {
  color: #111827;
  text-decoration: none;
}

.name-link:hover {
  color: #2563eb;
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
