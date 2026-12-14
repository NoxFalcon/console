import type { RouteRecordRaw } from 'vue-router'
import ConsoleLayout from '../../layouts/ConsoleLayout.vue'
import DeviceDetailPage from '../../views/devices/detail.vue'
import DevicesPage from '../../views/devices/index.vue'
import ExecutionsPage from '../../views/executions/index.vue'
import HomePage from '../../views/home/index.vue'
import SettingsPage from '../../views/settings/index.vue'
import WorkflowEditorPage from '../../views/workflows/editor.vue'
import WorkflowsPage from '../../views/workflows/index.vue'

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
        path: 'workflows',
        name: 'workflows',
        component: WorkflowsPage,
        meta: { nav: 'workflows' },
      },
      {
        path: 'executions',
        name: 'executions',
        component: ExecutionsPage,
        meta: { nav: 'executions' },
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
  {
    path: '/workflows/:id',
    name: 'workflow-editor',
    component: WorkflowEditorPage,
    meta: { requiresAuth: true },
  },
]
