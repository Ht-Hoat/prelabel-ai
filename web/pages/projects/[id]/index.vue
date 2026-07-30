<script setup lang="ts">
// Chi tiết project: quản lý nhãn (label), upload ảnh (luồng presigned MinIO), lưới ảnh -> mở canvas.
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useApi } from '~/composables/useApi'
import type { Label, ProjectImage } from '~/types'

definePageMeta({ middleware: 'auth' })

const route = useRoute()
const projectId = Number(route.params.id)
const api = useApi()

const projectName = ref('')
const labels = ref<Label[]>([])
const images = ref<ProjectImage[]>([])
const error = ref('')

// --- Label ---
const newLabel = ref('')
const newColor = ref('#22C55E')

async function loadProject() {
  const p = await api.get<{ id: number, name: string, labels: Label[] }>(`/projects/${projectId}`)
  projectName.value = p.name
  labels.value = p.labels || []
}

async function loadImages() {
  images.value = await api.get<ProjectImage[]>(`/projects/${projectId}/images`)
}

async function addLabel() {
  if (!newLabel.value.trim()) return
  await api.post(`/projects/${projectId}/labels`, { name: newLabel.value.trim(), colorHex: newColor.value })
  newLabel.value = ''
  await loadProject()
}

// --- Upload ảnh: xin presigned URL -> PUT thẳng lên MinIO -> báo complete ---
const uploading = ref(false)

async function onFiles(e: Event) {
  const files = (e.target as HTMLInputElement).files
  if (!files || !files.length) return
  uploading.value = true
  error.value = ''
  try {
    for (const file of Array.from(files)) {
      // 1) xin URL
      const { uploadUrl, objKey } = await api.post<{ uploadUrl: string, objKey: string }>(
        `/projects/${projectId}/images/upload-url`,
        { fileName: file.name, contentType: file.type || 'image/jpeg' },
      )
      // 2) PUT thẳng lên MinIO (không qua backend)
      await fetch(uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'image/jpeg' } })
      // 3) đọc kích thước ảnh để lưu (cần cho export toạ độ chuẩn hoá)
      const dim = await readImageSize(file)
      // 4) báo complete
      await api.post(`/projects/${projectId}/images/complete`, { objKey, width: dim.width, height: dim.height })
    }
    await loadImages()
  }
  catch (e: any) {
    error.value = e?.data?.message || e?.message || 'Upload thất bại'
  }
  finally {
    uploading.value = false
  }
}

function readImageSize(file: File): Promise<{ width: number, height: number }> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve({ width: 0, height: 0 })
    img.src = URL.createObjectURL(file)
  })
}

// --- Gán nhãn tự động CẢ PROJECT: client gọi lặp endpoint /auto-detect có sẵn ---
const autoLabeling = ref(false)
const autoLabelStatus = ref('')

async function autoLabelAll() {
  if (!images.value.length) { autoLabelStatus.value = 'Chưa có ảnh.'; return }
  autoLabeling.value = true
  let done = 0
  let total = 0
  try {
    for (const img of images.value) {
      try {
        const created = await api.post<any[]>(`/images/${img.id}/auto-detect`, { confidence: 0.4 })
        total += Array.isArray(created) ? created.length : 0
      }
      catch { /* ảnh lỗi thì bỏ qua, chạy tiếp */ }
      done++
      autoLabelStatus.value = `Đang gán: ${done}/${images.value.length} ảnh — ${total} nhãn...`
    }
    autoLabelStatus.value = `Xong: ${total} nhãn AI trên ${done} ảnh.`
    await loadImages()
  }
  finally {
    autoLabeling.value = false
  }
}

onMounted(async () => {
  try {
    await Promise.all([loadProject(), loadImages()])
  }
  catch (e: any) {
    error.value = e?.data?.message || e?.message || 'Không tải được project'
  }
})
</script>

<template>
  <main class="wrap">
    <NuxtLink to="/projects" class="back">← Danh sách project</NuxtLink>
    <h1>{{ projectName }}</h1>
    <p v-if="error" class="error">{{ error }}</p>

    <section class="panel">
      <h2>Nhãn (labels)</h2>
      <div class="labels">
        <span v-for="l in labels" :key="l.id" class="chip" :style="{ background: l.colorHex }">{{ l.name }}</span>
        <span v-if="!labels.length" class="muted">Chưa có nhãn nào.</span>
      </div>
      <div class="row">
        <input v-model="newLabel" placeholder="Tên nhãn (vd: car)" @keyup.enter="addLabel">
        <input v-model="newColor" type="color">
        <button @click="addLabel">Thêm nhãn</button>
      </div>
    </section>

    <section class="panel">
      <h2>Ảnh</h2>
      <label class="upload">
        <input type="file" accept="image/*" multiple hidden @change="onFiles">
        <span>{{ uploading ? 'Đang upload...' : '+ Tải ảnh lên' }}</span>
      </label>

      <button class="autolabel" :disabled="autoLabeling" @click="autoLabelAll">
        {{ autoLabeling ? 'Đang gán nhãn...' : '🤖 Gán nhãn cả project (YOLO)' }}
      </button>
      <p v-if="autoLabelStatus" class="muted">{{ autoLabelStatus }}</p>

      <div class="grid">
        <NuxtLink
          v-for="img in images"
          :key="img.id"
          :to="`/projects/${projectId}/annotate/${img.id}`"
          class="card"
        >
          <img :src="img.url" :alt="`image-${img.id}`">
          <span class="status">{{ img.status }}</span>
        </NuxtLink>
        <p v-if="!images.length" class="muted">Chưa có ảnh. Tải lên để bắt đầu gán nhãn.</p>
      </div>
    </section>
  </main>
</template>

<style scoped>
.wrap { font-family: system-ui, sans-serif; max-width: 1000px; margin: 24px auto; padding: 0 16px; }
.back { color: #666; text-decoration: none; font-size: 14px; }
.panel { margin-top: 20px; padding: 16px; border: 1px solid #e0e0e0; border-radius: 8px; }
.panel h2 { margin-top: 0; font-size: 16px; }
.labels { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.chip { padding: 4px 12px; border-radius: 999px; color: #fff; font-size: 13px; }
.row { display: flex; gap: 8px; }
.row input[type=text], .row input:not([type]) { flex: 1; padding: 8px 12px; border: 1px solid #ccc; border-radius: 6px; }
button { padding: 8px 16px; border-radius: 6px; border: 1px solid #333; background: #333; color: #fff; cursor: pointer; }
.upload { display: inline-block; padding: 10px 18px; border: 1px dashed #333; border-radius: 8px; cursor: pointer; margin-bottom: 16px; }
.autolabel { display: inline-block; margin: 0 0 12px 12px; background: #0a7a55; border-color: #0a7a55; }
.autolabel:disabled { opacity: .6; cursor: default; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; }
.card { position: relative; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; text-decoration: none; }
.card img { width: 100%; height: 120px; object-fit: cover; display: block; }
.status { position: absolute; bottom: 0; left: 0; right: 0; background: rgba(0,0,0,.6); color: #fff; font-size: 11px; padding: 2px 6px; }
.muted { color: #999; }
.error { color: #c00; }
</style>
