// Quản lý phiên đăng nhập: lưu JWT + user vào cookie, cung cấp login/register/logout.
// Dùng useState của Nuxt để chia sẻ state giữa các component (reactive toàn app).
import { useRuntimeConfig, useState, useCookie } from '#imports'
import type { ApiEnvelope, User } from '~/types'

interface LoginResp { token: string, user: User }

export function useAuth() {
  const config = useRuntimeConfig()
  const base = config.public.apiBaseUrl

  // Cookie giữ token qua các lần reload (maxAge 7 ngày).
  const tokenCookie = useCookie<string | null>('pl_token', { maxAge: 60 * 60 * 24 * 7, sameSite: 'lax' })
  const token = useState<string | null>('auth_token', () => tokenCookie.value ?? null)
  const user = useState<User | null>('auth_user', () => null)

  async function login(email: string, password: string) {
    const res = await $fetch<ApiEnvelope<LoginResp>>(`${base}/auth/login`, {
      method: 'POST',
      body: { email, password },
    })
    token.value = res.data.token
    tokenCookie.value = res.data.token
    user.value = res.data.user
    return res.data.user
  }

  async function register(email: string, password: string, fullName: string) {
    await $fetch<ApiEnvelope<User>>(`${base}/auth/register`, {
      method: 'POST',
      body: { email, password, fullName },
    })
    // Đăng ký xong đăng nhập luôn cho tiện demo.
    return login(email, password)
  }

  function logout() {
    token.value = null
    tokenCookie.value = null
    user.value = null
  }

  const isLoggedIn = computed(() => !!token.value)

  return { token, user, isLoggedIn, login, register, logout }
}
