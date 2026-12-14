import { getSessionToken } from '../utils/authStorage'
import { getApiBaseUrl } from '../utils/endpoint'
import { request } from './request'

export interface NodePosition {
  x: number
  y: number
}

export interface WorkflowNode {
  id: string
  type: string
  typeVersion: number
  label: string
  disabled: boolean
  position: NodePosition
  config: Record<string, unknown>
}

export interface WorkflowEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
}

export interface WorkflowRecentRunItem {
  runId: string
  runNumber?: number | null
  runName?: string | null
  status: string
  startedAt: number
  finishedAt: number | null
}

export interface WorkflowSummary {
  id: string
  name: string
  description: string | null
  active: boolean
  nodeCount: number
  triggerTypes: string[]
  lastRunStatus: string | null
  lastRunAt: number | null
  recentRuns?: WorkflowRecentRunItem[]
  updatedAt: number
}

export interface WorkflowDetail {
  id: string
  name: string
  description: string | null
  active: boolean
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  createdAt: number
  updatedAt: number
}

export interface SaveWorkflowRequest {
  name: string
  description?: string | null
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  active?: boolean
}

export interface WorkflowNodePropertySchema {
  name: string
  label: string
  type: string
  required: boolean
  defaultValue: unknown
  description: string
  placeholder: string | null
}

export interface WorkflowNodeTypeDescriptor {
  type: string
  kind: 'TRIGGER' | 'ACTION'
  typeVersion: number
  displayName: string
  description: string
  inputs: string[]
  outputs: string[]
  properties: WorkflowNodePropertySchema[]
}

export interface WorkflowNodeRun {
  nodeId: string
  nodeLabel?: string | null
  nodeType: string
  taskId: string | null
  status: string
  output: Record<string, unknown> | null
  error: string | null
  startedAt: number | null
  finishedAt: number | null
}

export interface WorkflowRunSummary {
  runId: string
  workflowId: string
  status: string
  error: string | null
  startedAt: number
  finishedAt: number | null
  triggerType?: string | null
  runNumber?: number | null
  runName?: string | null
}

export interface GlobalWorkflowRunSummary {
  runId: string
  workflowId: string
  workflowName: string
  status: string
  error: string | null
  startedAt: number
  finishedAt: number | null
  triggerType?: string | null
  runNumber?: number | null
  runName?: string | null
}

export interface WorkflowRunDetail {
  runId: string
  workflowId: string
  status: string
  error: string | null
  startedAt: number
  finishedAt: number | null
  triggerType?: string | null
  runNumber?: number | null
  runName?: string | null
  nodes: WorkflowNodeRun[]
}

export type WorkflowRunEventType = 'RUN_STARTED' | 'NODE_UPDATED' | 'NODE_OUTPUT' | 'RUN_COMPLETED'

export interface WorkflowRunEvent {
  type: WorkflowRunEventType
  workflowId: string
  runId: string
  status: string
  nodeId?: string | null
  nodeType?: string | null
  taskId?: string | null
  output?: Record<string, unknown> | null
  stream?: string | null
  chunk?: string | null
  seq?: number | null
  error?: string | null
  startedAt?: number | null
  finishedAt?: number | null
}

/**
 * 查询工作流内置节点类型目录与参数 Schema。
 *
 * @return 节点类型元数据列表
 */
export function listWorkflowNodeTypes(): Promise<WorkflowNodeTypeDescriptor[]> {
  return request<WorkflowNodeTypeDescriptor[]>({
    url: '/api/v1/workflows/node-types',
    method: 'GET',
  })
}

/**
 * 查询工作流列表（按最近更新时间倒序）。
 *
 * @return 工作流摘要列表
 */
export function listWorkflows(): Promise<WorkflowSummary[]> {
  return request<WorkflowSummary[]>({
    url: '/api/v1/workflows',
    method: 'GET',
  })
}

/**
 * 查询指定工作流完整定义（含节点与连线）。
 *
 * @param id 工作流唯一标识
 * @return 工作流详情对象
 */
export function getWorkflow(id: string): Promise<WorkflowDetail> {
  return request<WorkflowDetail>({
    url: `/api/v1/workflows/${encodeURIComponent(id)}`,
    method: 'GET',
  })
}

/**
 * 创建新工作流定义。
 *
 * @param data 工作流名称、描述、节点与连线
 * @return 创建后的工作流详情
 */
export function createWorkflow(data: SaveWorkflowRequest): Promise<WorkflowDetail> {
  return request<WorkflowDetail>({
    url: '/api/v1/workflows',
    method: 'POST',
    data,
  })
}

/**
 * 更新指定工作流定义。
 *
 * @param id 工作流唯一标识
 * @param data 工作流名称、描述、节点与连线
 * @return 更新后的工作流详情
 */
export function updateWorkflow(id: string, data: SaveWorkflowRequest): Promise<WorkflowDetail> {
  return request<WorkflowDetail>({
    url: `/api/v1/workflows/${encodeURIComponent(id)}`,
    method: 'PUT',
    data,
  })
}

/**
 * 删除指定工作流定义。
 *
 * @param id 工作流唯一标识
 * @return 无业务数据返回
 */
export function deleteWorkflow(id: string): Promise<null> {
  return request<null>({
    url: `/api/v1/workflows/${encodeURIComponent(id)}`,
    method: 'DELETE',
  })
}

/**
 * 快捷切换工作流启用/停用状态。
 *
 * @param id 工作流唯一标识
 * @param active 目标启用状态
 * @return 更新后的工作流详情
 */
export function setWorkflowActive(id: string, active: boolean): Promise<WorkflowDetail> {
  return request<WorkflowDetail>({
    url: `/api/v1/workflows/${encodeURIComponent(id)}/active`,
    method: 'PATCH',
    data: { active },
  })
}

/**
 * 查询指定工作流的运行记录列表。
 *
 * @param id 工作流唯一标识
 * @param params 可选状态筛选与条数限制
 * @return 运行摘要列表
 */
export function listWorkflowRuns(
  id: string,
  params?: { status?: string; limit?: number },
): Promise<WorkflowRunSummary[]> {
  return request<WorkflowRunSummary[]>({
    url: `/api/v1/workflows/${encodeURIComponent(id)}/runs`,
    method: 'GET',
    params,
  })
}

/**
 * 跨工作流查询全局运行历史。
 *
 * @param params 可选状态、工作流 ID 与条数限制
 * @return 全局运行摘要列表
 */
export function listAllWorkflowRuns(params?: {
  status?: string
  workflowId?: string
  limit?: number
}): Promise<GlobalWorkflowRunSummary[]> {
  return request<GlobalWorkflowRunSummary[]>({
    url: '/api/v1/workflows/runs',
    method: 'GET',
    params,
  })
}

/**
 * 触发指定工作流运行。
 *
 * @param id 工作流唯一标识
 * @param options 可选触发配置（触发器节点 ID、单次运行名称）
 * @return 新建运行实例详情
 */
export function triggerWorkflowRun(
  id: string,
  options?: { triggerNodeId?: string; runName?: string },
): Promise<WorkflowRunDetail> {
  const payload: Record<string, string> = {}
  if (options?.triggerNodeId) {
    payload.triggerNodeId = options.triggerNodeId
  }
  if (options?.runName?.trim()) {
    payload.runName = options.runName.trim()
  }
  return request<WorkflowRunDetail>({
    url: `/api/v1/workflows/${encodeURIComponent(id)}/runs`,
    method: 'POST',
    data: payload,
  })
}

/**
 * 查询指定工作流运行实例详情。
 *
 * @param id 工作流唯一标识
 * @param runId 运行实例唯一标识
 * @return 运行实例详情（含各节点状态）
 */
export function getWorkflowRun(id: string, runId: string): Promise<WorkflowRunDetail> {
  return request<WorkflowRunDetail>({
    url: `/api/v1/workflows/${encodeURIComponent(id)}/runs/${encodeURIComponent(runId)}`,
    method: 'GET',
  })
}

/**
 * 取消正在运行的工作流实例。
 *
 * @param id 工作流唯一标识
 * @param runId 运行实例唯一标识
 * @return 更新后的运行详情
 */
export function cancelWorkflowRun(id: string, runId: string): Promise<WorkflowRunDetail> {
  return request<WorkflowRunDetail>({
    url: `/api/v1/workflows/${encodeURIComponent(id)}/runs/${encodeURIComponent(runId)}/cancel`,
    method: 'POST',
  })
}

/**
 * 订阅指定工作流的实时执行事件流（基于 fetch + SSE，支持携带 Bearer 鉴权头与自动重连）。
 *
 * @param id 工作流唯一标识
 * @param handlers 事件回调与错误处理
 * @return 用于取消订阅的清理函数
 */
export function subscribeWorkflowEvents(
  id: string,
  handlers: {
    onEvent: (event: WorkflowRunEvent) => void
    onError?: (error: unknown) => void
  },
): () => void {
  const controller = new AbortController()
  let closed = false
  let reconnectTimer: number | undefined

  const connect = async (): Promise<void> => {
    if (closed) {
      return
    }
    try {
      const baseUrl = getApiBaseUrl()
      const url = `${baseUrl}/api/v1/workflows/${encodeURIComponent(id)}/events`
      const headers: Record<string, string> = {
        Accept: 'text/event-stream',
      }
      const token = getSessionToken()
      if (token) {
        headers.Authorization = `Bearer ${token}`
      }

      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      })
      if (!response.ok || !response.body) {
        throw new Error(`SSE connection failed with status ${response.status}`)
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      while (!closed) {
        const { done, value } = await reader.read()
        if (done) {
          break
        }
        buffer += decoder.decode(value, { stream: true })
        const chunks = buffer.split(/\r?\n\r?\n/)
        buffer = chunks.pop() ?? ''

        for (const chunk of chunks) {
          let eventName = ''
          const dataLines: string[] = []
          for (const rawLine of chunk.split(/\r?\n/)) {
            if (rawLine.startsWith('event:')) {
              eventName = rawLine.slice(6).trim()
            } else if (rawLine.startsWith('data:')) {
              dataLines.push(rawLine.slice(5).trim())
            }
          }
          if (dataLines.length === 0 || eventName === 'connected') {
            continue
          }
          try {
            const parsed = JSON.parse(dataLines.join('\n')) as WorkflowRunEvent
            if (parsed && parsed.runId && parsed.type) {
              handlers.onEvent(parsed)
            }
          } catch {
            // 忽略非 JSON 心跳或注释帧
          }
        }
      }
    } catch (error) {
      if (!closed) {
        handlers.onError?.(error)
      }
    }

    if (!closed) {
      reconnectTimer = window.setTimeout(() => {
        void connect()
      }, 2000)
    }
  }

  void connect()

  return () => {
    closed = true
    if (reconnectTimer !== undefined) {
      window.clearTimeout(reconnectTimer)
    }
    controller.abort()
  }
}
