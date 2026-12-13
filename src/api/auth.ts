import { request } from './request'

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  expiresAt: number
}

export interface CurrentUserResponse {
  username: string
}

export interface UpdateCredentialsRequest {
  currentPassword: string
  newUsername?: string | null
  newPassword?: string | null
}

/**
 * 调用后端登录接口校验凭据并签发 Bearer 会话令牌。
 *
 * @param data 用户名与密码
 * @param baseURL 可选的动态后端基址
 * @return 会话令牌与过期时间戳
 */
export function login(data: LoginRequest, baseURL?: string): Promise<LoginResponse> {
  return request<LoginResponse>({
    url: '/api/v1/auth/login',
    method: 'POST',
    data,
    baseURL,
    skipAuth: true,
  })
}

/**
 * 校验当前 Bearer 会话令牌并获取当前登录用户名。
 *
 * @return 当前登录用户信息
 */
export function getCurrentUser(): Promise<CurrentUserResponse> {
  return request<CurrentUserResponse>({
    url: '/api/v1/auth/me',
    method: 'GET',
  })
}

/**
 * 吊销当前 Bearer 会话令牌。
 *
 * @return 无业务数据返回
 */
export function logout(): Promise<null> {
  return request<null>({
    url: '/api/v1/auth/logout',
    method: 'POST',
  })
}

/**
 * 校验当前密码后按需更新用户名或密码，并使所有既有会话失效。
 *
 * @param data 当前密码及可选的新用户名/新密码
 * @return 无业务数据返回
 */
export function updateCredentials(data: UpdateCredentialsRequest): Promise<null> {
  return request<null>({
    url: '/api/v1/auth/credentials',
    method: 'PATCH',
    data,
  })
}
