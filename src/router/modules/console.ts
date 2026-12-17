import type { RouteRecordRaw } from 'vue-router'
import ConsoleLayout from '../../layouts/ConsoleLayout.vue'
import DeviceDetailPage from '../../views/devices/detail.vue'
import DevicesPage from '../../views/devices/index.vue'
import HomePage from '../../views/home/index.vue'
import PipelineDetailPage from '../../views/pipelines/detail.vue'
import PipelinesPage from '../../views/pipelines/index.vue'
import SettingsPage from '../../views/settings/index.vue'

export const consoleRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    component: ConsoleLayout,
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'home',
        component: HomePage,
        meta: { nav: 'overview' },
      },
      {
        path: 'pipelines',
        name: 'pipelines',
        component: PipelinesPage,
        meta: { nav: 'pipelines' },
      },
      {
        path: 'pipelines/new',
        name: 'pipeline-create',
        component: PipelineDetailPage,
        meta: { nav: 'pipelines' },
      },
      {
        path: 'pipelines/:id',
        name: 'pipeline-detail',
        component: PipelineDetailPage,
        meta: { nav: 'pipelines' },
      },
      {
        path: 'devices',
        name: 'devices',
        component: DevicesPage,
        meta: { nav: 'devices' },
      },
      {
        path: 'devices/:id',
        name: 'device-detail',
        component: DeviceDetailPage,
        meta: { nav: 'devices' },
      },
      {
        path: 'settings',
        name: 'settings',
        component: SettingsPage,
        meta: { nav: 'settings' },
      },
    ],
  },
]
