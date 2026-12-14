<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { DeviceSummary } from '../../../api/device'
import type { WorkflowNode } from '../../../api/workflow'
import TextField from '../../../components/ui/TextField.vue'

interface Props {
  node: WorkflowNode
  devices: DeviceSummary[]
}

const props = defineProps<Props>()

const emit = defineEmits<{
  update: [node: WorkflowNode]
  delete: [id: string]
  close: []
}>()

const { t } = useI18n()

/**
 * 更新节点标题。
 *
 * @param label 新节点标题
 * @return 无返回值
 */
function handleLabelChange(label: string): void {
  emit('update', {
    ...props.node,
    label,
  })
}

/**
 * 更新节点禁用状态。
 *
 * @param event 原生 checkbox 变更事件
 * @return 无返回值
 */
function handleDisabledChange(event: Event): void {
  const checked = (event.target as HTMLInputElement).checked
  emit('update', {
    ...props.node,
    disabled: checked,
  })
}

/**
 * 更新节点绑定的目标设备标识。
 *
 * @param event 原生 select 变更事件
 * @return 无返回值
 */
function handleDeviceChange(event: Event): void {
  const deviceId = (event.target as HTMLSelectElement).value
  emit('update', {
    ...props.node,
    config: {
      ...props.node.config,
      deviceId: deviceId || undefined,
    },
  })
}

/**
 * 更新节点执行命令文本。
 *
 * @param event 原生 textarea 输入事件
 * @return 无返回值
 */
function handleCommandChange(event: Event): void {
  const command = (event.target as HTMLTextAreaElement).value
  emit('update', {
    ...props.node,
    config: {
      ...props.node.config,
      command,
    },
  })
}

/**
 * 读取节点当前配置的目标设备标识。
 *
 * @return 设备 ID 字符串
 */
function currentDeviceId(): string {
  const value = props.node.config?.deviceId
  return typeof value === 'string' ? value : ''
}

/**
 * 读取节点当前配置的命令内容。
 *
 * @return 命令文本
 */
function currentCommand(): string {
  const value = props.node.config?.command
  return typeof value === 'string' ? value : ''
}
</script>

<template>
  <div class="modal-backdrop" role="presentation" @click.self="emit('close')">
    <section class="inspector-modal" role="dialog" aria-modal="true" aria-label="Node Inspector">
      <header class="inspector-head">
        <div class="head-left">
          <h2 class="inspector-title">{{ t('workflows.editor.inspector.title') }}</h2>
          <span class="inspector-type mono">{{ node.type }}</span>
        </div>

        <button type="button" class="close-btn" @click="emit('close')">
          {{ t('workflows.editor.inspector.close') }}
        </button>
      </header>

      <div class="inspector-body">
        <TextField
          id="inspector-node-label"
          :model-value="node.label"
          :label="t('workflows.editor.inspector.label')"
          @update:model-value="handleLabelChange"
        />

        <div class="field">
          <label for="inspector-device" class="field-label">
            {{ t('workflows.editor.inspector.device') }}
          </label>
          <select
            id="inspector-device"
            class="field-select mono"
            :value="currentDeviceId()"
            @change="handleDeviceChange"
          >
            <option value="">{{ t('workflows.editor.inspector.devicePlaceholder') }}</option>
            <option v-for="device in devices" :key="device.id" :value="device.id">
              {{ device.name }}
            </option>
          </select>
        </div>

        <div class="field">
          <label for="inspector-command" class="field-label">
            {{ t('workflows.editor.inspector.command') }}
          </label>
          <textarea
            id="inspector-command"
            class="field-textarea mono"
            rows="4"
            :value="currentCommand()"
            :placeholder="t('workflows.editor.inspector.commandPlaceholder')"
            @input="handleCommandChange"
          />
        </div>

        <label class="checkbox-row">
          <input type="checkbox" :checked="node.disabled" @change="handleDisabledChange" />
          <span>{{ t('workflows.editor.inspector.disabled') }}</span>
        </label>

        <div class="inspector-footer">
          <button type="button" class="delete-btn" @click="emit('delete', node.id)">
            {{ t('workflows.editor.inspector.deleteNode') }}
          </button>
          <button type="button" class="done-btn" @click="emit('close')">
            {{ t('workflows.editor.inspector.close') }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  padding: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(17, 24, 39, 0.25);
}

.inspector-modal {
  width: 100%;
  max-width: 460px;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
  text-align: left;
}

.inspector-head {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background-color: #fafafa;
  border-bottom: 1px solid #e5e7eb;
}

.head-left {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.inspector-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: #111827;
}

.inspector-type {
  font-size: 11px;
  color: #6b7280;
}

.close-btn {
  height: 26px;
  padding: 0 9px;
  font-size: 12px;
  font-weight: 500;
  color: #4b5563;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
}

.close-btn:hover {
  color: #111827;
  border-color: #d1d5db;
}

.inspector-body {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 13px;
  font-weight: 500;
  color: #111827;
}

.field-select,
.field-textarea {
  width: 100%;
  padding: 8px 10px;
  font-size: 13px;
  color: #111827;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
}

.field-select:focus,
.field-textarea:focus {
  outline: none;
  border-color: #2563eb;
}

.field-textarea {
  resize: vertical;
}

.checkbox-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #374151;
  cursor: pointer;
}

.inspector-footer {
  padding-top: 16px;
  border-top: 1px solid #e5e7eb;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.delete-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 12px;
  font-weight: 500;
  color: #dc2626;
  background-color: #ffffff;
  border: 1px solid #fecaca;
  border-radius: 6px;
  cursor: pointer;
}

.delete-btn:hover {
  background-color: #fef2f2;
}

.done-btn {
  height: 32px;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 500;
  color: #ffffff;
  background-color: #2563eb;
  border: 1px solid #2563eb;
  border-radius: 6px;
  cursor: pointer;
}

.done-btn:hover {
  background-color: #1d4ed8;
}
</style>
