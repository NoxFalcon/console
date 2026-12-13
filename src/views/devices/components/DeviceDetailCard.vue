<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { DeviceDetail } from '../../../api/device'

interface Props {
  device: DeviceDetail | null
  loading?: boolean
}

withDefaults(defineProps<Props>(), {
  loading: false,
})

const emit = defineEmits<{
  close: []
}>()

const { t, locale } = useI18n()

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
</script>

<template>
  <section class="detail-card" aria-label="Device Details">
    <header class="detail-header">
      <h2 class="detail-title">{{ t('devices.detail.title') }}</h2>
      <button type="button" class="close-btn" @click="emit('close')">
        {{ t('devices.actions.close') }}
      </button>
    </header>

    <div v-if="loading" class="detail-loading">
      {{ t('devices.detail.loading') }}
    </div>

    <dl v-else-if="device" class="detail-list">
      <div class="detail-row">
        <dt class="detail-label">{{ t('devices.detail.name') }}</dt>
        <dd class="detail-value">{{ device.name }}</dd>
      </div>
      <div class="detail-row">
        <dt class="detail-label">{{ t('devices.detail.registeredAt') }}</dt>
        <dd class="detail-value mono tabular">{{ formatTimestamp(device.registeredAt) }}</dd>
      </div>
      <div class="detail-row">
        <dt class="detail-label">{{ t('devices.detail.id') }}</dt>
        <dd class="detail-value mono detail-key">{{ device.id }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.detail-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
  text-align: left;
}

.detail-header {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid #e5e7eb;
}

.detail-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: #111827;
}

.close-btn {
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

.close-btn:hover {
  color: #111827;
  border-color: #d1d5db;
}

.detail-loading {
  padding: 24px 20px;
  font-size: 13px;
  color: #6b7280;
}

.detail-list {
  margin: 0;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.detail-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-label {
  margin: 0;
  font-size: 12px;
  color: #6b7280;
}

.detail-value {
  margin: 0;
  font-size: 13px;
  color: #111827;
}

.detail-key {
  font-size: 12px;
  word-break: break-all;
  color: #374151;
}
</style>
