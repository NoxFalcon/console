<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { updateCredentials, type UpdateCredentialsRequest } from '../../api/auth'
import { ApiError } from '../../api/types'
import { resetAuthState, useAuth } from '../../composables/useAuth'
import ConsoleLayout from '../../layouts/ConsoleLayout.vue'
import { clearSession } from '../../utils/authStorage'
import CredentialsForm from './components/CredentialsForm.vue'

const { t } = useI18n()
const router = useRouter()
const { signOut } = useAuth()

const submitting = ref(false)
const errorMessage = ref('')

/**
 * 退出当前登录会话并返回登录页。
 *
 * @return 无返回值
 */
async function handleLogout(): Promise<void> {
  await signOut()
  await router.replace({ name: 'login' })
}

/**
 * 提交凭据更新请求，成功后清除失效会话并跳转至登录页。
 *
 * @param payload 凭据更新请求体
 * @return 无返回值
 */
async function handleCredentialsSubmit(payload: UpdateCredentialsRequest): Promise<void> {
  submitting.value = true
  errorMessage.value = ''

  try {
    await updateCredentials(payload)
    clearSession()
    resetAuthState()
    await router.replace({ name: 'login' })
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      errorMessage.value = error.message
    } else {
      errorMessage.value = 'Failed to update credentials'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <ConsoleLayout active-nav="settings" @logout="handleLogout">
    <div class="settings-container">
      <header class="settings-header">
        <h1 class="settings-title">{{ t('settings.title') }}</h1>
      </header>

      <section class="settings-card" aria-labelledby="credentials-heading">
        <div class="card-head">
          <h2 id="credentials-heading" class="card-title">
            {{ t('settings.credentials.title') }}
          </h2>
          <p class="card-desc">{{ t('settings.credentials.description') }}</p>
        </div>

        <div class="card-body">
          <CredentialsForm
            :loading="submitting"
            :error-message="errorMessage"
            @submit="handleCredentialsSubmit"
          />
        </div>
      </section>
    </div>
  </ConsoleLayout>
</template>

<style scoped>
.settings-container {
  max-width: 680px;
  margin: 0 auto;
  text-align: left;
}

.settings-header {
  padding-bottom: 16px;
  margin-bottom: 24px;
  border-bottom: 1px solid #e5e7eb;
}

.settings-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.25;
  color: #111827;
}

.settings-card {
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
}

.card-head {
  padding: 20px 24px;
  border-bottom: 1px solid #e5e7eb;
}

.card-title {
  margin: 0 0 4px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: #111827;
}

.card-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #6b7280;
}

.card-body {
  padding: 24px;
}
</style>
