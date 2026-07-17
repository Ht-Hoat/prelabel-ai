# DATA MODEL — prelabel-ai

> Tài liệu mô hình dữ liệu chung cho toàn nhóm. **Backend (Mạnh) sở hữu file này** và cập nhật khi
> schema đổi. Frontend (Hoạt) và AI (Trí) chỉ đọc để biết định dạng dữ liệu trao đổi.
> Mọi thay đổi schema phải báo Technical Lead + cập nhật file này trước khi code.

---

## 1. Nguyên tắc chung

- **Toạ độ annotation luôn theo PIXEL của ẢNH GỐC** (không phải toạ độ canvas, không phải %).
  Frontend chịu trách nhiệm scale khi hiển thị và quy đổi ngược về pixel gốc khi lưu.
- **Soft-delete**: các bảng nghiệp vụ có cột `deletedAt` (nullable). Bản ghi có `deletedAt != null`
  coi như đã xoá, query mặc định phải lọc bỏ.
- **Audit**: mọi bảng có `createdAt`, `updatedAt` (Prisma `@default(now())` / `@updatedAt`).
- **Khoá chính**: `id` kiểu `Int` tự tăng (đủ cho phạm vi đồ án; có thể đổi sang `cuid()` nếu cần).
- **Enum** lưu dạng `String` + kiểm tra ở tầng ứng dụng (dễ migrate, dễ đọc khi debug).

---

## 2. Các bảng (Prisma-style, tham khảo — Mạnh chốt bản cuối trong `api/prisma/schema.prisma`)

### User
| cột | kiểu | ghi chú |
|---|---|---|
| id | Int PK | |
| email | String unique | đăng nhập |
| passwordHash | String | bcrypt |
| fullName | String | |
| createdAt/updatedAt | DateTime | |

### Project
| cột | kiểu | ghi chú |
|---|---|---|
| id | Int PK | |
| name | String | |
| ownerId | Int | -> User.id (khoá ngoại dạng cột, không bắt buộc JPA/relation) |
| createdAt/updatedAt/deletedAt | DateTime | |

### Label (lớp/nhãn của project)
| cột | kiểu | ghi chú |
|---|---|---|
| id | Int PK | |
| projectId | Int | -> Project.id |
| name | String | ví dụ "car", "person" |
| colorHex | String | ví dụ "#FF0000" |

### Image
| cột | kiểu | ghi chú |
|---|---|---|
| id | Int PK | |
| projectId | Int | -> Project.id |
| objKey | String | key trong MinIO, ví dụ `uploads/uuid-name.jpg` |
| width | Int | pixel gốc — **quan trọng cho quy đổi toạ độ** |
| height | Int | pixel gốc |
| status | String | `PENDING` \| `ANNOTATING` \| `AUTO_LABELED` \| `REVIEWED` |
| createdAt/updatedAt/deletedAt | DateTime | |

### Annotation
| cột | kiểu | ghi chú |
|---|---|---|
| id | Int PK | |
| imageId | Int | -> Image.id |
| projectId | Int | -> Project.id (denormalize để query nhanh) |
| labelId | Int | -> Label.id |
| type | String | `bbox` \| `polygon` |
| dataJson | Json (JSONB) | **toạ độ, xem mục 3** |
| source | String | `MANUAL` \| `AI` (annotation do AI gợi ý) |
| confidence | Float? | chỉ có khi source=AI |
| createdBy | Int | -> User.id |
| createdAt/updatedAt/deletedAt | DateTime | |

---

## 3. Format `dataJson` (JSONB) — HỢP ĐỒNG QUAN TRỌNG NHẤT

Đây là điểm giao thoa của cả 3 service. **Không ai được tự đổi format này** mà không cập nhật tài liệu.

### 3.1. Bounding box
```json
{
  "type": "bbox",
  "x": 120,
  "y": 80,
  "width": 200,
  "height": 150
}
```
- `(x, y)` = góc trên-trái, theo pixel ảnh gốc.
- `width`, `height` > 0.

### 3.2. Polygon
```json
{
  "type": "polygon",
  "points": [[120, 80], [320, 80], [300, 230], [120, 200]]
}
```
- `points` = mảng các cặp `[x, y]` pixel ảnh gốc, theo thứ tự nối liền.
- Đa giác **kín** ngầm định (điểm cuối tự nối về điểm đầu), tối thiểu 3 điểm.

> **Vì sao dùng JSONB thay vì cột riêng?** Một cột `dataJson` chứa được cả bbox lẫn polygon (và sau
> này keypoint/mask) mà **không cần đổi schema** — mở rộng chỉ là thêm `type` mới. Đây chính là cách
> đồ án gốc làm và là lựa chọn tốt, nhóm kế thừa ý tưởng này.

---

## 4. Quy đổi toạ độ canvas ↔ ảnh gốc (dành cho Frontend)

Giả sử ảnh gốc `imgW × imgH`, hiển thị trên canvas với hệ số `scale` (và offset `offsetX/offsetY`
khi canh giữa / pan):

```
# canvas -> ảnh gốc (khi LƯU)
imgX = (canvasX - offsetX) / scale
imgY = (canvasY - offsetY) / scale

# ảnh gốc -> canvas (khi HIỂN THỊ)
canvasX = imgX * scale + offsetX
canvasY = imgY * scale + offsetY
```

Luôn **clamp** toạ độ trong `[0, imgW]` và `[0, imgH]` trước khi lưu.

---

## 5. Sơ đồ quan hệ logic

```
User ──< Project ──< Image ──< Annotation >── Label
                └──< Label
```
Các liên kết dùng **khoá ngoại dạng cột** (`projectId`, `imageId`...), join ở tầng service.
Kế thừa ý tưởng từ đồ án gốc: đơn giản, dễ kiểm soát query cho sinh viên.
