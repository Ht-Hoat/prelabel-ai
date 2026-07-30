import { ref } from 'vue'

// Đo thời gian (giây) gán nhãn một ảnh — phục vụ so "gán tay" vs "có AI" cho báo cáo.
// Cách dùng: const t = useLabelTimer(); t.start() khi mở ảnh; const s = t.stop() khi gán xong.
export function useLabelTimer() {
  const startAt = ref<number | null>(null)
  const seconds = ref(0)

  function start() {
    startAt.value = Date.now()
    seconds.value = 0
  }

  function stop(): number {
    if (startAt.value == null) return 0
    seconds.value = Math.round((Date.now() - startAt.value) / 100) / 10 // 1 chữ số thập phân
    startAt.value = null
    return seconds.value
  }

  return { seconds, start, stop }
}
