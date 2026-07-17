# web/ — Frontend (Nuxt 3)

Người phụ trách: **Hoạt** — Frontend & Smart Annotation Tool.

## Stack
Nuxt 3 + Vue 3 (Composition API) + Pinia + Konva.js + Socket.IO client.

## Chạy local (không Docker)
```bash
cd web
npm install
cp .env.example .env
npm run dev
# mở http://localhost:3000
```

## Chạy bằng Docker (cùng cả hệ thống)
Xem `../README.md` ở thư mục gốc: `docker compose up`.

## Trạng thái Milestone 0
- [x] Scaffold Nuxt 3 (`ssr: false` vì Konva cần chạy client-side).
- [x] Trang smoke-test `pages/index.vue` gọi `GET /health` của Backend.
- [ ] (M1) Canvas Konva vẽ bbox + polygon — Hoạt xây.

## Ghi chú quan trọng cho Hoạt
- **`ssr: false`**: Konva thao tác canvas/DOM nên không render phía server. Đây là lý do dùng SPA mode.
- **Toạ độ**: annotation luôn lưu theo **pixel ảnh gốc**, canvas chỉ scale khi hiển thị. Xem `../docs/DATA_MODEL.md`.
- **Hợp đồng API + WebSocket**: xem `../docs/API_CONTRACT.md` trước khi gọi backend.
- Học từ repo gốc (chỉ đọc): `the-final-fe/pages/projects/[id]/annotate/[batchId]/images/[image_id].vue`.
