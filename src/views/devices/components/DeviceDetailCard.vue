<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DeviceDetail } from '../../../api/device'

interface Props {
  device: DeviceDetail | null
  loading?: boolean
  renaming?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  renaming: false,
})

const emit = defineEmits<{
  rename: [name: string]
}>()

const { t, locale } = useI18n()
const nowSec = ref(Math.floor(Date.now() / 1000))
const copiedKey = ref(false)
const editingName = ref(false)
const draftName = ref('')
const nameError = ref('')
let tickTimer: number | undefined
let copyTimer: number | undefined

watch(
  () => props.device?.name,
  () => {
    editingName.value = false
    nameError.value = ''
  },
)

/**
 * 进入设备名称内联编辑态。
 *
 * @return 无返回值
 */
function startEditName(): void {
  if (!props.device) {
    return
  }
  draftName.value = props.device.name
  nameError.value = ''
  editingName.value = true
}

/**
 * 取消设备名称编辑并恢复原始显示。
 *
 * @return 无返回值
 */
function cancelEditName(): void {
  editingName.value = false
  nameError.value = ''
}

/**
 * 校验并提交设备重命名请求。
 *
 * @return 无返回值
 */
function submitRename(): void {
  const trimmed = draftName.value.trim()
  if (!trimmed) {
    nameError.value = t('devices.detail.nameRequired')
    return
  }
  if (props.device && trimmed === props.device.name) {
    editingName.value = false
    nameError.value = ''
    return
  }
  nameError.value = ''
  emit('rename', trimmed)
}

onMounted(() => {
  tickTimer = window.setInterval(() => {
    nowSec.value = Math.floor(Date.now() / 1000)
  }, 30000)
})

onBeforeUnmount(() => {
  if (tickTimer !== undefined) {
    window.clearInterval(tickTimer)
  }
  if (copyTimer !== undefined) {
    window.clearTimeout(copyTimer)
  }
})

/**
 * 复制设备公钥标识到剪贴板并展示短暂成功反馈。
 *
 * @param value 设备公钥字符串
 * @return 无返回值
 */
async function handleCopyKey(value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value)
    copiedKey.value = true
    if (copyTimer !== undefined) {
      window.clearTimeout(copyTimer)
    }
    copyTimer = window.setTimeout(() => {
      copiedKey.value = false
    }, 2000)
  } catch {
    copiedKey.value = false
  }
}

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
 * 将 Unix 秒级时间戳格式化为模糊时间区间（如“1 分钟内”、“1 星期内”）。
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
</script>

<template>
  <section class="detail-card" aria-label="Device Details">
    <div v-if="loading" class="detail-loading">
      {{ t('devices.detail.loading') }}
    </div>

    <dl v-else-if="device" class="detail-grid">
      <div class="detail-item">
        <dt class="detail-label">{{ t('devices.detail.name') }}</dt>
        <dd class="detail-value">
          <div v-if="editingName" class="name-edit-wrap">
            <div class="name-edit-row">
              <input
                v-model="draftName"
                type="text"
                class="name-input"
                maxlength="128"
                :disabled="renaming"
                @keyup.enter="submitRename"
                @keyup.escape="cancelEditName"
              />
              <button
                type="button"
                class="inline-btn is-primary"
                :disabled="renaming"
                @click="submitRename"
              >
                {{ renaming ? t('devices.detail.saving') : t('devices.detail.save') }}
              </button>
              <button type="button" class="inline-btn" :disabled="renaming" @click="cancelEditName">
                {{ t('devices.actions.cancel') }}
              </button>
            </div>
            <p v-if="nameError" class="name-error" role="alert">{{ nameError }}</p>
          </div>
          <div v-else class="name-display-row">
            <span>{{ device.name }}</span>
            <button type="button" class="inline-btn" @click="startEditName">
              {{ t('devices.detail.rename') }}
            </button>
          </div>
        </dd>
      </div>
      <div class="detail-item">
        <dt class="detail-label">{{ t('devices.detail.status') }}</dt>
        <dd class="detail-value status-cell">
          <span class="status-dot" :class="device.online ? 'is-online' : 'is-offline'" />
          <span>{{
            device.online ? t('devices.status.online') : t('devices.status.offline')
          }}</span>
        </dd>
      </div>
      <div class="detail-item">
        <dt class="detail-label">{{ t('devices.detail.platform') }}</dt>
        <dd class="detail-value mono">{{ formatPlatform(device.os, device.arch) }}</dd>
      </div>
      <div class="detail-item">
        <dt class="detail-label">{{ t('devices.detail.agentVersion') }}</dt>
        <dd class="detail-value mono">{{ device.agentVersion || '—' }}</dd>
      </div>
      <div class="detail-item">
        <dt class="detail-label">{{ t('devices.detail.lastSeenAt') }}</dt>
        <dd
          class="detail-value tabular"
          :title="device.lastSeenAt !== null ? formatTimestamp(device.lastSeenAt) : undefined"
        >
          {{ device.lastSeenAt !== null ? formatFuzzyHeartbeat(device.lastSeenAt) : '—' }}
        </dd>
      </div>
      <div class="detail-item">
        <dt class="detail-label">{{ t('devices.detail.registeredAt') }}</dt>
        <dd class="detail-value mono tabular">{{ formatTimestamp(device.registeredAt) }}</dd>
      </div>
      <div class="detail-item is-full">
        <dt class="detail-label">{{ t('devices.detail.id') }}</dt>
        <dd class="detail-value detail-key-row">
          <span class="mono detail-key">{{ device.id }}</span>
          <button type="button" class="copy-btn" @click="handleCopyKey(device.id)">
            {{ copiedKey ? t('devices.detail.copied') : t('devices.detail.copy') }}
          </button>
        </dd>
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

.detail-loading {
  padding: 28px 24px;
  font-size: 13px;
  color: #6b7280;
}

.detail-grid {
  margin: 0;
  padding: 24px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px 24px;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-item.is-full {
  grid-column: 1 / -1;
  padding-top: 18px;
  border-top: 1px solid #e5e7eb;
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

.status-cell {
  display: inline-flex;
  align-items: center;
  gap: 7px;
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

.detail-key-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.detail-key {
  font-size: 12px;
  word-break: break-all;
  color: #374151;
}

.copy-btn {
  height: 28px;
  padding: 0 10px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background-color: #ffffff;
  color: #374151;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.copy-btn:hover {
  background-color: #f9fafb;
  border-color: #9ca3af;
}

.name-display-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.name-edit-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.name-edit-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.name-input {
  min-width: 0;
  flex: 1;
  height: 28px;
  padding: 0 8px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 13px;
  color: #111827;
  outline: none;
}

.name-input:focus {
  border-color: #2563eb;
}

.inline-btn {
  height: 26px;
  padding: 0 8px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background-color: #ffffff;
  color: #374151;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  flex-shrink: 0;
}

.inline-btn:hover:not(:disabled) {
  background-color: #f9fafb;
  border-color: #9ca3af;
}

.inline-btn.is-primary {
  background-color: #2563eb;
  border-color: #2563eb;
  color: #ffffff;
}

.inline-btn.is-primary:hover:not(:disabled) {
  background-color: #1d4ed8;
}

.inline-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.name-error {
  margin: 0;
  font-size: 12px;
  color: #dc2626;
}

@media (max-width: 720px) {
  .detail-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
