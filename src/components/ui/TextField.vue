<script setup lang="ts">
interface Props {
  id: string
  label: string
  modelValue: string
  type?: 'text' | 'password' | 'url'
  placeholder?: string
  autocomplete?: string
  hint?: string
  error?: string
  mono?: boolean
  disabled?: boolean
}

withDefaults(defineProps<Props>(), {
  type: 'text',
  placeholder: '',
  autocomplete: 'off',
  hint: '',
  error: '',
  mono: false,
  disabled: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

/**
 * 同步输入框最新文本至父组件绑定值。
 *
 * @param event 原生 input DOM 事件
 * @return 无返回值
 */
function handleInput(event: Event): void {
  const target = event.target as HTMLInputElement
  emit('update:modelValue', target.value)
}
</script>

<template>
  <div class="field">
    <label :for="id" class="field-label">{{ label }}</label>
    <input
      :id="id"
      :type="type"
      :value="modelValue"
      :placeholder="placeholder"
      :autocomplete="autocomplete"
      :disabled="disabled"
      class="field-input"
      :class="{ mono, 'has-error': Boolean(error) }"
      @input="handleInput"
    />
    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
    <p v-else-if="hint" class="field-hint">{{ hint }}</p>
  </div>
</template>

<style scoped>
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
}

.field-label {
  font-size: 13px;
  font-weight: 500;
  color: #111827;
}

.field-input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  font-size: 13px;
  color: #111827;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  transition: border-color 120ms ease-out;
}

.field-input::placeholder {
  color: #9ca3af;
}

.field-input:hover:not(:disabled) {
  border-color: #d1d5db;
}

.field-input:focus {
  outline: none;
  border-color: #2563eb;
}

.field-input:disabled {
  background-color: #f4f4f5;
  color: #6b7280;
  cursor: not-allowed;
}

.field-input.has-error {
  border-color: #dc2626;
}

.field-hint {
  margin: 0;
  font-size: 12px;
  color: #6b7280;
}

.field-error {
  margin: 0;
  font-size: 12px;
  color: #dc2626;
}
</style>
