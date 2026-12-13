<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuth } from '../../composables/useAuth'
import ConsoleLayout from '../../layouts/ConsoleLayout.vue'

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
  <ConsoleLayout active-nav="overview" @logout="handleLogout" />
</template>
