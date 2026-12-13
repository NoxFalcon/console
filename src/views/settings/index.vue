<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useAuth } from '../../composables/useAuth'
import ConsoleLayout from '../../layouts/ConsoleLayout.vue'

const { t } = useI18n()
const router = useRouter()
const { signOut } = useAuth()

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
  <ConsoleLayout active-nav="settings" @logout="handleLogout">
    <header class="settings-header">
      <h1 class="settings-title">{{ t('settings.title') }}</h1>
    </header>
  </ConsoleLayout>
</template>

<style scoped>
.settings-header {
  text-align: left;
  margin-bottom: 24px;
}

.settings-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.25;
  color: #111827;
}
</style>
