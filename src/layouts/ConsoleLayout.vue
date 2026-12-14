<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import logoUrl from '../assets/logo.svg'
import { useAuth } from '../composables/useAuth'
import { setLocale, type SupportedLocale } from '../i18n'

type NavKey = 'overview' | 'workflows' | 'executions' | 'devices' | 'settings'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const { currentUsername, signOut } = useAuth()

const activeNav = computed<NavKey>(() => {
  const nav = route.meta.nav
  if (nav === 'workflows' || nav === 'executions' || nav === 'devices' || nav === 'settings') {
    return nav
  }
  return 'overview'
})

const nextLocale = computed<SupportedLocale>(() => (locale.value === 'zh-CN' ? 'en-US' : 'zh-CN'))

const navItems = computed(() => [
  { key: 'overview' as const, to: { name: 'home' }, label: t('nav.overview') },
  { key: 'workflows' as const, to: { name: 'workflows' }, label: t('nav.workflows') },
  { key: 'executions' as const, to: { name: 'executions' }, label: t('nav.executions') },
  { key: 'devices' as const, to: { name: 'devices' }, label: t('nav.devices') },
  { key: 'settings' as const, to: { name: 'settings' }, label: t('nav.settings') },
])

/**
 * 在中文与英文界面之间切换当前语言。
 *
 * @return 无返回值
 */
function handleToggleLocale(): void {
  setLocale(nextLocale.value)
}

/**
 * 退出当前登录会话并返回登录页。
 *
 * @return 无返回值
 */
async function handleLogout(): Promise<void> {
  await signOut()
  await router.replace({ name: 'login' })
}
</script>

<template>
  <div class="console-shell">
    <header class="topbar">
      <div class="topbar-inner">
        <div class="topbar-left">
          <div class="brand">
            <img :src="logoUrl" alt="" class="brand-logo" />
            <span class="brand-name">{{ t('app.name') }}</span>
          </div>

          <nav class="nav" aria-label="Primary">
            <RouterLink
              v-for="item in navItems"
              :key="item.key"
              :to="item.to"
              class="nav-link"
              :class="{ 'is-active': item.key === activeNav }"
            >
              {{ item.label }}
            </RouterLink>
          </nav>
        </div>

        <div class="topbar-right">
          <span v-if="currentUsername" class="user-label mono">
            {{ currentUsername }}
          </span>
          <button type="button" class="topbar-btn" @click="handleToggleLocale">
            {{ locale === 'zh-CN' ? 'EN' : '中文' }}
          </button>
          <button type="button" class="topbar-btn" @click="handleLogout">
            {{ t('nav.logout') }}
          </button>
        </div>
      </div>
    </header>

    <main class="console-main">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.console-shell {
  min-height: 100vh;
  background-color: #fafafa;
}

.topbar {
  background-color: #ffffff;
  border-bottom: 1px solid #e5e7eb;
}

.topbar-inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 32px;
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 32px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.brand-logo {
  width: 20px;
  height: 20px;
  display: block;
  flex-shrink: 0;
}

.brand-name {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: #111827;
}

.nav {
  display: flex;
  align-items: center;
  gap: 20px;
}

.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: 52px;
  font-size: 13px;
  font-weight: 500;
  color: #6b7280;
  text-decoration: none;
  transition: color 120ms ease-out;
}

.nav-link:hover {
  color: #111827;
}

.nav-link.is-active {
  color: #111827;
}

.nav-link.is-active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background-color: #2563eb;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.user-label {
  margin-right: 4px;
  font-size: 12px;
  color: #4b5563;
}

.topbar-btn {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #4b5563;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
  transition:
    border-color 120ms ease-out,
    color 120ms ease-out;
}

.topbar-btn:hover {
  color: #111827;
  border-color: #d1d5db;
}

.console-main {
  max-width: 1200px;
  margin: 0 auto;
  padding: 40px 32px 80px;
}

@media (max-width: 768px) {
  .topbar-inner,
  .console-main {
    padding-left: 20px;
    padding-right: 20px;
  }

  .nav {
    display: none;
  }
}
</style>
