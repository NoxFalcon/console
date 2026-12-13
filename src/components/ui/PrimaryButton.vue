<script setup lang="ts">
interface Props {
  type?: 'button' | 'submit'
  loading?: boolean
  disabled?: boolean
  block?: boolean
}

withDefaults(defineProps<Props>(), {
  type: 'button',
  loading: false,
  disabled: false,
  block: false,
})
</script>

<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    class="primary-btn"
    :class="{ 'is-block': block }"
  >
    <slot />
  </button>
</template>

<style scoped>
.primary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 38px;
  padding: 0 16px;
  font-size: 13px;
  font-weight: 500;
  color: #ffffff;
  background-color: #2563eb;
  border: 1px solid #2563eb;
  border-radius: 6px;
  cursor: pointer;
  transition:
    background-color 120ms ease-out,
    border-color 120ms ease-out;
}

.primary-btn.is-block {
  width: 100%;
}

.primary-btn:hover:not(:disabled) {
  background-color: #1d4ed8;
  border-color: #1d4ed8;
}

.primary-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
