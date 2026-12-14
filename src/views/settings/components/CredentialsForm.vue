<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UpdateCredentialsRequest } from '../../../api/auth'
import PrimaryButton from '../../../components/ui/PrimaryButton.vue'
import TextField from '../../../components/ui/TextField.vue'

interface Props {
  loading?: boolean
  errorMessage?: string
}

withDefaults(defineProps<Props>(), {
  loading: false,
  errorMessage: '',
})

const emit = defineEmits<{
  submit: [payload: UpdateCredentialsRequest]
}>()

const { t } = useI18n()

const currentPassword = ref('')
const newUsername = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const validationErrorKey = ref<
  'currentPasswordRequired' | 'atLeastOneRequired' | 'passwordTooShort' | 'passwordsMismatch' | ''
>('')

/**
 * 校验凭据修改表单并向父页面派发提交事件。
 *
 * @return 无返回值
 */
function handleSubmit(): void {
  if (!currentPassword.value) {
    validationErrorKey.value = 'currentPasswordRequired'
    return
  }

  const trimmedUsername = newUsername.value.trim()
  if (!trimmedUsername && !newPassword.value) {
    validationErrorKey.value = 'atLeastOneRequired'
    return
  }

  if (newPassword.value && newPassword.value.length < 8) {
    validationErrorKey.value = 'passwordTooShort'
    return
  }

  if (newPassword.value && newPassword.value !== confirmPassword.value) {
    validationErrorKey.value = 'passwordsMismatch'
    return
  }

  validationErrorKey.value = ''
  emit('submit', {
    currentPassword: currentPassword.value,
    newUsername: trimmedUsername || null,
    newPassword: newPassword.value || null,
  })
}
</script>

<template>
  <form class="credentials-form" novalidate @submit.prevent="handleSubmit">
    <TextField
      id="settings-current-password"
      v-model="currentPassword"
      :label="t('settings.credentials.currentPasswordLabel')"
      type="password"
      autocomplete="current-password"
      :placeholder="t('settings.credentials.currentPasswordPlaceholder')"
      :disabled="loading"
    />

    <div class="optional-fields">
      <TextField
        id="settings-new-username"
        v-model="newUsername"
        :label="t('settings.credentials.newUsernameLabel')"
        type="text"
        autocomplete="username"
        :placeholder="t('settings.credentials.newUsernamePlaceholder')"
        :disabled="loading"
      />

      <TextField
        id="settings-new-password"
        v-model="newPassword"
        :label="t('settings.credentials.newPasswordLabel')"
        type="password"
        autocomplete="new-password"
        :placeholder="t('settings.credentials.newPasswordPlaceholder')"
        :disabled="loading"
      />

      <TextField
        id="settings-confirm-password"
        v-model="confirmPassword"
        :label="t('settings.credentials.confirmPasswordLabel')"
        type="password"
        autocomplete="new-password"
        :placeholder="t('settings.credentials.confirmPasswordPlaceholder')"
        :disabled="loading || !newPassword"
      />
    </div>

    <p v-if="validationErrorKey || errorMessage" class="form-error" role="alert">
      {{ validationErrorKey ? t(`settings.credentials.${validationErrorKey}`) : errorMessage }}
    </p>

    <div class="form-actions">
      <PrimaryButton type="submit" :loading="loading">
        {{ loading ? t('settings.credentials.submitting') : t('settings.credentials.submit') }}
      </PrimaryButton>
    </div>
  </form>
</template>

<style scoped>
.credentials-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.optional-fields {
  padding-top: 18px;
  border-top: 1px solid #e5e7eb;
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

.form-actions {
  display: flex;
  justify-content: flex-start;
  padding-top: 4px;
}
</style>
