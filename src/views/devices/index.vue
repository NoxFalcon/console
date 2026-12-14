<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  createEnrollmentToken,
  deleteDevice,
  listDevices,
  type DeviceSummary,
  type EnrollmentToken,
} from '../../api/device'
import { ApiError } from '../../api/types'
import DeviceListCard from './components/DeviceListCard.vue'
import EnrollmentTokenCard from './components/EnrollmentTokenCard.vue'

const { t } = useI18n()

const devices = ref<DeviceSummary[]>([])
const loadingList = ref(false)
const pageError = ref('')
const removingId = ref('')

const issuingToken = ref(false)
const enrollmentToken = ref<EnrollmentToken | null>(null)

const AUTO_REFRESH_INTERVAL_MS = 5000
let refreshTimer: number | undefined

/**
 * 拉取已注册设备列表。
 *
 * @param silent 是否为后台静默刷新（不触发按钮加载态）
 * @return 无返回值
 */
async function loadDevices(silent = false): Promise<void> {
  if (!silent) {
    loadingList.value = true
  }
  pageError.value = ''

  try {
    devices.value = (await listDevices()) ?? []
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to load devices'
    }
  } finally {
    if (!silent) {
      loadingList.value = false
    }
  }
}

/**
 * 签发短期有效的一次性设备注册码。
 *
 * @return 无返回值
 */
async function handleIssueToken(): Promise<void> {
  issuingToken.value = true
  pageError.value = ''

  try {
    enrollmentToken.value = await createEnrollmentToken()
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to issue enrollment token'
    }
  } finally {
    issuingToken.value = false
  }
}

/**
 * 移除指定设备并在成功后刷新列表。
 *
 * @param id 设备唯一标识
 * @return 无返回值
 */
async function handleRemoveDevice(id: string): Promise<void> {
  removingId.value = id
  pageError.value = ''

  try {
    await deleteDevice(id)
    await loadDevices()
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to remove device'
    }
  } finally {
    removingId.value = ''
  }
}

/**
 * 关闭一次性注册码展示卡片。
 *
 * @return 无返回值
 */
function handleCloseToken(): void {
  enrollmentToken.value = null
}

onMounted(() => {
  void loadDevices()
  refreshTimer = window.setInterval(() => {
    if (!document.hidden && !loadingList.value && !removingId.value) {
      void loadDevices(true)
    }
  }, AUTO_REFRESH_INTERVAL_MS)
})

onBeforeUnmount(() => {
  if (refreshTimer !== undefined) {
    window.clearInterval(refreshTimer)
  }
})
</script>

<template>
  <div>
    <header class="devices-header">
      <div class="header-left">
        <h1 class="devices-title">{{ t('devices.title') }}</h1>
        <span class="devices-count tabular">
          {{ t('devices.count', { count: devices.length }) }}
        </span>
      </div>

      <div class="header-actions">
        <button type="button" class="refresh-btn" :disabled="loadingList" @click="loadDevices()">
          {{ t('devices.refresh') }}
        </button>
        <button type="button" class="issue-btn" :disabled="issuingToken" @click="handleIssueToken">
          {{ issuingToken ? t('devices.token.issuing') : t('devices.token.issue') }}
        </button>
      </div>
    </header>

    <p v-if="pageError" class="page-error" role="alert">
      {{ pageError }}
    </p>

    <EnrollmentTokenCard
      v-if="enrollmentToken"
      :enrollment="enrollmentToken"
      @close="handleCloseToken"
    />

    <DeviceListCard
      :devices="devices"
      :loading="loadingList"
      :removing-id="removingId"
      @remove="handleRemoveDevice"
    />
  </div>
</template>

<style scoped>
.devices-header {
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

.devices-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.25;
  color: #111827;
}

.devices-count {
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

.issue-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: #ffffff;
  background-color: #2563eb;
  border: 1px solid #2563eb;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}

.issue-btn:hover:not(:disabled) {
  background-color: #1d4ed8;
}

.refresh-btn:disabled,
.issue-btn:disabled {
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
</style>
