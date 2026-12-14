<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  deleteDevice,
  getDevice,
  listDeviceTasks,
  renameDevice,
  type DeviceDetail,
  type DeviceTaskSummary,
} from '../../api/device'
import { ApiError } from '../../api/types'
import DeviceDetailCard from './components/DeviceDetailCard.vue'
import DeviceTasksCard from './components/DeviceTasksCard.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const device = ref<DeviceDetail | null>(null)
const tasks = ref<DeviceTaskSummary[]>([])
const loading = ref(false)
const renaming = ref(false)
const removing = ref(false)
const confirmRemove = ref(false)
const errorMessage = ref('')

const deviceId = computed(() => String(route.params.id ?? ''))

const AUTO_REFRESH_INTERVAL_MS = 5000
let refreshTimer: number | undefined

/**
 * 按路由参数加载设备详情信息。
 *
 * @param silent 是否为后台静默刷新（不触发按钮与卡片加载态）
 * @return 无返回值
 */
async function loadDeviceDetail(silent = false): Promise<void> {
  if (!deviceId.value) {
    return
  }

  if (!silent) {
    loading.value = true
  }
  errorMessage.value = ''

  try {
    const [detailData, taskList] = await Promise.all([
      getDevice(deviceId.value),
      listDeviceTasks(deviceId.value).catch(() => [] as DeviceTaskSummary[]),
    ])
    device.value = detailData
    tasks.value = taskList
  } catch (error) {
    if (!silent) {
      device.value = null
    }
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to load device details'
    }
  } finally {
    if (!silent) {
      loading.value = false
    }
  }
}

/**
 * 提交设备重命名请求并更新本地详情状态。
 *
 * @param name 新的设备显示名称
 * @return 无返回值
 */
async function handleRename(name: string): Promise<void> {
  if (!deviceId.value) {
    return
  }

  renaming.value = true
  errorMessage.value = ''

  try {
    device.value = await renameDevice(deviceId.value, name)
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to rename device'
    }
  } finally {
    renaming.value = false
  }
}

/**
 * 移除当前设备并返回设备列表页。
 *
 * @return 无返回值
 */
async function handleConfirmRemove(): Promise<void> {
  if (!deviceId.value) {
    return
  }

  removing.value = true
  errorMessage.value = ''

  try {
    await deleteDevice(deviceId.value)
    await router.replace({ name: 'devices' })
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to remove device'
    }
    removing.value = false
    confirmRemove.value = false
  }
}

onMounted(() => {
  void loadDeviceDetail()
  refreshTimer = window.setInterval(() => {
    if (!document.hidden && !loading.value && !removing.value && !renaming.value) {
      void loadDeviceDetail(true)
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
  <div class="detail-page">
    <div class="breadcrumb">
      <RouterLink :to="{ name: 'devices' }" class="back-link">
        ← {{ t('devices.detail.back') }}
      </RouterLink>
    </div>

    <header class="detail-header">
      <h1 class="detail-title">{{ t('devices.detail.title') }}</h1>

      <div class="header-actions">
        <button
          type="button"
          class="action-btn"
          :disabled="loading || removing"
          @click="loadDeviceDetail()"
        >
          {{ t('devices.refresh') }}
        </button>

        <template v-if="confirmRemove">
          <button
            type="button"
            class="action-btn is-danger"
            :disabled="removing || !device"
            @click="handleConfirmRemove"
          >
            {{ t('devices.actions.confirmRemove') }}
          </button>
          <button
            type="button"
            class="action-btn"
            :disabled="removing"
            @click="confirmRemove = false"
          >
            {{ t('devices.actions.cancel') }}
          </button>
        </template>
        <button
          v-else
          type="button"
          class="action-btn is-danger"
          :disabled="loading || removing || !device"
          @click="confirmRemove = true"
        >
          {{ t('devices.actions.remove') }}
        </button>
      </div>
    </header>

    <p v-if="errorMessage" class="page-error" role="alert">
      {{ errorMessage }}
    </p>

    <DeviceDetailCard
      :device="device"
      :loading="loading"
      :renaming="renaming"
      @rename="handleRename"
    />

    <div v-if="device" class="tasks-section">
      <DeviceTasksCard :tasks="tasks" :loading="loading" />
    </div>
  </div>
</template>

<style scoped>
.detail-page {
  max-width: 840px;
  margin: 0 auto;
  text-align: left;
}

.tasks-section {
  margin-top: 16px;
}

.breadcrumb {
  margin-bottom: 12px;
}

.back-link {
  font-size: 13px;
  font-weight: 500;
  color: #6b7280;
  text-decoration: none;
  transition: color 120ms ease-out;
}

.back-link:hover {
  color: #111827;
}

.detail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 16px;
  margin-bottom: 24px;
  border-bottom: 1px solid #e5e7eb;
}

.detail-title {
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

.action-btn {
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

.action-btn:hover:not(:disabled) {
  color: #111827;
  border-color: #d1d5db;
}

.action-btn.is-danger {
  color: #dc2626;
}

.action-btn.is-danger:hover:not(:disabled) {
  border-color: #fca5a5;
}

.action-btn:disabled {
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
}
</style>
