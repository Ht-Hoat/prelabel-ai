# PreLabel-AI — Nền tảng cộng tác ứng dụng AI để gán nhãn dữ liệu hình ảnh

> Đề tài NCKH sinh viên **CNTT-2026-01**. Dự án MỚI, được xây dựng lại (không sửa đồ án gốc của anh Nguyễn Văn Luận — repo gốc chỉ dùng để học và đối chiếu).

---

## 1. Đây là gì

Một web cho phép nhiều người **cùng gán nhãn ảnh** (bounding box + polygon), có **AI gợi ý nhãn** (YOLOv8 phát hiện vật thể, SAM phân đoạn theo click), và **cộng tác thời gian thực** (thấy nhau vẽ). Cuối cùng **export** dataset ra định dạng YOLO / COCO để huấn luyện model.

Đây là bản làm lại từ ý tưởng đồ án tốt nghiệp của anh Nguyễn Văn Luận, phát triển thêm 3 trụ cột: **Polygon/Smart Annotation**, **AI mạnh hơn (SAM)**, **Cộng tác realtime**.

## 2. Kiến trúc — 3 service = 3 thành viên

```
                    ┌─────────────────┐
   Trình duyệt ───► │  web  (Nuxt 3)  │  ◄── Hoạt: Frontend & công cụ gán nhãn
                    │   :3000         │
                    └───────┬─────────┘
                            │ REST + Socket.IO
                            ▼
                    ┌─────────────────┐        ┌──────────────────┐
                    │  api  (NestJS)  │ ─REST─► │  ai  (FastAPI)   │ ◄── Trí: YOLO + SAM
   Mạnh: ──────────►│   :4000         │        │   :8000          │
   Backend & Realtime└──┬──────────┬──┘        └──────────────────┘
                        │          │
                  ┌─────▼───┐  ┌───▼──────┐
                  │ postgres│  │  minio   │  (ảnh, S3-compatible)
                  │  :5432  │  │  :9000   │
                  └─────────┘  └──────────┘
```

| Thư mục | Người | Stack | Cổng |
|---|---|---|---|
| `web/` | **Hoạt** | Nuxt 3 + Vue 3 + Konva.js + Pinia + Socket.IO client | 3000 |
| `api/` | **Mạnh** | NestJS + Prisma + PostgreSQL + Socket.IO + MinIO (AWS SDK v3) | 4000 |
| `ai/`  | **Trí**  | FastAPI + YOLOv8 + SAM + OpenCV | 8000 |
| `postgres` | (hạ tầng) | PostgreSQL 17 | 5432 |
| `minio` | (hạ tầng) | MinIO (S3-compatible) | 9000 / 9001 (console) |

## 3. Tài liệu bắt buộc đọc trước khi code

- **`docs/API_CONTRACT.md`** — hợp đồng REST + WebSocket + AI API. Đây là mặt tiếp xúc giữa 3 người. **Không tự đổi contract nếu chưa thống nhất cả nhóm.**
- **`docs/DATA_MODEL.md`** — schema database + format JSONB cho annotation (bbox/polygon).

> Nguyên tắc vàng: 3 service chỉ giao tiếp qua contract. Khi contract cố định, mỗi người code + test độc lập bằng dữ liệu mock, không phải chờ nhau.

## 4. Chạy toàn hệ thống (Docker)

Yêu cầu: Docker Desktop.

```powershell
# 1. Tạo file .env từ mẫu (điền mật khẩu tùy ý cho môi trường học tập)
Copy-Item .env.example .env

# 2. Bật toàn bộ
docker compose up -d --build

# 3. Kiểm tra
docker compose ps
```

Truy cập:
- Frontend: http://localhost:3000
- Backend Swagger: http://localhost:4000/docs
- AI Swagger: http://localhost:8000/docs
- MinIO Console: http://localhost:9001

Tắt: `docker compose down` (thêm `-v` để xóa cả dữ liệu DB/ảnh).

## 5. Chạy từng service khi phát triển (không cần Docker cho service mình sửa)

Mỗi người thường chỉ cần bật hạ tầng chung (`postgres`, `minio`) + service của mình chạy local để hot-reload nhanh:

```powershell
# Hạ tầng chung
docker compose up -d postgres minio

# Trí — AI
cd ai;  python -m venv .venv; .\.venv\Scripts\Activate.ps1; pip install -r requirements.txt; uvicorn app.main:app --reload --port 8000

# Mạnh — Backend
cd api; npm install; npm run start:dev

# Hoạt — Frontend
cd web; npm install; npm run dev
```

Chi tiết trong `README.md` của từng thư mục con.

## 6. Lộ trình (Milestone)

| Milestone | Mục tiêu | Người chính |
|---|---|---|
| **M0** ✅ | Dựng khung 3 service + chốt contract, `docker compose up` xanh | Cả nhóm (Lead dựng) |
| **M1** | Polygon end-to-end: vẽ → lưu → export segmentation | Hoạt + Mạnh |
| **M2** | AI thật (SAM): click vật thể → polygon tự động | Trí + Hoạt |
| **M3** | Cộng tác realtime: 2 người cùng 1 ảnh thấy nhau | Mạnh + Hoạt |
| **M4** | Demo hoàn chỉnh + thu số liệu (thủ công vs SAM) | Cả nhóm |

Mỗi tính năng = 1 nhánh Git + 1 Pull Request được Technical Lead review. Cuối mỗi milestone luôn có bản demo chạy được.

## 7. Kỷ luật làm việc

1. Không đụng vào thư mục đồ án gốc (`../Nguyễn_Văn_Luận_0195266/`).
2. Mỗi người chỉ tạo/sửa file trong thư mục service của mình (`web/`, `api/`, hoặc `ai/`).
3. Thay đổi contract (`docs/`) hoặc `docker-compose.yml` phải báo Technical Lead.
4. Trước khi tạo/sửa file lớn: đề xuất → chờ duyệt → mới code.
