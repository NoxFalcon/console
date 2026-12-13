/**
 * 后端统一 HTTP 响应体结构，对应 OpenAPI ApiResponse 契约。
 */
export interface ApiResponse<T = null> {
  code: string
  message: string
  data: T | null
}

/**
 * 接口请求或业务校验失败时抛出的统一异常类型。
 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string

  /**
   * 构造接口异常实例。
   *
   * @param message 错误描述
   * @param status HTTP 状态码，网络异常时为 0
   * @param code 后端语义化错误码
   */
  constructor(message: string, status = 0, code = 'UNKNOWN_ERROR') {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}
