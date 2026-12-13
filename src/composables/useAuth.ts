import { ref } from 'vue'
import { getCurrentUser, login, logout } from '../api/auth'
import { ApiError } from '../api/types'
import { clearSession, hasValidSession, setSession } from '../utils/authStorage'
import { setApiBaseUrl } from '../utils/endpoint'

export interface SignInParams {
  apiBaseUrl: string
  username: string
  password: string
}

// 共享内存态会话缓存，避免路由切换时重复请求 /api/v1/auth/me
const currentUsername = ref<string | null>(null)
const sessionVerified = ref(false)

/**
 * 重置内存中的当前用户信息与校验标记。
 *
 * @return 无返回值
 */
export function resetAuthState(): void {
  currentUsername.value = null
  sessionVerified.value = false
}

/**
 * 通过 /api/v1/auth/me 校验本地会话令牌是否依然有效。
 *
 * @return 会话有效返回 true，失效或未登录返回 false
 */
export async function verifySession(): Promise<boolean> {
  if (!hasValidSession()) {
    resetAuthState()
    return false
  }

  if (sessionVerified.value && currentUsername.value) {
    return true
  }

  try {
    const user = await getCurrentUser()
    currentUsername.value = user.username
    sessionVerified.value = true
    return true
  } catch {
    resetAuthState()
    return false
  }
}

/**
 * 提供登录、退出与当前用户状态的认证流程封装。
 *
 * @return 认证状态（loading、errorMessage、currentUsername）与操作方法
 */
export function useAuth() {
  const loading = ref(false)
  const errorMessage = ref('')

  /**
   * 提交登录凭据至指定后端实例，成功后持久化端点配置与会话令牌。
   *
   * @param params 包含后端基址、用户名与密码的登录参数
   * @return 登录成功返回 true，失败返回 false
   */
  async function signIn(params: SignInParams): Promise<boolean> {
    loading.value = true
    errorMessage.value = ''

    try {
      const response = await login(
        {
          username: params.username,
          password: params.password,
        },
        params.apiBaseUrl,
      )
      setApiBaseUrl(params.apiBaseUrl)
      setSession(response.token)
      currentUsername.value = params.username
      sessionVerified.value = true
      return true
    } catch (error) {
      if (error instanceof ApiError) {
        errorMessage.value = error.message
      } else if (error instanceof Error) {
        errorMessage.value = error.message
      } else {
        errorMessage.value = 'Login request failed'
      }
      return false
    } finally {
      loading.value = false
    }
  }

  /**
   * 吊销服务端会话令牌并清理本地认证状态。
   *
   * @return 无返回值
   */
  async function signOut(): Promise<void> {
    try {
      await logout()
    } catch {
      // 服务端令牌已失效或网络异常时仍确保本地会话被清理
    } finally {
      clearSession()
      resetAuthState()
    }
  }

  return {
    loading,
    errorMessage,
    currentUsername,
    signIn,
    signOut,
  }
}
