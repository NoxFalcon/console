import { request } from './request'

export interface DeviceSummary {
  id: string
  name: string
  online: boolean
  os: string | null
  arch: string | null
  agentVersion: string | null
  lastSeenAt: number | null
}

export interface DeviceDetail {
  id: string
  name: string
  online: boolean
  registeredAt: number
  os: string | null
  arch: string | null
  agentVersion: string | null
  lastSeenAt: number | null
}

export interface EnrollmentToken {
  token: string
  expiresAt: number
}

export interface DeviceTaskSummary {
  taskId: string
  action: string
  script: string
  status: string
  exitCode: number | null
  error: string | null
  createdAt: number
  finishedAt: number | null
}

/**
 * 查询已注册设备列表（按注册时间倒序）。
 *
 * @return 设备摘要列表
 */
export function listDevices(): Promise<DeviceSummary[]> {
  return request<DeviceSummary[]>({
    url: '/api/v1/devices',
    method: 'GET',
  })
}

/**
 * 按设备唯一标识查询设备详情。
 *
 * @param id 设备唯一标识（Base64URL 无填充 Ed25519 公钥）
 * @return 设备详情对象
 */
export function getDevice(id: string): Promise<DeviceDetail> {
  return request<DeviceDetail>({
    url: `/api/v1/devices/${encodeURIComponent(id)}`,
    method: 'GET',
  })
}

/**
 * 查询指定设备最近执行的任务记录列表。
 *
 * @param id 设备唯一标识（Base64URL 无填充 Ed25519 公钥）
 * @param limit 返回条数上限
 * @return 设备任务摘要列表
 */
export function listDeviceTasks(id: string, limit = 20): Promise<DeviceTaskSummary[]> {
  return request<DeviceTaskSummary[]>({
    url: `/api/v1/devices/${encodeURIComponent(id)}/tasks`,
    method: 'GET',
    params: { limit },
  })
}

/**
 * 更新已注册设备的显示名称。
 *
 * @param id 设备唯一标识（Base64URL 无填充 Ed25519 公钥）
 * @param name 新的设备显示名称
 * @return 更新后的设备详情对象
 */
export function renameDevice(id: string, name: string): Promise<DeviceDetail> {
  return request<DeviceDetail>({
    url: `/api/v1/devices/${encodeURIComponent(id)}`,
    method: 'PATCH',
    data: { name },
  })
}

/**
 * 按设备唯一标识移除已注册设备。
 *
 * @param id 设备唯一标识（Base64URL 无填充 Ed25519 公钥）
 * @return 无业务数据返回
 */
export function deleteDevice(id: string): Promise<null> {
  return request<null>({
    url: `/api/v1/devices/${encodeURIComponent(id)}`,
    method: 'DELETE',
  })
}

/**
 * 签发短期有效的一次性设备注册码，供 talon 兑换设备凭证。
 *
 * @return 一次性注册码与过期时间
 */
export function createEnrollmentToken(): Promise<EnrollmentToken> {
  return request<EnrollmentToken>({
    url: '/api/v1/devices/tokens',
    method: 'POST',
  })
}
