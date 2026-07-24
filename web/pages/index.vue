<script setup lang="ts">
// Trang gốc: đưa thẳng người dùng vào danh sách project.
// Nếu chưa đăng nhập, middleware 'auth' của trang /projects sẽ tự đẩy sang /login.
definePageMeta({ middleware: 'auth' })
await navigateTo('/projects', { replace: true })
</script>

<template>
  <div style="font-family: system-ui, sans-serif; padding: 40px; text-align: center; color: #666;">
    Đang chuyển hướng…
  </div>
</template>
