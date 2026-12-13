<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import logoUrl from '../../assets/logo.svg'
import { useAuth } from '../../composables/useAuth'
import { setLocale, type SupportedLocale } from '../../i18n'
import AuthLayout from '../../layouts/AuthLayout.vue'
import { getApiBaseUrl } from '../../utils/endpoint'
import LoginForm, { type LoginFormPayload } from './components/LoginForm.vue'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const { loading, errorMessage, signIn } = useAuth()

const savedApiBaseUrl = getApiBaseUrl() || undefined

const nextLocale = computed<SupportedLocale>(() => (locale.value === 'zh-CN' ? 'en-US' : 'zh-CN'))

/**
 * 在中文与英文界面之间切换当前语言。
 *
 * @return 无返回值
 */
function handleToggleLocale(): void {
  setLocale(nextLocale.value)
}

/**
 * 解析登录成功后的安全站内跳转路径，防止外部重定向。
 *
 * @return 站内目标路径，默认返回 '/'
 */
function resolveRedirectTarget(): string {
  const redirect = route.query.redirect
  if (typeof redirect === 'string' && redirect.startsWith('/')) {
    return redirect
  }
  return '/'
}

/**
 * 执行登录请求并在成功后跳转至目标路由。
 *
 * @param payload 用户提交的端点与凭据信息
 * @return 无返回值
 */
async function handleLoginSubmit(payload: LoginFormPayload): Promise<void> {
  const success = await signIn(payload)
  if (success) {
    await router.replace(resolveRedirectTarget())
  }
}
</script>

<template>
  <AuthLayout>
    <template #toolbar>
      <button type="button" class="locale-btn" @click="handleToggleLocale">
        {{ locale === 'zh-CN' ? 'EN' : '中文' }}
      </button>
    </template>

    <header class="login-header">
      <div class="brand">
        <img :src="logoUrl" alt="" class="brand-logo" />
        <span class="brand-name">{{ t('app.name') }}</span>
      </div>
      <h1 class="login-title">{{ t('auth.login.title') }}</h1>
    </header>

    <LoginForm
      :initial-api-base-url="savedApiBaseUrl"
      :loading="loading"
      :error-message="errorMessage"
      @submit="handleLoginSubmit"
    />
  </AuthLayout>
</template>

<style scoped>
.locale-btn {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
  transition:
    border-color 120ms ease-out,
    color 120ms ease-out;
}

.locale-btn:hover {
  color: #111827;
  border-color: #d1d5db;
}

.login-header {
  margin-bottom: 24px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}

.brand-logo {
  width: 20px;
  height: 20px;
  display: block;
  flex-shrink: 0;
}

.brand-name {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: #111827;
}

.login-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.3;
  color: #111827;
}
</style>
