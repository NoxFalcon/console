import axios, {
  type AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import { i18n } from '../i18n'
import { clearSession, getSessionToken } from '../utils/authStorage'
import { getApiBaseUrl, normalizeApiBaseUrl } from '../utils/endpoint'
import { ApiError, type ApiResponse } from './types'

declare module 'axios' {
  export interface AxiosRequestConfig {
    skipAuth?: boolean
  }
}

const httpClient = axios.create({
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

/**
 * 请求拦截器：动态解析后端基址、同步界面语言请求头，并按需注入 Bearer 会话令牌。
 *
 * @param config Axios 内部请求配置
 * @return 处理后的请求配置
 */
function handleRequestConfig(config: InternalAxiosRequestConfig): InternalAxiosRequestConfig {
  config.baseURL =
    config.baseURL !== undefined ? normalizeApiBaseUrl(config.baseURL) : getApiBaseUrl()

  if (!config.headers['Accept-Language']) {
    config.headers['Accept-Language'] = i18n.global.locale.value
  }

  if (!config.skipAuth) {
    const token = getSessionToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }

  return config
}

/**
 * 响应拦截器：校验后端响应格式与业务语义码（OK）。
 *
 * @param response Axios 原始响应对象
 * @return 校验通过后的响应对象
 */
function handleResponseSuccess(
  response: AxiosResponse<ApiResponse<unknown>>,
): AxiosResponse<ApiResponse<unknown>> {
  const payload = response.data
  if (!payload || typeof payload !== 'object' || !('code' in payload)) {
    throw new ApiError(
      `Unexpected response format (HTTP ${response.status})`,
      response.status,
      'INVALID_RESPONSE',
    )
  }

  if (payload.code !== 'OK') {
    throw new ApiError(
      payload.message || `Request failed with code ${payload.code}`,
      response.status,
      payload.code,
    )
  }

  return response
}

/**
 * 错误拦截器：统一处理 401 会话失效与网络/HTTP 异常。
 *
 * @param error Axios 错误对象
 * @return 拒绝态 Promise，携带标准化 ApiError
 */
function handleResponseError(error: AxiosError<ApiResponse<unknown>>): Promise<never> {
  if (error instanceof ApiError) {
    return Promise.reject(error)
  }

  const status = error.response?.status ?? 0
  if (status === 401) {
    clearSession()
  }

  const payload = error.response?.data
  const message =
    payload?.message || error.message || `Request failed with status ${status || 'unknown'}`
  const code = payload?.code || (status === 0 ? 'NETWORK_ERROR' : 'HTTP_ERROR')

  return Promise.reject(new ApiError(message, status, code))
}

httpClient.interceptors.request.use(handleRequestConfig)
httpClient.interceptors.response.use(handleResponseSuccess, handleResponseError)

/**
 * 发送类型化 HTTP 请求并返回解包后的业务数据。
 *
 * @param config Axios 请求配置
 * @return 后端 ApiResponse 中的 data 字段
 */
export async function request<T = null>(config: AxiosRequestConfig): Promise<T> {
  const response = await httpClient.request<ApiResponse<T>>(config)
  return response.data.data as T
}
