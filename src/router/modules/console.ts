import type { RouteRecordRaw } from 'vue-router'
import HomePage from '../../views/home/index.vue'

export const consoleRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: HomePage,
    meta: { requiresAuth: true },
  },
]
