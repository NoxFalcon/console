import type { RouteRecordRaw } from 'vue-router'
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
    path: '/settings',
    name: 'settings',
    component: SettingsPage,
    meta: { requiresAuth: true },
  },
]
