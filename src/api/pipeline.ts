import { request } from './request'

/**
 * 流水线记录详情。
 */
export interface PipelineItem {
  id: string
  name: string
  description: string
  script: string
  nameLocked?: boolean
  descriptionLocked?: boolean
  triggers?: string[]
  createdAt: number
  updatedAt: number
}

/**
 * 创建或更新流水线的请求载荷。
 */
export interface SavePipelinePayload {
  name: string
  description: string
  script: string
}

/**
 * 流水线 DSL 语法补全项。
 */
export interface PipelineDslCompletion {
  label: string
  kind: string
  scope: string
  detail: string
  documentation: string
  insertText: string
}

/**
 * 按最后更新时间倒序查询全部流水线列表。
 *
 * @return 流水线列表数组
 */
export async function listPipelines(): Promise<PipelineItem[]> {
  return request<PipelineItem[]>({
    url: '/api/v1/pipelines',
    method: 'GET',
  })
}

/**
 * 按流水线 ID 查询单条流水线详情。
 *
 * @param id 流水线唯一标识
 * @return 流水线详情对象
 */
export async function getPipeline(id: string): Promise<PipelineItem> {
  return request<PipelineItem>({
    url: `/api/v1/pipelines/${encodeURIComponent(id)}`,
    method: 'GET',
  })
}

/**
 * 创建新的流水线记录（后端同步执行 Groovy/DSL 校验）。
 *
 * @param payload 流水线保存请求体
 * @return 新建后的流水线详情
 */
export async function createPipeline(payload: SavePipelinePayload): Promise<PipelineItem> {
  return request<PipelineItem>({
    url: '/api/v1/pipelines',
    method: 'POST',
    data: payload,
  })
}

/**
 * 按流水线 ID 更新名称、描述与脚本（后端同步执行 Groovy/DSL 校验）。
 *
 * @param id 流水线唯一标识
 * @param payload 流水线保存请求体
 * @return 更新后的流水线详情
 */
export async function updatePipeline(
  id: string,
  payload: SavePipelinePayload,
): Promise<PipelineItem> {
  return request<PipelineItem>({
    url: `/api/v1/pipelines/${encodeURIComponent(id)}`,
    method: 'PUT',
    data: payload,
  })
}

/**
 * 按流水线 ID 删除指定流水线。
 *
 * @param id 流水线唯一标识
 * @return 删除完成 Promise
 */
export async function deletePipeline(id: string): Promise<void> {
  await request<void>({
    url: `/api/v1/pipelines/${encodeURIComponent(id)}`,
    method: 'DELETE',
  })
}

/**
 * 获取后端当前支持的流水线 DSL 语法补全元信息列表。
 *
 * @return 语法补全项数组
 */
export async function listPipelineCompletions(): Promise<PipelineDslCompletion[]> {
  return request<PipelineDslCompletion[]>({
    url: '/api/v1/pipelines/completions',
    method: 'GET',
  })
}
