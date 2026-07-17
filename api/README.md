# api/ — Backend lõi & Realtime (NestJS)

Người phụ trách: **Mạnh**. Stack: NestJS + TypeScript + Prisma + PostgreSQL(JSONB) + Passport-JWT + Socket.IO + AWS SDK v3 (MinIO).

## Chạy local (ngoài Docker)
```bash
cp .env.example .env          # sửa DATABASE_URL nếu cần
npm install
npx prisma generate
npx prisma migrate dev --name init   # cần Postgres đang chạy
npm run start:dev
```
- API: http://localhost:4000
- Swagger: http://localhost:4000/docs
- Health: http://localhost:4000/health

## Trạng thái M0
Mới có khung: `health` module + `PrismaService` + `schema.prisma` phản ánh `docs/DATA_MODEL.md`.

## Việc tiếp theo (M1+)
Auth (JWT) → Project/Image + upload MinIO (presigned) → Annotation CRUD (bbox+polygon) →
Export YOLO/COCO → Socket.IO Gateway (CÓ auth JWT). Xem `docs/API_CONTRACT.md`.

> Đọc repo gốc `the-final-be/` để HỌC ý tưởng (entity, service export, auto-label). KHÔNG sửa repo gốc.
