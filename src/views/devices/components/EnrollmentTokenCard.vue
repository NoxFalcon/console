<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { EnrollmentToken } from '../../../api/device'
import TextField from '../../../components/ui/TextField.vue'
import { getApiBaseUrl } from '../../../utils/endpoint'

interface Props {
  enrollment: EnrollmentToken
}

const props = defineProps<Props>()

const emit = defineEmits<{
  close: []
}>()

const { t, locale } = useI18n()
const deviceName = ref('')
const copiedField = ref<'token' | 'command' | ''>('')
let copyTimer: number | undefined

/**
 * 格式化命令参数值；包含空白或引号时使用双引号包裹并转义。
 *
 * @param value 原始参数值
 * @return 可安全用于 CLI 拼接的参数文本
 */
function formatCliArg(value: string): string {
  if (/[\s"']/.test(value)) {
    return `"${value.replace(/"/g, '\\"')}"`
  }
  return value
}

const registerCommand = computed(() => {
  const baseUrl = getApiBaseUrl() || window.location.origin
  const trimmedName = deviceName.value.trim()
  const nameFlag = trimmedName ? ` --name ${formatCliArg(trimmedName)}` : ''
  return `talon register --token ${props.enrollment.token} --url ${baseUrl}${nameFlag}`
})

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
 * 复制指定文本到剪贴板并展示短暂状态反馈。
 *
 * @param field 当前复制的字段标识
 * @param value 待复制的文本内容
 * @return 无返回值
 */
async function handleCopy(field: 'token' | 'command', value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value)
    copiedField.value = field
    if (copyTimer !== undefined) {
      window.clearTimeout(copyTimer)
    }
    copyTimer = window.setTimeout(() => {
      copiedField.value = ''
    }, 2000)
  } catch {
    copiedField.value = ''
  }
}

onBeforeUnmount(() => {
  if (copyTimer !== undefined) {
    window.clearTimeout(copyTimer)
  }
})
</script>

<template>
  <section class="token-card" aria-label="Enrollment Token">
    <div class="token-head">
      <div>
        <h2 class="token-title">{{ t('devices.token.title') }}</h2>
        <p class="token-desc">{{ t('devices.token.description') }}</p>
      </div>

      <button type="button" class="close-btn" @click="emit('close')">
        {{ t('devices.actions.close') }}
      </button>
    </div>

    <div class="token-box">
      <code class="token-value mono">{{ enrollment.token }}</code>
      <button type="button" class="copy-btn" @click="handleCopy('token', enrollment.token)">
        {{ copiedField === 'token' ? t('devices.token.copied') : t('devices.token.copy') }}
      </button>
    </div>

    <div class="name-field">
      <TextField
        id="enrollment-device-name"
        v-model="deviceName"
        :label="t('devices.token.deviceNameLabel')"
        :placeholder="t('devices.token.deviceNamePlaceholder')"
        mono
      />
    </div>

    <div class="command-group">
      <div class="command-label">{{ t('devices.token.commandLabel') }}</div>
      <div class="token-box">
        <code class="token-value mono">{{ registerCommand }}</code>
        <button type="button" class="copy-btn" @click="handleCopy('command', registerCommand)">
          {{ copiedField === 'command' ? t('devices.token.copied') : t('devices.token.copy') }}
        </button>
      </div>
    </div>

    <div class="token-meta">
      <span>{{ t('devices.token.expiresAt') }}:</span>
      <span class="mono tabular">{{ formatTimestamp(enrollment.expiresAt) }}</span>
    </div>
  </section>
</template>

<style scoped>
.token-card {
  margin-bottom: 20px;
  padding: 20px 24px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  text-align: left;
}

.token-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.token-title {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: #111827;
}

.token-desc {
  margin: 0;
  font-size: 13px;
  color: #6b7280;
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
  flex-shrink: 0;
}

.close-btn:hover {
  color: #111827;
  border-color: #d1d5db;
}

.token-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  background-color: #fafafa;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  margin-bottom: 14px;
}

.name-field {
  max-width: 360px;
  margin-bottom: 14px;
}

.command-group {
  margin-bottom: 12px;
}

.command-group .token-box {
  margin-bottom: 0;
}

.command-label {
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 500;
  color: #4b5563;
}

.token-value {
  font-size: 13px;
  color: #111827;
  word-break: break-all;
}

.copy-btn {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #111827;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
  flex-shrink: 0;
}

.copy-btn:hover {
  border-color: #d1d5db;
}

.token-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #6b7280;
}
</style>
