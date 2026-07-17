<script setup lang="ts">
// Trang kiểm tra kết nối cho Milestone 0.
// Mục đích: xác nhận Frontend gọi được Backend (NestJS) và AI service (qua Backend/hoặc trực tiếp).
// Đây KHÔNG phải giao diện thật - chỉ là "smoke test" để chứng minh 3 service nói chuyện được.
import { ref } from 'vue'
import { useRuntimeConfig } from '#imports'

const config = useRuntimeConfig()
const apiBaseUrl = config.public.apiBaseUrl

const apiStatus = ref('chưa kiểm tra')
const apiDetail = ref('')

async function checkApi() {
  apiStatus.value = 'đang kiểm tra...'
  apiDetail.value = ''
  try {
    // $fetch là HTTP client tích hợp sẵn của Nuxt (không cần axios).
    const res = await $fetch<{ status: string, service: string }>(`${apiBaseUrl}/health`)
    apiStatus.value = 'OK'
    apiDetail.value = JSON.stringify(res)
  }
  catch (err: any) {
    apiStatus.value = 'LỖI'
    apiDetail.value = err?.message || String(err)
  }
}
</script>

<template>
  <main style="font-family: system-ui, sans-serif; max-width: 720px; margin: 40px auto; padding: 0 16px;">
    <h1>PreLabel-AI — Frontend</h1>
    <p style="color: #666;">
      Nền tảng cộng tác ứng dụng AI để gán nhãn dữ liệu hình ảnh (NCKH CNTT-2026-01).
    </p>
    <p style="color: #666;">
      Đây là trang smoke-test của Milestone 0. Nhiệm vụ thật của Frontend do Hoạt xây trong các milestone sau.
    </p>

    <section style="margin-top: 24px; padding: 16px; border: 1px solid #ddd; border-radius: 8px;">
      <h2 style="margin-top: 0;">Kiểm tra kết nối Backend</h2>
      <p>API base URL: <code>{{ apiBaseUrl }}</code></p>
      <button
        style="padding: 8px 16px; cursor: pointer; border-radius: 6px; border: 1px solid #333; background: #333; color: #fff;"
        @click="checkApi"
      >
        Gọi GET /health
      </button>
      <p>Trạng thái: <strong>{{ apiStatus }}</strong></p>
      <pre v-if="apiDetail" style="background: #f5f5f5; padding: 8px; border-radius: 6px; overflow: auto;">{{ apiDetail }}</pre>
    </section>
  </main>
</template>
