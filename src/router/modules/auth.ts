import type { RouteRecordRaw } from 'vue-router'
import LoginPage from '../../views/login/index.vue'

export const authRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: LoginPage,
    meta: { public: true },
  },
]
