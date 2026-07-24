# Frontend Nuxt 3 - Dockerfile (multi-stage)
# Stage 1: build ra bản .output
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Mạng chậm: cho npm tự thử lại nhiều lần + timeout dài để không đứt giữa chừng.
# Dùng "npm ci" (cài đúng theo package-lock.json) -> tất định, tránh bug arborist
# "Cannot read properties of null (reading 'edgesOut')" khi giải phụ thuộc từ đầu.
RUN npm config set fetch-retries 10 \
 && npm config set fetch-retry-mintimeout 20000 \
 && npm config set fetch-retry-maxtimeout 180000 \
 && npm config set fetch-timeout 600000 \
 && npm ci
COPY . .
RUN npm run build

# Stage 2: chạy server Nitro đã build (nhẹ hơn)
FROM node:20-alpine AS runtime
WORKDIR /app
COPY --from=build /app/.output ./.output
ENV PORT=3000
ENV HOST=0.0.0.0
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
