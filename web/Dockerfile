# Frontend Nuxt 3 - Dockerfile (multi-stage)
# Stage 1: build ra bản .output
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install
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
