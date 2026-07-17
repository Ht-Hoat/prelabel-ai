// Wrapper gọi REST tới Backend NestJS.
// - Tự gắn Authorization: Bearer <token> (đọc từ useAuth).
// - Tự bóc khung { code, message, data } theo API_CONTRACT mục 0 -> trả thẳng `data`.
//   Nếu code >= 400 thì ném lỗi kèm message của backend.
import { useRuntimeConfig } from '#imports'
import type { ApiEnvelope } from '~/types'
import { useAuth } from './useAuth'

export function useApi() {
  const config = useRuntimeConfig()
  const base = config.public.apiBaseUrl
  const { token } = useAuth()

  async function request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: any,
  ): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (token.value) headers.Authorization = `Bearer ${token.value}`

    const res = await $fetch<ApiEnvelope<T>>(`${base}${path}`, {
      method,
      headers,
      body,
      // $fetch tự parse JSON; giữ nguyên lỗi HTTP để bắt ở catch.
    })
    // Backend luôn bọc { code, message, data }.
    if (res && typeof res === 'object' && 'data' in res) return res.data as T
    return res as unknown as T
  }

  return {
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: any) => request<T>('POST', path, body),
    put: <T>(path: string, body?: any) => request<T>('PUT', path, body),
    del: <T>(path: string) => request<T>('DELETE', path),
  }
}
