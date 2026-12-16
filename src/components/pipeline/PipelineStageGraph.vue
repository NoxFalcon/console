<script setup lang="ts">
import { Handle, Position, VueFlow, useVueFlow, type Edge, type Node } from '@vue-flow/core'
import '@vue-flow/core/dist/style.css'
import { computed } from 'vue'

export type PipelineStageStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped'

export interface PipelineStageItem {
  id: string
  name: string
  status?: PipelineStageStatus
  durationText?: string
  subtitle?: string
}

interface Props {
  stages: PipelineStageItem[]
}

const props = defineProps<Props>()

const STAGE_GAP_X = 240
const STAGE_START_X = 24
const STAGE_Y = 36

const { fitView, zoomIn, zoomOut } = useVueFlow()

const flowNodes = computed<Node<PipelineStageItem>[]>(() =>
  props.stages.map((stage, index) => ({
    id: stage.id,
    type: 'pipeline-stage',
    position: {
      x: STAGE_START_X + index * STAGE_GAP_X,
      y: STAGE_Y,
    },
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    draggable: false,
    connectable: false,
    selectable: false,
    data: stage,
  })),
)

const flowEdges = computed<Edge[]>(() =>
  props.stages.slice(0, -1).map((stage, index) => ({
    id: `${stage.id}->${props.stages[index + 1]!.id}`,
    source: stage.id,
    target: props.stages[index + 1]!.id,
    type: 'default',
  })),
)

/**
 * 根据阶段状态返回对应的样式类名。
 *
 * @param status 阶段执行状态
 * @return 样式类名
 */
function statusClass(status?: PipelineStageStatus): string {
  if (status === 'succeeded') return 'is-succeeded'
  if (status === 'failed') return 'is-failed'
  if (status === 'running') return 'is-running'
  if (status === 'skipped') return 'is-skipped'
  return 'is-pending'
}

/**
 * 将阶段视图重置为居中适配容器大小。
 *
 * @return 异步适配完成 Promise
 */
async function handleFitView(): Promise<void> {
  await fitView({ padding: 0.25, duration: 150 })
}
</script>

<template>
  <div class="stage-graph-shell">
    <div v-if="stages.length === 0" class="stage-graph-empty">—</div>
    <template v-else>
      <VueFlow
        :nodes="flowNodes"
        :edges="flowEdges"
        :nodes-draggable="false"
        :nodes-connectable="false"
        :elements-selectable="false"
        :fit-view-on-init="true"
        :min-zoom="0.4"
        :max-zoom="1.6"
        class="stage-flow"
      >
        <template #node-pipeline-stage="{ data, id }">
          <div class="stage-card">
            <Handle
              v-if="id !== stages[0]?.id"
              type="target"
              :position="Position.Left"
              class="stage-dot"
            />

            <div class="stage-main">
              <span class="stage-status" :class="statusClass(data.status)" />
              <span class="stage-name">{{ data.name }}</span>
              <span v-if="data.durationText" class="stage-duration mono">
                {{ data.durationText }}
              </span>
            </div>

            <div v-if="data.subtitle" class="stage-subtitle mono">
              {{ data.subtitle }}
            </div>

            <Handle
              v-if="id !== stages[stages.length - 1]?.id"
              type="source"
              :position="Position.Right"
              class="stage-dot"
            />
          </div>
        </template>
      </VueFlow>

      <div class="stage-controls" aria-label="Graph Controls">
        <button type="button" class="ctrl-btn" title="Fit view" @click="handleFitView">[ ]</button>
        <div class="ctrl-group">
          <button type="button" class="ctrl-btn" title="Zoom out" @click="zoomOut()">−</button>
          <button type="button" class="ctrl-btn" title="Zoom in" @click="zoomIn()">+</button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.stage-graph-shell {
  position: relative;
  width: 100%;
  height: 180px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  background-color: #ffffff;
  overflow: hidden;
}

.stage-graph-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #9ca3af;
  font-size: 13px;
}

.stage-flow {
  width: 100%;
  height: 100%;
}

.stage-card {
  min-width: 180px;
  padding: 10px 14px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background-color: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}

.stage-main {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stage-status {
  width: 12px;
  height: 12px;
  border-radius: 999px;
  flex-shrink: 0;
  background-color: #9ca3af;
}

.stage-status.is-succeeded {
  background-color: #16a34a;
}

.stage-status.is-failed {
  background-color: #dc2626;
}

.stage-status.is-running {
  background-color: #d97706;
}

.stage-status.is-skipped {
  background-color: #d1d5db;
}

.stage-name {
  font-size: 13px;
  font-weight: 600;
  color: #1f2937;
}

.stage-duration {
  margin-left: auto;
  font-size: 12px;
  color: #6b7280;
}

.stage-subtitle {
  margin-top: 6px;
  font-size: 12px;
  color: #2563eb;
  word-break: break-all;
}

.stage-dot {
  width: 8px;
  height: 8px;
  border: 1.5px solid #ffffff;
  background-color: #6b7280;
}

.stage-controls {
  position: absolute;
  right: 12px;
  bottom: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  z-index: 5;
}

.ctrl-group {
  display: flex;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  overflow: hidden;
  background-color: #ffffff;
}

.ctrl-btn {
  height: 28px;
  min-width: 28px;
  padding: 0 8px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background-color: #ffffff;
  color: #374151;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}

.ctrl-group .ctrl-btn {
  border: none;
  border-radius: 0;
}

.ctrl-group .ctrl-btn + .ctrl-btn {
  border-left: 1px solid #d1d5db;
}

.ctrl-btn:hover {
  background-color: #f3f4f6;
}
</style>
