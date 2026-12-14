<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ApiError } from '../../api/types'
import {
  createWorkflow,
  deleteWorkflow,
  listWorkflows,
  setWorkflowActive,
  triggerWorkflowRun,
  type WorkflowSummary,
} from '../../api/workflow'
import WorkflowListCard from './components/WorkflowListCard.vue'

const { t } = useI18n()
const router = useRouter()

const workflows = ref<WorkflowSummary[]>([])
const loadingList = ref(false)
const pageError = ref('')
const runNotice = ref('')

const creating = ref(false)
const triggeringId = ref('')
const togglingId = ref('')
const removingId = ref('')

/**
 * 拉取工作流列表。
 *
 * @return 无返回值
 */
async function loadWorkflows(): Promise<void> {
  loadingList.value = true
  pageError.value = ''

  try {
    workflows.value = (await listWorkflows()) ?? []
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to load workflows'
    }
  } finally {
    loadingList.value = false
  }
}

/**
 * 直接创建默认空白工作流并跳转至编排编辑器（参考 n8n 快速新建流）。
 *
 * @return 无返回值
 */
async function handleCreateWorkflow(): Promise<void> {
  creating.value = true
  pageError.value = ''

  try {
    const created = await createWorkflow({
      name: t('workflows.untitled'),
      description: null,
      nodes: [
        {
          id: 'trigger-1',
          type: 'trigger.manual',
          typeVersion: 1,
          label: t('workflows.editor.nodeTypes.manualTrigger'),
          disabled: false,
          position: { x: 80, y: 120 },
          config: {},
        },
      ],
      edges: [],
    })
    await router.push({ name: 'workflow-editor', params: { id: created.id } })
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to create workflow'
    }
  } finally {
    creating.value = false
  }
}

/**
 * 触发指定工作流运行并展示运行实例状态提示。
 *
 * @param id 工作流唯一标识
 * @return 无返回值
 */
async function handleTriggerWorkflow(id: string): Promise<void> {
  triggeringId.value = id
  pageError.value = ''
  runNotice.value = ''

  try {
    const run = await triggerWorkflowRun(id)
    runNotice.value = t('workflows.triggeredNotice', {
      runId: run.runId,
      status: run.status,
    })
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to trigger workflow'
    }
  } finally {
    triggeringId.value = ''
  }
}

/**
 * 快捷切换工作流启用/停用状态并原地更新列表项。
 *
 * @param workflow 工作流摘要项
 * @return 无返回值
 */
async function handleToggleActive(workflow: WorkflowSummary): Promise<void> {
  togglingId.value = workflow.id
  pageError.value = ''

  try {
    const updated = await setWorkflowActive(workflow.id, !workflow.active)
    workflows.value = workflows.value.map((item) =>
      item.id === workflow.id
        ? { ...item, active: updated.active, updatedAt: updated.updatedAt }
        : item,
    )
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to update workflow active state'
    }
  } finally {
    togglingId.value = ''
  }
}

/**
 * 删除指定工作流并刷新列表。
 *
 * @param id 工作流唯一标识
 * @return 无返回值
 */
async function handleRemoveWorkflow(id: string): Promise<void> {
  removingId.value = id
  pageError.value = ''

  try {
    await deleteWorkflow(id)
    await loadWorkflows()
  } catch (error) {
    if (error instanceof ApiError || error instanceof Error) {
      pageError.value = error.message
    } else {
      pageError.value = 'Failed to delete workflow'
    }
  } finally {
    removingId.value = ''
  }
}

onMounted(() => {
  void loadWorkflows()
})
</script>

<template>
  <div>
    <header class="workflows-header">
      <div class="header-left">
        <h1 class="workflows-title">{{ t('workflows.title') }}</h1>
        <span class="workflows-count tabular">
          {{ t('workflows.count', { count: workflows.length }, workflows.length) }}
        </span>
      </div>

      <div class="header-actions">
        <button type="button" class="refresh-btn" :disabled="loadingList" @click="loadWorkflows">
          {{ t('workflows.refresh') }}
        </button>
        <button type="button" class="create-btn" :disabled="creating" @click="handleCreateWorkflow">
          {{ creating ? t('workflows.creating') : t('workflows.create') }}
        </button>
      </div>
    </header>

    <p v-if="pageError" class="page-error" role="alert">
      {{ pageError }}
    </p>

    <p v-if="runNotice" class="page-notice mono" role="status">
      {{ runNotice }}
    </p>

    <WorkflowListCard
      :workflows="workflows"
      :loading="loadingList"
      :triggering-id="triggeringId"
      :toggling-id="togglingId"
      :removing-id="removingId"
      @toggle-active="handleToggleActive"
      @trigger="handleTriggerWorkflow"
      @remove="handleRemoveWorkflow"
    />
  </div>
</template>

<style scoped>
.workflows-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 16px;
  margin-bottom: 24px;
  border-bottom: 1px solid #e5e7eb;
  text-align: left;
}

.header-left {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.workflows-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.25;
  color: #111827;
}

.workflows-count {
  font-size: 13px;
  color: #6b7280;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.refresh-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: #374151;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  cursor: pointer;
  transition:
    border-color 120ms ease-out,
    color 120ms ease-out;
}

.refresh-btn:hover:not(:disabled) {
  color: #111827;
  border-color: #d1d5db;
}

.create-btn {
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: #ffffff;
  background-color: #2563eb;
  border: 1px solid #2563eb;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}

.create-btn:hover:not(:disabled) {
  background-color: #1d4ed8;
}

.refresh-btn:disabled,
.create-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.page-error {
  margin: 0 0 16px;
  padding: 10px 12px;
  font-size: 12px;
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
  text-align: left;
}

.page-notice {
  margin: 0 0 16px;
  padding: 10px 12px;
  font-size: 12px;
  color: #059669;
  background-color: #ecfdf5;
  border: 1px solid #a7f3d0;
  border-radius: 6px;
  text-align: left;
}
</style>
