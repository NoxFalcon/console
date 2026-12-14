<script setup lang="ts">
interface Props {
  title: string
  subtitle?: string
  ariaLabel?: string
  closeLabel?: string
  showClose?: boolean
  maxWidth?: string
}

withDefaults(defineProps<Props>(), {
  subtitle: '',
  ariaLabel: 'Dialog',
  closeLabel: 'Close',
  showClose: true,
  maxWidth: '480px',
})

const emit = defineEmits<{
  close: []
}>()
</script>

<template>
  <div class="app-modal-backdrop" role="presentation" @click.self="emit('close')">
    <section
      class="app-modal"
      role="dialog"
      aria-modal="true"
      :aria-label="ariaLabel"
      :style="{ maxWidth }"
    >
      <header class="app-modal-head">
        <div class="app-modal-head-left">
          <h2 class="app-modal-title">{{ title }}</h2>
          <span v-if="subtitle" class="app-modal-subtitle mono">{{ subtitle }}</span>
        </div>

        <button v-if="showClose" type="button" class="app-modal-close" @click="emit('close')">
          {{ closeLabel }}
        </button>
      </header>

      <div class="app-modal-body">
        <slot />
      </div>

      <footer v-if="$slots.footer" class="app-modal-footer">
        <slot name="footer" />
      </footer>
    </section>
  </div>
</template>

<style scoped>
.app-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  padding: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(17, 24, 39, 0.35);
}

.app-modal {
  width: 100%;
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  box-shadow: 0 20px 40px -12px rgba(17, 24, 39, 0.16);
  overflow: hidden;
  text-align: left;
}

.app-modal-head {
  padding: 14px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background-color: #fafafa;
  border-bottom: 1px solid #e5e7eb;
  flex-shrink: 0;
}

.app-modal-head-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.app-modal-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  color: #111827;
}

.app-modal-subtitle {
  padding: 2px 7px;
  font-size: 11px;
  line-height: 1.3;
  color: #6b7280;
  background-color: #f3f4f6;
  border-radius: 4px;
}

.app-modal-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  color: #4b5563;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
}

.app-modal-close:hover {
  color: #111827;
  border-color: #d1d5db;
}

.app-modal-body {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
}

.app-modal-footer {
  padding: 14px 20px;
  background-color: #fafafa;
  border-top: 1px solid #e5e7eb;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
}
</style>
