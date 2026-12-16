<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { listDevices, type DeviceSummary } from '../../api/device'
import { ApiError } from '../../api/types'

const { t } = useI18n()

const loading = ref(false)
const pageError = ref('')
const devices = ref<DeviceSummary[]>([])

const onlineDevicesCount = computed(() => devices.value.filter((d) => d.online).length)

/**
 * 加载概览页所需的真实设备列表数据。
 *
 * @return 异步加载完成 Promise
 */
async function loadOverview(): Promise<void> {
  loading.value = true
  pageError.value = ''

  try {
    const deviceList = await listDevices()
    devices.value = deviceList ?? []
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to load overview'
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadOverview()
})
</script>

<template>
  <div>
    <header class="overview-header">
      <h1 class="overview-title">{{ t('overview.title') }}</h1>

      <button type="button" class="refresh-btn" :disabled="loading" @click="loadOverview">
        {{ t('overview.refresh') }}
      </button>
    </header>

    <p v-if="pageError" class="page-error" role="alert">
      {{ pageError }}
    </p>

    <section class="kpi-grid" aria-label="Overview Metrics">
      <RouterLink :to="{ name: 'devices' }" class="kpi-card">
        <div class="kpi-label">{{ t('overview.cards.devicesOnline') }}</div>
        <div class="kpi-value mono tabular">
          {{ onlineDevicesCount }}<span class="kpi-total"> / {{ devices.length }}</span>
        </div>
      </RouterLink>
    </section>

    <section class="panel-card" aria-label="Devices Overview">
      <header class="panel-head">
        <h2 class="panel-title">{{ t('overview.sections.devices') }}</h2>
        <RouterLink :to="{ name: 'devices' }" class="panel-link">
          {{ t('overview.viewAll') }} →
        </RouterLink>
      </header>

      <div v-if="loading && devices.length === 0" class="state-box">
        {{ t('overview.loading') }}
      </div>
      <div v-else-if="devices.length === 0" class="state-box">
        {{ t('overview.sections.noDevices') }}
      </div>
      <ul v-else class="compact-list">
        <li v-for="device in devices.slice(0, 8)" :key="device.id" class="compact-item">
          <RouterLink :to="{ name: 'device-detail', params: { id: device.id } }" class="row-link">
            {{ device.name }}
          </RouterLink>
          <span class="status-cell">
            <span class="status-dot" :class="device.online ? 'is-ok' : 'is-off'" />
            <span>
              {{ device.online ? t('overview.sections.online') : t('overview.sections.offline') }}
            </span>
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.overview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

.overview-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: #111827;
}

.refresh-btn {
  height: 34px;
  padding: 0 14px;
  font-size: 13px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
}

.page-error {
  margin: 0 0 16px;
  padding: 10px 14px;
  font-size: 13px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
  margin-bottom: 20px;
}

.kpi-card {
  display: block;
  padding: 16px 18px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  text-decoration: none;
  transition: border-color 120ms ease-out;
}

.kpi-card:hover {
  border-color: #d1d5db;
}

.kpi-label {
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  margin-bottom: 8px;
}

.kpi-value {
  font-size: 26px;
  font-weight: 600;
  line-height: 1.2;
  color: #111827;
  margin-bottom: 6px;
}

.kpi-total {
  font-size: 14px;
  font-weight: 400;
  color: #9ca3af;
}

.panel-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
}

.panel-head {
  padding: 13px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background-color: #fafafa;
  border-bottom: 1px solid #e5e7eb;
}

.panel-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #111827;
}

.panel-link {
  font-size: 12px;
  font-weight: 500;
  color: #2563eb;
  text-decoration: none;
}

.panel-link:hover {
  text-decoration: underline;
}

.state-box {
  padding: 28px 18px;
  text-align: center;
  font-size: 13px;
  color: #6b7280;
}

.row-link {
  color: #111827;
  font-weight: 500;
  text-decoration: none;
}

.row-link:hover {
  color: #2563eb;
}

.status-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background-color: #9ca3af;
}

.status-dot.is-ok {
  background-color: #16a34a;
}

.compact-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.compact-item {
  padding: 11px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  border-bottom: 1px solid #e5e7eb;
}

.compact-item:last-child {
  border-bottom: none;
}
</style>
