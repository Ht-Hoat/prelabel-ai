<script setup lang="ts">
// Danh sách project + tạo project mới.
import { ref, onMounted } from 'vue'
import { useApi } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'
import type { Project } from '~/types'

definePageMeta({ middleware: 'auth' })

const api = useApi()
const { user, logout } = useAuth()

const projects = ref<Project[]>([])
const loading = ref(false)
const newName = ref('')
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    projects.value = await api.get<Project[]>('/projects')
  }
  catch (e: any) {
    error.value = e?.data?.message || e?.message || 'Không tải được danh sách project'
  }
  finally {
    loading.value = false
  }
}

async function create() {
  if (!newName.value.trim()) return
  try {
    await api.post('/projects', { name: newName.value.trim() })
    newName.value = ''
    await load()
  }
  catch (e: any) {
    error.value = e?.data?.message || e?.message || 'Tạo project thất bại'
  }
}

onMounted(load)
</script>

<template>
  <main class="wrap">
    <header class="topbar">
      <h1>Dự án của tôi</h1>
      <div class="user">
        <span v-if="user">{{ user.fullName || user.email }}</span>
        <button class="ghost" @click="logout(); navigateTo('/login')">Đăng xuất</button>
      </div>
    </header>

    <section class="create">
      <input v-model="newName" placeholder="Tên project mới..." @keyup.enter="create">
      <button @click="create">Tạo project</button>
    </section>

    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="loading">Đang tải...</p>

    <ul v-else class="list">
      <li v-for="p in projects" :key="p.id">
        <NuxtLink :to="`/projects/${p.id}`">
          <strong>{{ p.name }}</strong>
          <span class="count">{{ p.imageCount ?? 0 }} ảnh</span>
        </NuxtLink>
      </li>
      <li v-if="!projects.length" class="empty">Chưa có project nào. Tạo một cái ở trên.</li>
    </ul>
  </main>
</template>

<style scoped>
.wrap { font-family: system-ui, sans-serif; max-width: 860px; margin: 32px auto; padding: 0 16px; }
.topbar { display: flex; justify-content: space-between; align-items: center; }
.user { display: flex; gap: 12px; align-items: center; color: #555; }
.create { display: flex; gap: 8px; margin: 20px 0; }
.create input { flex: 1; padding: 8px 12px; border: 1px solid #ccc; border-radius: 6px; }
button { padding: 8px 16px; border-radius: 6px; border: 1px solid #333; background: #333; color: #fff; cursor: pointer; }
button.ghost { background: transparent; color: #333; }
.list { list-style: none; padding: 0; display: grid; gap: 10px; }
.list a { display: flex; justify-content: space-between; padding: 16px; border: 1px solid #e0e0e0; border-radius: 8px; text-decoration: none; color: inherit; }
.list a:hover { border-color: #333; }
.count { color: #888; font-size: 14px; }
.empty { color: #999; padding: 16px; }
.error { color: #c00; }
</style>
