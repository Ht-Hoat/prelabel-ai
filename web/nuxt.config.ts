// Nuxt 3 config - PreLabel-AI Frontend
// Ghi chú cho Hoạt:
// - ssr: false => chạy như SPA. Cần thiết vì Konva.js thao tác trực tiếp DOM/canvas,
//   không chạy được ở phía server. Đây là điểm khác biệt quan trọng với web thường.
// - runtimeConfig.public => biến môi trường lộ ra client, cấu hình qua file .env.
export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  ssr: false,
  devtools: { enabled: true },

  modules: ['@pinia/nuxt'],

  runtimeConfig: {
    public: {
      // URL của Backend NestJS (REST). Đổi trong .env: NUXT_PUBLIC_API_BASE_URL
      apiBaseUrl: process.env.NUXT_PUBLIC_API_BASE_URL || 'http://localhost:4000',
      // URL Socket.IO (thường trùng host với API)
      wsBaseUrl: process.env.NUXT_PUBLIC_WS_BASE_URL || 'http://localhost:4000',
    },
  },

  app: {
    head: {
      title: 'PreLabel-AI',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    },
  },
})
