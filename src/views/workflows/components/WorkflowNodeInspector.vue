<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DeviceSummary } from '../../../api/device'
import type { WorkflowNode, WorkflowNodeTypeDescriptor } from '../../../api/workflow'
import TextField from '../../../components/ui/TextField.vue'

interface Props {
  node: WorkflowNode
  devices: DeviceSummary[]
  nodeTypes?: WorkflowNodeTypeDescriptor[]
}

const props = withDefaults(defineProps<Props>(), {
  nodeTypes: () => [],
})

const emit = defineEmits<{
  update: [node: WorkflowNode]
  delete: [id: string]
  close: []
}>()

const { t } = useI18n()

const nodeDescriptor = computed(
  () => props.nodeTypes.find((item) => item.type === props.node.type) ?? null,
)

function propertyDescription(name: string): string {
  return nodeDescriptor.value?.properties.find((item) => item.name === name)?.description ?? ''
}

function handleNumberConfigChange(key: string, value: string): void {
  const trimmed = value.trim()
  const parsed = Number(trimmed)
  emit('update', {
    ...props.node,
    config: {
      ...props.node.config,
      [key]: trimmed && Number.isFinite(parsed) ? parsed : undefined,
    },
  })
}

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
 * 更新 device.shell 节点执行脚本内容。
 *
 * @param event 原生 textarea 输入事件
 * @return 无返回值
 */
function handleScriptChange(event: Event): void {
  const script = (event.target as HTMLTextAreaElement).value
  emit('update', {
    ...props.node,
    config: {
      ...props.node.config,
      script,
    },
  })
}

/**
 * 更新 device.shell 节点超时时间（秒）。
 *
 * @param value 输入框文本
 * @return 无返回值
 */
function handleTimeoutChange(value: string): void {
  const parsed = Number(value.trim())
  const timeoutSeconds = value.trim() && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
  emit('update', {
    ...props.node,
    config: {
      ...props.node.config,
      timeoutSeconds,
    },
  })
}

/**
 * 更新 trigger.schedule 节点 Cron 表达式。
 *
 * @param cron Cron 表达式字符串
 * @return 无返回值
 */
function handleCronChange(cron: string): void {
  emit('update', {
    ...props.node,
    config: {
      ...props.node.config,
      cron,
    },
  })
}

/**
 * 更新 trigger.schedule 节点时区。
 *
 * @param timezone 时区标识（如 Asia/Shanghai）
 * @return 无返回值
 */
function handleTimezoneChange(timezone: string): void {
  emit('update', {
    ...props.node,
    config: {
      ...props.node.config,
      timezone: timezone.trim() || undefined,
    },
  })
}

/**
 * 读取配置对象中的字符串字段。
 *
 * @param key 配置键名
 * @return 字符串值
 */
function handleStringConfigChange(key: string, value: string): void {
  emit('update', {
    ...props.node,
    config: {
      ...props.node.config,
      [key]: value,
    },
  })
}

function handleSelectConfigChange(key: string, event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  handleStringConfigChange(key, value)
}

function readStringConfig(key: string): string {
  const value = props.node.config?.[key]
  return typeof value === 'string' ? value : ''
}

/**
 * 读取配置对象中的超时秒数文本。
 *
 * @return 超时秒数字符串
 */
function readTimeoutText(): string {
  const value = props.node.config?.timeoutSeconds
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : ''
}
</script>

<template>
  <div class="modal-backdrop" role="presentation" @click.self="emit('close')">
    <section class="inspector-modal" role="dialog" aria-modal="true" aria-label="Node Inspector">
      <header class="inspector-head">
        <div class="head-left">
          <h2 class="inspector-title">
            {{ nodeDescriptor?.displayName || t('workflows.editor.inspector.title') }}
          </h2>
          <span class="inspector-type mono">{{ node.type }}</span>
        </div>

        <button type="button" class="close-btn" @click="emit('close')">
          {{ t('workflows.editor.inspector.close') }}
        </button>
      </header>

      <div class="inspector-body">
        <p v-if="nodeDescriptor?.description" class="inspector-desc">
          {{ nodeDescriptor.description }}
        </p>
        <TextField
          id="inspector-node-label"
          :model-value="node.label"
          :label="t('workflows.editor.inspector.label')"
          @update:model-value="handleLabelChange"
        />

        <template v-if="node.type === 'device.shell'">
          <div class="field">
            <label for="inspector-device" class="field-label">
              {{ t('workflows.editor.inspector.device') }}
            </label>
            <select
              id="inspector-device"
              class="field-select mono"
              :value="readStringConfig('deviceId')"
              @change="handleDeviceChange"
            >
              <option value="">{{ t('workflows.editor.inspector.devicePlaceholder') }}</option>
              <option v-for="device in devices" :key="device.id" :value="device.id">
                {{ device.name }}
              </option>
            </select>
          </div>

          <div class="field">
            <label for="inspector-script" class="field-label">
              {{ t('workflows.editor.inspector.script') }}
            </label>
            <textarea
              id="inspector-script"
              class="field-textarea mono"
              rows="4"
              :value="readStringConfig('script')"
              :placeholder="t('workflows.editor.inspector.scriptPlaceholder')"
              @input="handleScriptChange"
            />
            <p v-if="propertyDescription('script')" class="field-hint">
              {{ propertyDescription('script') }}
            </p>
          </div>

          <TextField
            id="inspector-timeout"
            :model-value="readTimeoutText()"
            :label="t('workflows.editor.inspector.timeoutSeconds')"
            :placeholder="t('workflows.editor.inspector.timeoutPlaceholder')"
            mono
            @update:model-value="handleTimeoutChange"
          />
        </template>

        <template v-else-if="node.type === 'logic.if'">
          <TextField
            id="inspector-if-left"
            :model-value="readStringConfig('left') || '{{ $input.exitCode }}'"
            :label="t('workflows.editor.inspector.ifLeft')"
            placeholder="{{ $input.exitCode }}"
            mono
            @update:model-value="handleStringConfigChange('left', $event)"
          />

          <div class="field">
            <label for="inspector-if-operator" class="field-label">
              {{ t('workflows.editor.inspector.ifOperator') }}
            </label>
            <select
              id="inspector-if-operator"
              class="field-select mono"
              :value="readStringConfig('operator') || 'equals'"
              @change="handleSelectConfigChange('operator', $event)"
            >
              <option value="equals">equals</option>
              <option value="not_equals">not_equals</option>
              <option value="contains">contains</option>
              <option value="not_contains">not_contains</option>
              <option value="regex">regex</option>
              <option value="gt">gt</option>
              <option value="lt">lt</option>
            </select>
          </div>

          <TextField
            id="inspector-if-right"
            :model-value="readStringConfig('right')"
            :label="t('workflows.editor.inspector.ifRight')"
            placeholder="0"
            mono
            @update:model-value="handleStringConfigChange('right', $event)"
          />
        </template>

        <template v-else-if="node.type === 'trigger.schedule'">
          <TextField
            id="inspector-cron"
            :model-value="readStringConfig('cron')"
            :label="t('workflows.editor.inspector.cron')"
            :placeholder="t('workflows.editor.inspector.cronPlaceholder')"
            mono
            @update:model-value="handleCronChange"
          />

          <TextField
            id="inspector-timezone"
            :model-value="readStringConfig('timezone')"
            :label="t('workflows.editor.inspector.timezone')"
            :placeholder="t('workflows.editor.inspector.timezonePlaceholder')"
            mono
            @update:model-value="handleTimezoneChange"
          />
        </template>

        <template v-else-if="nodeDescriptor && nodeDescriptor.properties.length > 0">
          <template v-for="prop in nodeDescriptor.properties" :key="prop.name">
            <div v-if="prop.type === 'device'" class="field">
              <label :for="`inspector-prop-${prop.name}`" class="field-label">
                {{ prop.label }}
              </label>
              <select
                :id="`inspector-prop-${prop.name}`"
                class="field-select mono"
                :value="readStringConfig(prop.name)"
                @change="handleSelectConfigChange(prop.name, $event)"
              >
                <option value="">{{ t('workflows.editor.inspector.devicePlaceholder') }}</option>
                <option v-for="device in devices" :key="device.id" :value="device.id">
                  {{ device.name }}
                </option>
              </select>
            </div>

            <TextField
              v-else-if="prop.type === 'number'"
              :id="`inspector-prop-${prop.name}`"
              :model-value="
                typeof node.config?.[prop.name] === 'number' ? String(node.config[prop.name]) : ''
              "
              :label="prop.label"
              :placeholder="prop.placeholder || ''"
              mono
              @update:model-value="handleNumberConfigChange(prop.name, $event)"
            />

            <TextField
              v-else
              :id="`inspector-prop-${prop.name}`"
              :model-value="readStringConfig(prop.name)"
              :label="prop.label"
              :placeholder="prop.placeholder || ''"
              mono
              @update:model-value="handleStringConfigChange(prop.name, $event)"
            />
          </template>
        </template>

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
