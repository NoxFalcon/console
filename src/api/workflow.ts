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

export interface WorkflowSummary {
  id: string
  name: string
  description: string | null
  updatedAt: number
}

export interface WorkflowDetail {
  id: string
  name: string
  description: string | null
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
}

export interface WorkflowNodeRun {
  nodeId: string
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
}

export interface WorkflowRunDetail {
  runId: string
  workflowId: string
  status: string
  error: string | null
  startedAt: number
  finishedAt: number | null
  nodes: WorkflowNodeRun[]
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
 * 查询指定工作流的运行记录列表。
 *
 * @param id 工作流唯一标识
 * @return 运行摘要列表
 */
export function listWorkflowRuns(id: string): Promise<WorkflowRunSummary[]> {
  return request<WorkflowRunSummary[]>({
    url: `/api/v1/workflows/${encodeURIComponent(id)}/runs`,
    method: 'GET',
  })
}

/**
 * 触发指定工作流运行。
 *
 * @param id 工作流唯一标识
 * @return 新建运行实例详情
 */
export function triggerWorkflowRun(id: string): Promise<WorkflowRunDetail> {
  return request<WorkflowRunDetail>({
    url: `/api/v1/workflows/${encodeURIComponent(id)}/runs`,
    method: 'POST',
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
