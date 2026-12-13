const API_BASE_URL_KEY = 'noxfalcon.api.baseUrl'

/**
 * 规范化后端 API 基址，移除末尾多余斜杠；留空时返回空字符串以走同源相对路径。
 *
 * @param rawUrl 用户输入或存储的原始 URL
 * @return 规范化后的基址字符串
 */
export function normalizeApiBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    return ''
  }
  return trimmed.replace(/\/+$/, '')
}

/**
 * 读取本地保存的后端 API 基址。
 *
 * @return 已规范化的 API 基址；未配置或存储不可用时返回空字符串
 */
export function getApiBaseUrl(): string {
  try {
    const stored = window.localStorage.getItem(API_BASE_URL_KEY)
    return stored ? normalizeApiBaseUrl(stored) : ''
  } catch {
    return ''
  }
}

/**
 * 持久化后端 API 基址；传入空值时清除配置以回退默认同源代理。
 *
 * @param baseUrl 待保存的 API 基址
 * @return 无返回值
 */
export function setApiBaseUrl(baseUrl: string): void {
  const normalized = normalizeApiBaseUrl(baseUrl)
  if (normalized) {
    window.localStorage.setItem(API_BASE_URL_KEY, normalized)
  } else {
    window.localStorage.removeItem(API_BASE_URL_KEY)
  }
}
