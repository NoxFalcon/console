<template>
  <main class="auth-layout">
    <div v-if="$slots.toolbar" class="auth-toolbar">
      <slot name="toolbar" />
    </div>

    <section class="auth-card">
      <slot />
    </section>
  </main>
</template>

<style scoped>
.auth-layout {
  position: relative;
  min-height: 100vh;
  padding: 32px 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #fafafa;
}

.auth-toolbar {
  position: absolute;
  top: 20px;
  right: 24px;
}

.auth-card {
  width: 100%;
  max-width: 380px;
  padding: 32px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  text-align: left;
}
</style>
