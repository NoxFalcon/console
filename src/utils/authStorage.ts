const SESSION_TOKEN_KEY = 'noxfalcon.auth.token'

/**
 * 读取本地存储的 Bearer 会话令牌。
 *
 * @return 非空会话令牌；未登录或存储不可用时返回 null
 */
export function getSessionToken(): string | null {
  try {
    const token = window.localStorage.getItem(SESSION_TOKEN_KEY)
    return token && token.trim().length > 0 ? token : null
  } catch {
    return null
  }
}

/**
 * 保存登录签发的会话令牌；令牌采用服务端 30 分钟滑动过期策略，由 401 响应负责失效清理。
 *
 * @param token Bearer 会话令牌
 * @return 无返回值
 */
export function setSession(token: string): void {
  window.localStorage.setItem(SESSION_TOKEN_KEY, token)
}

/**
 * 清除本地保存的会话令牌。
 *
 * @return 无返回值
 */
export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_TOKEN_KEY)
  } catch {
    // 忽略受限环境下的存储清理异常
  }
}

/**
 * 判断本地是否存在有效会话令牌。
 *
 * @return 存在非空令牌返回 true，否则返回 false
 */
export function hasValidSession(): boolean {
  return getSessionToken() !== null
}
