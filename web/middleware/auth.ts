// Middleware bảo vệ route: chưa đăng nhập thì đẩy về /login.
// Áp dụng cho từng trang bằng: definePageMeta({ middleware: 'auth' }).
import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuth } from '~/composables/useAuth'

export default defineNuxtRouteMiddleware((to) => {
  const { isLoggedIn } = useAuth()
  if (!isLoggedIn.value && to.path !== '/login') {
    return navigateTo('/login')
  }
})
