# Backend NestJS — build + run
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
# Mạng chậm: cho npm tự thử lại nhiều lần + timeout dài để không đứt giữa chừng.
# Dùng "npm ci" (cài đúng theo package-lock.json) -> tất định, tránh bug arborist.
RUN npm config set fetch-retries 10 \
 && npm config set fetch-retry-mintimeout 20000 \
 && npm config set fetch-retry-maxtimeout 180000 \
 && npm config set fetch-timeout 600000 \
 && npm ci
COPY . .
RUN npx prisma generate && npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY package*.json ./
EXPOSE 4000
# db push: đồng bộ thẳng schema.prisma -> DB (tạo bảng) mà không cần file migration.
# Phù hợp giai đoạn demo. Sau này khi cần lịch sử schema thì chuyển sang "migrate deploy".
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/main.js"]
