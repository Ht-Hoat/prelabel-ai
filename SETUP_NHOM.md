# Hướng dẫn cài đặt cho thành viên nhóm

Tài liệu này dành cho 2 bạn nhận dự án về máy. Làm theo đúng thứ tự.
Đọc kèm `docs/BAO_CAO_HOC_HIEU.md` để hiểu hệ thống trước khi chạy.

---

## 0. Cần cài sẵn trên máy (một lần)

| Phần mềm | Dùng cho | Link |
|---|---|---|
| **Git** | tải/đẩy code | https://git-scm.com/download/win |
| **Node.js 20+** | chạy `api/` (NestJS) và `web/` (Nuxt) | https://nodejs.org |
| **Python 3.10+** | chạy `ai/` (FastAPI) | https://python.org |
| **Docker Desktop** | chạy PostgreSQL + MinIO | https://docker.com/products/docker-desktop |

---

## 1. Tải code về

```bash
git clone <LINK_REPO_GITHUB>
cd prelabel-ai
```

> Thay `<LINK_REPO_GITHUB>` bằng link nhóm trưởng gửi.

---

## 2. Tạo các file .env (không có sẵn trong repo vì lý do bảo mật)

Mỗi service có 1 file `.env.example` — copy thành `.env`:

```bash
# Ở thư mục gốc prelabel-ai
copy .env.example .env
copy api\.env.example api\.env
copy web\.env.example web\.env
```

Với bản demo local, **giữ nguyên giá trị mặc định** trong các file này là chạy được.

---

## 3. Bật hạ tầng (PostgreSQL + MinIO) bằng Docker

```bash
docker-compose up -d postgres minio
```

Kiểm tra:
- MinIO console: http://localhost:9001 (user/pass: `minioadmin` / `minioadmin`)
- PostgreSQL chạy ở cổng 5432.

---

## 4. Chạy Backend (`api/`)

```bash
cd api
npm install
npx prisma generate          # sinh Prisma Client
npx prisma migrate dev --name init   # tạo bảng trong DB
npm run start:dev
```

- Backend chạy ở http://localhost:4000
- Tài liệu API (Swagger): http://localhost:4000/docs

---

## 5. Chạy AI Service (`ai/`)

```bash
cd ai
python -m venv .venv
.venv\Scripts\activate       # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- AI service chạy ở http://localhost:8000
- Tài liệu: http://localhost:8000/docs
- **Lần đầu** sẽ tự tải model `yolov8n.pt` và `FastSAM-s.pt` (cần mạng).
- Nếu chưa muốn tải model nặng, chạy chế độ mock:
  ```bash
  # PowerShell
  $env:AI_USE_MOCK = "1"
  uvicorn app.main:app --reload --port 8000
  ```

---

## 6. Chạy Frontend (`web/`)

```bash
cd web
npm install
npm run dev
```

- Mở trình duyệt: http://localhost:3000

---

## 7. Thử luồng đầy đủ

1. Vào http://localhost:3000 → đăng ký tài khoản → đăng nhập.
2. Tạo project → thêm vài nhãn (label) → upload ảnh.
3. Mở ảnh → vẽ box (phím `b`), vẽ polygon (phím `g`), click-to-segment SAM (phím `s`).
4. Bấm nút YOLO để auto-detect.
5. Mở **2 tab trình duyệt** cùng 1 ảnh → vẽ ở tab này, tab kia thấy ngay (realtime).
6. Về trang project → export YOLO / COCO → tải file ZIP.

---

## Quy tắc làm việc nhóm (quan trọng)

- **KHÔNG sửa code ngoài thư mục mình phụ trách** (xem phân công trong `docs/BAO_CAO_HOC_HIEU.md`):
  - Hoạt → `web/`
  - Mạnh → `api/`
  - Trí → `ai/`
- Mỗi tính năng mới = 1 nhánh git riêng:
  ```bash
  git checkout -b ten-tinh-nang
  # ... code ...
  git add .
  git commit -m "mo ta ngan"
  git push -u origin ten-tinh-nang
  ```
  Sau đó tạo Pull Request trên GitHub để cả nhóm review trước khi gộp vào `main`.
- **KHÔNG commit** file `.env`, `node_modules/`, file model `*.pt` (đã được `.gitignore` chặn sẵn).
- Nếu đổi contract API (`docs/API_CONTRACT.md`) → báo cả nhóm trước khi sửa.

---

## Gặp lỗi thường gặp

| Lỗi | Cách xử lý |
|---|---|
| `port already in use` | Có tiến trình khác chiếm cổng — đổi cổng hoặc tắt tiến trình cũ |
| Backend không kết nối DB | Kiểm tra `docker-compose up -d postgres` đã chạy chưa |
| AI tải model chậm/lỗi mạng | Chạy chế độ `AI_USE_MOCK=1` để demo không cần model |
| Ảnh không hiển thị | Kiểm tra MinIO đang chạy (http://localhost:9001) |
