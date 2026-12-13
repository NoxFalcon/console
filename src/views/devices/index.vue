<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import {
  createEnrollmentToken,
  deleteDevice,
  getDevice,
  listDevices,
  type DeviceDetail,
  type DeviceSummary,
  type EnrollmentToken,
} from '../../api/device'
import { ApiError } from '../../api/types'
import { useAuth } from '../../composables/useAuth'
import ConsoleLayout from '../../layouts/ConsoleLayout.vue'
import DeviceDetailCard from './components/DeviceDetailCard.vue'
import DeviceListCard from './components/DeviceListCard.vue'
import EnrollmentTokenCard from './components/EnrollmentTokenCard.vue'

const { t } = useI18n()
const router = useRouter()
const { signOut } = useAuth()

const devices = ref<DeviceSummary[]>([])
const loadingList = ref(false)
const pageError = ref('')

const selectedId = ref('')
const selectedDevice = ref<DeviceDetail | null>(null)
const loadingDetail = ref(false)
const removingId = ref('')

const issuingToken = ref(false)
const enrollmentToken = ref<EnrollmentToken | null>(null)

/**
 * 退出当前登录会话并返回登录页。
 *
 * @return 无返回值
 */
async function handleLogout(): Promise<void> {
  await signOut()
  await router.replace({ name: 'login' })
}

/**
 * 拉取已注册设备列表。
 *
 * @return 无返回值
 */
async function loadDevices(): Promise<void> {
  loadingList.value = true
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
    loadingList.value = false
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
 * 查询并展示指定设备的详细信息。
 *
 * @param id 设备唯一标识
 * @return 无返回值
 */
async function handleSelectDevice(id: string): Promise<void> {
  selectedId.value = id
  loadingDetail.value = true
  pageError.value = ''

  try {
    selectedDevice.value = await getDevice(id)
  } catch (error) {
    selectedDevice.value = null
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to load device details'
    }
  } finally {
    loadingDetail.value = false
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
    if (selectedId.value === id) {
      handleCloseDetail()
    }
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
 * 关闭设备详情面板并重置选中状态。
 *
 * @return 无返回值
 */
function handleCloseDetail(): void {
  selectedId.value = ''
  selectedDevice.value = null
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
})
</script>

<template>
  <ConsoleLayout active-nav="devices" @logout="handleLogout">
    <header class="devices-header">
      <div class="header-left">
        <h1 class="devices-title">{{ t('devices.title') }}</h1>
        <span class="devices-count tabular">
          {{ t('devices.count', { count: devices.length }) }}
        </span>
      </div>

      <div class="header-actions">
        <button type="button" class="refresh-btn" :disabled="loadingList" @click="loadDevices">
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

    <div class="devices-content" :class="{ 'has-detail': Boolean(selectedId) }">
      <DeviceListCard
        :devices="devices"
        :loading="loadingList"
        :selected-id="selectedId"
        :removing-id="removingId"
        @select="handleSelectDevice"
        @remove="handleRemoveDevice"
      />

      <DeviceDetailCard
        v-if="selectedId"
        :device="selectedDevice"
        :loading="loadingDetail"
        @close="handleCloseDetail"
      />
    </div>
  </ConsoleLayout>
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

.devices-content {
  display: grid;
  grid-template-columns: 1fr;
  gap: 20px;
  align-items: start;
}

.devices-content.has-detail {
  grid-template-columns: minmax(0, 1.5fr) minmax(280px, 1fr);
}

@media (max-width: 900px) {
  .devices-content.has-detail {
    grid-template-columns: 1fr;
  }
}
</style>
