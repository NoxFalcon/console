import { createRouter, createWebHistory, type RouteLocationNormalized } from 'vue-router'
import { verifySession } from '../composables/useAuth'
import { hasValidSession } from '../utils/authStorage'
import { authRoutes } from './modules/auth'
import { consoleRoutes } from './modules/console'

/**
 * 校验目标路由访问权限，通过 /api/v1/auth/me 确认会话有效性并处理重定向。
 *
 * @param to 即将进入的目标路由对象
 * @return 允许通行返回 true，否则返回重定向路由描述
 */
async function resolveAuthNavigation(to: RouteLocationNormalized) {
  const authenticated = hasValidSession() ? await verifySession() : false

  if (to.meta.requiresAuth && !authenticated) {
    return {
      name: 'login',
      query: to.fullPath !== '/' ? { redirect: to.fullPath } : undefined,
    }
  }

  if (to.name === 'login' && authenticated) {
    return { name: 'home' }
  }

  return true
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    ...authRoutes,
    ...consoleRoutes,
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

router.beforeEach(resolveAuthNavigation)

export default router
