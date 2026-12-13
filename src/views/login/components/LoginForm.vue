<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PrimaryButton from '../../../components/ui/PrimaryButton.vue'
import TextField from '../../../components/ui/TextField.vue'

export interface LoginFormPayload {
  apiBaseUrl: string
  username: string
  password: string
}

interface Props {
  initialApiBaseUrl?: string
  loading?: boolean
  errorMessage?: string
}

const props = withDefaults(defineProps<Props>(), {
  initialApiBaseUrl: 'http://localhost:8080',
  loading: false,
  errorMessage: '',
})

const emit = defineEmits<{
  submit: [payload: LoginFormPayload]
}>()

const { t } = useI18n()

const apiBaseUrl = ref(props.initialApiBaseUrl)
const username = ref('')
const password = ref('')
const validationErrorKey = ref<'usernameRequired' | 'passwordRequired' | ''>('')

/**
 * 校验表单必填项并向父页面派发登录提交事件。
 *
 * @return 无返回值
 */
function handleSubmit(): void {
  const trimmedUsername = username.value.trim()
  if (!trimmedUsername) {
    validationErrorKey.value = 'usernameRequired'
    return
  }

  if (!password.value) {
    validationErrorKey.value = 'passwordRequired'
    return
  }

  validationErrorKey.value = ''
  emit('submit', {
    apiBaseUrl: apiBaseUrl.value.trim(),
    username: trimmedUsername,
    password: password.value,
  })
}
</script>

<template>
  <form class="login-form" novalidate @submit.prevent="handleSubmit">
    <div class="endpoint-group">
      <TextField
        id="login-api-url"
        v-model="apiBaseUrl"
        :label="t('auth.login.apiEndpointLabel')"
        type="url"
        :placeholder="t('auth.login.apiEndpointPlaceholder')"
        mono
        :disabled="loading"
      />
    </div>

    <div class="credentials-group">
      <TextField
        id="login-username"
        v-model="username"
        :label="t('auth.login.usernameLabel')"
        type="text"
        autocomplete="username"
        :placeholder="t('auth.login.usernamePlaceholder')"
        :disabled="loading"
      />

      <TextField
        id="login-password"
        v-model="password"
        :label="t('auth.login.passwordLabel')"
        type="password"
        autocomplete="current-password"
        :placeholder="t('auth.login.passwordPlaceholder')"
        :disabled="loading"
      />
    </div>

    <p v-if="validationErrorKey || errorMessage" class="form-error" role="alert">
      {{ validationErrorKey ? t(`auth.login.${validationErrorKey}`) : errorMessage }}
    </p>

    <PrimaryButton type="submit" :loading="loading" block>
      {{ loading ? t('auth.login.submitting') : t('auth.login.submit') }}
    </PrimaryButton>
  </form>
</template>

<style scoped>
.login-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.endpoint-group {
  padding-bottom: 18px;
  border-bottom: 1px solid #e5e7eb;
}

.credentials-group {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-error {
  margin: 0;
  padding: 10px 12px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
  text-align: left;
}
</style>
