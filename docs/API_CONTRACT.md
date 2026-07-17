# API CONTRACT — prelabel-ai

> **Đây là "hiến pháp" tích hợp của nhóm.** Ba service code song song dựa trên bản này.
> Ai muốn đổi contract phải báo Technical Lead + cập nhật file này TRƯỚC khi sửa code.
>
> - **Backend (Mạnh)** là bên *cung cấp* REST + WebSocket, và là bên *gọi* AI API.
> - **Frontend (Hoạt)** là bên *gọi* REST + *client* WebSocket.
> - **AI (Trí)** là bên *cung cấp* AI API.
>
> Khi contract đã chốt, mỗi người có thể tự mock phần của người khác để làm độc lập.

---

## 0. Quy ước chung

- Base URL Backend: `http://localhost:4000` (FE đọc qua `NUXT_PUBLIC_API_BASE_URL`).
- Base URL AI: `http://localhost:8000` (BE đọc qua `AI_SERVICE_URL`).
- Mọi response JSON theo khung thống nhất:
```json
{ "code": 200, "message": "OK", "data": { } }
```
  - `code`: 200 (OK), 201 (created), 400/401/403/404/500 (lỗi). **Dùng đúng mã HTTP, không dùng code=0.**
  - Lỗi: `{ "code": 400, "message": "mô tả lỗi", "data": null }`.
- Auth: header `Authorization: Bearer <JWT>` cho mọi endpoint trừ `/auth/register`, `/auth/login`, `/health`.

---

## 1. REST API (Backend cung cấp — Frontend gọi)

### 1.1. Auth
| Method | Path | Body | Trả về `data` |
|---|---|---|---|
| POST | `/auth/register` | `{ email, password, fullName }` | `{ id, email, fullName }` |
| POST | `/auth/login` | `{ email, password }` | `{ token, user:{id,email,fullName} }` |
| GET | `/auth/me` | — | `{ id, email, fullName }` |

### 1.2. Project
| Method | Path | Body | Trả về |
|---|---|---|---|
| GET | `/projects` | — | `[ {id,name,ownerId,imageCount} ]` |
| POST | `/projects` | `{ name }` | `{ id, name }` |
| GET | `/projects/:id` | — | `{ id, name, labels:[...] }` |
| PUT | `/projects/:id` | `{ name }` | `{ id, name }` |
| DELETE | `/projects/:id` | — | `null` (soft-delete) |

### 1.3. Label
| Method | Path | Body | Trả về |
|---|---|---|---|
| GET | `/projects/:id/labels` | — | `[ {id,name,colorHex} ]` |
| POST | `/projects/:id/labels` | `{ name, colorHex }` | `{ id, name, colorHex }` |
| PUT | `/labels/:id` | `{ name?, colorHex? }` | `{ id, name, colorHex }` |
| DELETE | `/labels/:id` | — | `null` |

### 1.4. Image + Upload (luồng presigned MinIO)
| Method | Path | Body | Trả về |
|---|---|---|---|
| POST | `/projects/:id/images/upload-url` | `{ fileName, contentType }` | `{ uploadUrl, objKey }` |
| POST | `/projects/:id/images/complete` | `{ objKey, width, height }` | `{ id, objKey, status }` |
| GET | `/projects/:id/images` | `?status=` | `[ {id,objKey,url,width,height,status} ]` |
| GET | `/images/:id` | — | `{ id, url, width, height, status }` |

> **Luồng upload:** FE gọi `upload-url` → nhận `uploadUrl` (presigned PUT tới MinIO) → FE PUT file
> thẳng lên MinIO → FE gọi `complete` để BE lưu record. `url` trong GET là presigned GET (đọc ảnh).

### 1.5. Annotation (điểm nóng — hỗ trợ bbox + polygon)
| Method | Path | Body | Trả về |
|---|---|---|---|
| GET | `/annotations?imageId=` | — | `[ {id,type,dataJson,labelId,source,confidence} ]` |
| POST | `/annotations?imageId=` | `{ labelId, type, dataJson }` | `{ id, ... }` |
| PUT | `/annotations/:id` | `{ labelId?, dataJson? }` | `{ id, ... }` |
| DELETE | `/annotations/:id` | — | `null` |

`dataJson` theo đúng `DATA_MODEL.md` mục 3. Khi POST/PUT thành công, BE **broadcast WebSocket** (mục 3).

### 1.6. Auto-label (BE gọi AI hộ FE)
| Method | Path | Body | Trả về |
|---|---|---|---|
| POST | `/images/:id/auto-detect` | `{ confidence? }` | `[ annotation source=AI, type=bbox ]` |
| POST | `/images/:id/segment` | `{ point?:[x,y], box?:[x,y,w,h] }` | `{ type:"polygon", dataJson:{points} }` |

### 1.7. Export
| Method | Path | Body | Trả về |
|---|---|---|---|
| POST | `/projects/:id/export` | `{ format:"yolo"\|"coco" }` | `{ downloadUrl }` |

---

## 2. AI API (AI service cung cấp — Backend gọi)

Base: `http://localhost:8000`. Không cần JWT (chỉ gọi nội bộ trong docker network).

### 2.1. Health
`GET /health` → `{ "status": "ok" }`

### 2.2. Detect (YOLOv8)
```
POST /ai/detect
{ "imageUrl": "http://minio:9000/...", "confidence": 0.5, "targetClasses": ["car","person"] }  // targetClasses optional
```
Trả về:
```json
{ "predictions": [
  { "label": "car", "confidence": 0.91, "box": { "x": 120, "y": 80, "width": 200, "height": 150 } }
] }
```
> `box` theo pixel ảnh gốc, đúng format bbox trong DATA_MODEL.

### 2.3. Segment (SAM — click/box → polygon)
```
POST /ai/segment
{ "imageUrl": "...", "point": [250, 160] }        // hoặc "box": [x, y, w, h]
```
Trả về:
```json
{ "polygon": [[120,80],[320,80],[300,230],[120,200]] }
```
> `polygon` = mảng `[x,y]` pixel ảnh gốc, đã giảm điểm bằng approxPolyDP. Đúng format polygon DATA_MODEL.

---

## 3. WebSocket / Realtime (Socket.IO — Backend là server, Frontend là client)

- Endpoint: `ws://localhost:4000` (Socket.IO), namespace `/ws`.
- **Auth**: client gửi JWT khi handshake: `io('/ws', { auth: { token } })`. Server verify JWT
  (KHÔNG để ngỏ như bản gốc — đây là yêu cầu bắt buộc).
- **Room**: theo ảnh, tên room = `image:<imageId>`.

### Client → Server
| event | payload | ý nghĩa |
|---|---|---|
| `join` | `{ imageId }` | tham gia room ảnh đang mở |
| `leave` | `{ imageId }` | rời room |

### Server → Client (broadcast trong room)
| event | payload | khi nào |
|---|---|---|
| `annotation:created` | `{ annotation }` | có người tạo annotation mới |
| `annotation:updated` | `{ annotation }` | có người sửa |
| `annotation:deleted` | `{ id }` | có người xoá |
| `presence` | `{ users: [ {id, fullName} ] }` | danh sách người đang mở ảnh (join/leave đổi) |

> **Demo realtime tối thiểu (M3):** 2 trình duyệt mở cùng 1 ảnh → A vẽ polygon → B nhận
> `annotation:created` và vẽ lên canvas ngay. `presence` để hiện "ai đang xem".

---

## 4. Ghi chú tích hợp cho từng người

- **Hoạt (FE):** trong khi chờ BE, mock các response trên bằng file JSON tĩnh để dựng canvas trước.
- **Mạnh (BE):** trong khi chờ AI, mock `/ai/detect` `/ai/segment` trả polygon cứng để test luồng.
- **Trí (AI):** không phụ thuộc ai — chỉ cần nhận `imageUrl` public (MinIO) và trả đúng format mục 2.
