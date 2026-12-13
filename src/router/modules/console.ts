import type { RouteRecordRaw } from 'vue-router'
import DevicesPage from '../../views/devices/index.vue'
import HomePage from '../../views/home/index.vue'
import SettingsPage from '../../views/settings/index.vue'

export const consoleRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: HomePage,
    meta: { requiresAuth: true },
  },
  {
    path: '/devices',
    name: 'devices',
    component: DevicesPage,
    meta: { requiresAuth: true },
  },
  {
    path: '/settings',
    name: 'settings',
    component: SettingsPage,
    meta: { requiresAuth: true },
  },
]
