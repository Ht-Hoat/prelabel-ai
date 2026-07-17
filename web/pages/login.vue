<script setup lang="ts">
// Trang đăng nhập / đăng ký. Dùng chung 1 form, đổi chế độ bằng biến `mode`.
import { ref } from 'vue'
import { navigateTo } from '#imports'
import { useAuth } from '~/composables/useAuth'

const { login, register } = useAuth()

const mode = ref<'login' | 'register'>('login')
const email = ref('demo@prelabel.ai')
const password = ref('123456')
const fullName = ref('Người dùng Demo')
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  loading.value = true
  try {
    if (mode.value === 'login') await login(email.value, password.value)
    else await register(email.value, password.value, fullName.value)
    await navigateTo('/projects')
  }
  catch (err: any) {
    error.value = err?.data?.message || err?.message || 'Đăng nhập thất bại'
  }
  finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="wrap">
    <div class="card">
      <h1>PreLabel-AI</h1>
      <p class="sub">Nền tảng cộng tác gán nhãn ảnh</p>

      <div class="tabs">
        <button :class="{ active: mode === 'login' }" @click="mode = 'login'">Đăng nhập</button>
        <button :class="{ active: mode === 'register' }" @click="mode = 'register'">Đăng ký</button>
      </div>

      <form @submit.prevent="submit">
        <input v-if="mode === 'register'" v-model="fullName" placeholder="Họ tên" />
        <input v-model="email" type="email" placeholder="Email" required />
        <input v-model="password" type="password" placeholder="Mật khẩu" required />
        <button type="submit" :disabled="loading" class="primary">
          {{ loading ? 'Đang xử lý...' : (mode === 'login' ? 'Đăng nhập' : 'Đăng ký') }}
        </button>
      </form>

      <p v-if="error" class="error">{{ error }}</p>
    </div>
  </main>
</template>

<style scoped>
.wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #f3f4f6; font-family: system-ui, sans-serif; }
.card { background: #fff; padding: 32px; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,.08); width: 360px; }
h1 { margin: 0; font-size: 24px; }
.sub { color: #6b7280; margin: 4px 0 20px; font-size: 14px; }
.tabs { display: flex; gap: 8px; margin-bottom: 16px; }
.tabs button { flex: 1; padding: 8px; border: 1px solid #d1d5db; background: #fff; border-radius: 6px; cursor: pointer; }
.tabs button.active { background: #111827; color: #fff; border-color: #111827; }
form { display: flex; flex-direction: column; gap: 10px; }
input { padding: 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px; }
.primary { background: #2563eb; color: #fff; border: none; padding: 10px; border-radius: 6px; cursor: pointer; font-size: 14px; }
.primary:disabled { opacity: .6; }
.error { color: #dc2626; font-size: 13px; margin-top: 12px; }
</style>
