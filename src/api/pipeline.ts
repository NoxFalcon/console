import { request } from './request'

/**
 * 流水线记录详情。
 */
export interface PipelineItem {
  id: string
  name: string
  description: string
  script: string
  createdAt: number
  updatedAt: number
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
