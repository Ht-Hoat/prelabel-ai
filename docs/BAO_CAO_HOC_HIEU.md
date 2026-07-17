# Báo cáo học hiểu hệ thống — Nền tảng cộng tác ứng dụng AI để gán nhãn dữ liệu hình ảnh

> Đề tài NCKH CNTT-2026-01. Báo cáo này trình bày theo góc nhìn *học hiểu và tự xây dựng lại* hệ thống,
> không phải sao chép đồ án gốc. Các sơ đồ viết bằng TikZ (LaTeX), biên dịch với
> `\usepackage{tikz}` và `\usetikzlibrary{positioning, shapes.geometric, arrows.meta}`.

---

## 1. Đóng góp nghiên cứu nằm ở đâu và là cái gì

Đề tài kế thừa đồ án tốt nghiệp của anh Nguyễn Văn Luận (một web gán nhãn ảnh đơn người dùng, chỉ vẽ
bounding box, gợi ý nhãn bằng YOLOv8) và **phát triển tiếp đúng ba hạn chế mà chính đồ án gốc đã ghi
là "hướng phát triển tương lai"**. Nhóm không lặp lại phần đã xong, mà tự xây dựng lại toàn bộ trong
một dự án mới để làm chủ hệ thống, đồng thời bổ sung ba đóng góp cụ thể:

**Đóng góp 1 — Pipeline gán nhãn bán tự động (đóng góp khoa học chính).**
Thay vì chỉ phát hiện vật thể bằng box (YOLO), nhóm kết hợp thêm **phân đoạn tương tác (SAM)**: người
dùng chỉ cần *click một điểm* vào vật thể, hệ thống tự sinh ra **đường viền đa giác (polygon)** bám sát
hình dạng vật. Về mặt thuật toán, đóng góp nằm ở bước biến **mặt nạ (mask)** do model trả về thành
**polygon gọn** bằng thuật toán **Ramer–Douglas–Peucker**, với ngưỡng sai số ε tự thích ứng theo chu vi
vật thể. Đây là điểm mới đo lường được: giảm số thao tác gán nhãn so với vẽ tay từng đỉnh.

**Đóng góp 2 — Cộng tác thời gian thực có xác thực.**
Nhiều người cùng gán nhãn trên một ảnh, thay đổi của người này hiện ngay trên màn hình người kia
(như Google Docs). Điểm nhấn kỹ thuật: kênh WebSocket **được xác thực bằng JWT ngay lúc bắt tay** —
khắc phục đúng lỗ hổng mà hệ thống gốc còn để ngỏ (bản gốc để `// TODO: validate JWT`).

**Đóng góp 3 — Kiến trúc mở, không phụ thuộc dịch vụ trả phí.**
Nhóm thay AWS S3 (trả phí, cần credential đám mây) bằng **MinIO** — object storage mã nguồn mở, tương
thích API S3, chạy nội bộ bằng Docker. Vì tương thích S3, hệ thống có thể chuyển lên đám mây thật ở
giai đoạn sau mà gần như không sửa mã nguồn.

Tóm lại, đóng góp không nằm ở "làm lại giao diện", mà ở **quy trình gán nhãn thông minh hơn (SAM +
Douglas–Peucker), cộng tác được, và an toàn hơn** so với điểm xuất phát.

---

## 2. Phân công thành viên (3 người — 3 service)

Kiến trúc gốc vốn chia làm ba service độc lập, trùng khớp với ba thành viên, nên mỗi người sở hữu
trọn một service. Cách này giảm tối đa phụ thuộc, ba người làm song song, ghép lại qua một "hợp đồng
API" chung (`docs/API_CONTRACT.md`).

| Thành viên | Service phụ trách | Công nghệ | Nội dung chính đã xây |
|---|---|---|---|
| **Hoàng Thị Hoạt** | `web/` — Frontend & công cụ gán nhãn | Nuxt 3, Vue 3, Konva.js, Socket.IO client | Canvas vẽ bbox + polygon, click-to-segment, realtime, quy đổi toạ độ |
| **Nguyễn Đức Mạnh** | `api/` — Backend lõi & Realtime | NestJS, Prisma, PostgreSQL, Socket.IO, MinIO | Auth JWT, CRUD dự án/ảnh/annotation, WebSocket gateway, export YOLO/COCO |
| **Đỗ Công Trí** | `ai/` — AI Service | Python, FastAPI, Ultralytics (YOLOv8 + FastSAM), OpenCV | `/ai/detect` (YOLO), `/ai/segment` (SAM → polygon), thuật toán mask→polygon |

Vai trò điều phối kỹ thuật (lập kế hoạch, chốt hợp đồng API, review, ghép hệ thống) do nhóm trưởng
đảm nhận; mỗi thành viên chịu trách nhiệm hiểu và trình bày được phần service của mình.

---

## 3. So sánh với đồ án của anh Luận

### 3.1. So sánh kiến trúc

Điểm giống: cùng mô hình ba service + cơ chế presigned URL + lưu toạ độ trong cột JSONB. Điểm khác:
đổi ngôn ngữ backend (Java → TypeScript/NestJS cho đồng nhất với frontend), đổi kho lưu trữ
(S3 → MinIO), và bổ sung phần SAM + realtime cộng tác.

```latex
\begin{tikzpicture}[
  font=\small,
  svc/.style={rectangle, draw, rounded corners, minimum width=2.6cm, minimum height=0.9cm, align=center},
  store/.style={cylinder, draw, shape border rotate=90, aspect=0.28, minimum height=1cm, align=center},
  node distance=1.4cm and 1.8cm
]
  % --- Nhóm (bản mới) ---
  \node[svc] (web) {web (Nuxt 3)\\Konva canvas};
  \node[svc, right=of web] (api) {api (NestJS)\\bộ não};
  \node[svc, right=of api] (ai) {ai (FastAPI)\\YOLO + SAM};
  \node[store, below=1.3cm of api] (db) {PostgreSQL\\(JSONB)};
  \node[store, below=1.3cm of ai] (minio) {MinIO};

  \draw[<->] (web) -- node[above]{REST + JWT} (api);
  \draw[<->] (api) -- node[above]{HTTP} (ai);
  \draw[<->] (api) -- (db);
  \draw[<->] (api) -- (minio);
  \draw[<->] (web) to[bend right=28] node[below]{Socket.IO (realtime)} (api);
\end{tikzpicture}
```

*Giải thích:* `web` không bao giờ nói chuyện trực tiếp với `ai` hay database — mọi thứ đi qua `api`.
`api` là trung tâm: giữ dữ liệu, kiểm quyền, và là bên duy nhất được gọi AI. Đây là quy tắc xuyên suốt.

### 3.2. So sánh tính năng

| Tiêu chí | Đồ án anh Luận | Bản nhóm xây dựng | Ý nghĩa |
|---|---|---|---|
| Công cụ gán nhãn | Chỉ Bounding Box | Bounding Box **+ Polygon** | Gán nhãn được vật có hình dạng phức tạp |
| Hỗ trợ AI | YOLOv8 (chỉ trả box) | YOLOv8 **+ FastSAM** (click ra polygon) | Bán tự động, giảm công vẽ tay |
| Mask → polygon | Không có | **Douglas–Peucker** (ε theo chu vi) | Đóng góp thuật toán, polygon gọn |
| Cộng tác | Không (đơn người dùng) | **Realtime nhiều người** trên 1 ảnh | Đúng tên đề tài "nền tảng cộng tác" |
| Xác thực WebSocket | Để ngỏ (TODO) | **JWT lúc bắt tay** | Vá lỗ hổng bảo mật |
| Kho lưu trữ | AWS S3 (trả phí) | MinIO (mã nguồn mở, local) | Không phụ thuộc dịch vụ trả phí |
| Chuẩn hoá response API | Lẫn lộn `code=0` / `200` | Thống nhất `{code,message,data}` | Dễ tích hợp, ít lỗi |
| Gọi AI | Không có timeout | Timeout 30s | AI treo không làm nghẽn backend |
| Export | YOLO / COCO (box) | YOLO / COCO **(box + polygon segmentation)** | Dữ liệu ra dùng để train segmentation |

---

## 4. Tình hình dữ liệu (data)

### 4.1. Dữ liệu được lưu ở đâu

Nguyên tắc: **database lưu thông tin mô tả (metadata), kho object lưu file ảnh**.

- **PostgreSQL** lưu: người dùng, dự án, nhãn (label), bản ghi ảnh (chỉ lưu `objKey` + kích thước +
  trạng thái, **không lưu file ảnh**), và annotation.
- **MinIO** lưu: file ảnh gốc, và các gói ZIP export.

### 4.2. Định dạng annotation (điểm mấu chốt của dữ liệu)

Toạ độ annotation lưu trong cột **JSONB** (`data_json`), **luôn theo pixel của ảnh gốc** (không theo
màn hình), hỗ trợ cả hai loại trong cùng một cột:

```json
// bbox
{ "type": "bbox", "x": 120, "y": 80, "width": 200, "height": 150 }

// polygon (đa giác kín, tối thiểu 3 đỉnh)
{ "type": "polygon", "points": [[120,80],[320,80],[300,230],[120,200]] }
```

Vì sao lưu theo ảnh gốc mà không theo màn hình: mỗi người xem ở mức zoom khác nhau, màn hình khác
nhau, nhưng ảnh gốc là cố định. Một box ở `x=120` trên ảnh gốc thì với ai cũng đúng chỗ đó — và đây
cũng là điều kiện để export ra toạ độ chuẩn hoá chính xác. Vì sao dùng JSONB: một cột chứa được cả
box lẫn polygon, muốn mở rộng thêm loại nhãn mới (keypoint, đường...) cũng không phải đổi cấu trúc bảng.

### 4.3. Trạng thái dữ liệu hiện tại

Hệ thống sinh dữ liệu khi người dùng thao tác (chưa có bộ dữ liệu thực nghiệm cố định). Ảnh do người
dùng upload; nhãn AI sinh ra được đánh dấu `source=AI` (vẽ nét đứt trên canvas) để phân biệt với nhãn
người vẽ (`source=MANUAL`, nét liền). Việc thu thập số liệu định lượng (thời gian gán nhãn thủ công so
với dùng SAM, độ chính xác) thuộc giai đoạn thực nghiệm cuối — sẽ đo trên chính hệ thống này.

---

## 5. So với báo cáo tiến độ: nhóm đã làm nên được gì

Báo cáo tiến độ trước đó ghi nhận: Nội dung 1–2 (lý thuyết + hạ tầng core + DB) đã xong; **Nội dung 3
(Module AI) mới đạt 15% ở mức mô phỏng luồng (mock)**; Nội dung 4 (công cụ gán nhãn thông minh) mới
dừng ở khung workspace; Nội dung 5 (thực nghiệm) để giai đoạn cuối.

Bản báo cáo hôm nay cho thấy nhóm đã đưa cả ba trụ cột **từ mô phỏng/khung lên chạy thật**, vượt một
bước so với mốc tiến độ đã đăng ký:

| Nội dung đăng ký | Trạng thái trong báo cáo tiến độ | Trạng thái hiện tại | 
|---|---|---|
| ND1 — Cơ sở lý thuyết & kiến trúc | Đã hoàn thành | Giữ nguyên, xây lại kiến trúc trên nền mới |
| ND2 — Core System & PostgreSQL JSONB | Đã hoàn thành | Xây lại bằng NestJS + Prisma, JSONB cho box + polygon |
| ND3 — Module AI (pre-labeling) | **15%, mới là mô phỏng (mock)** | **Chạy thật: YOLOv8 detect + FastSAM segment → polygon** |
| ND4 — Công cụ gán nhãn thông minh | Mới có khung workspace canvas | **Vẽ thật bbox + polygon + click-to-segment, lưu được** |
| ND5 — Thực nghiệm & đánh giá | Chưa làm (giai đoạn cuối) | Chưa làm (đúng kế hoạch), nhưng đã có realtime để đo cộng tác |

Điểm "làm nên" rõ nhất: **AI không còn là mock**. Endpoint `/ai/segment` chạy FastSAM thật, biến cú
click thành polygon qua thuật toán Douglas–Peucker; và có thêm phần **cộng tác thời gian thực** mà báo
cáo tiến độ chưa đề cập — đây là phần vượt kỳ vọng của mốc này.

---

## 6. Phần kiến thức lý thuyết

Phần này viết ra để trình bày trước thầy. Mỗi mục là một khối kiến thức nền mà thành viên phụ trách
cần nắm.

### 6.1. Xác thực bằng JWT (phần của Mạnh)

HTTP không nhớ người dùng giữa các lần gọi. Sau khi đăng nhập, server phát một **"vé"** — chuỗi JWT
gồm ba phần `header.payload.signature`. Payload ai đọc cũng được (không mã hoá), nhưng **chữ ký chỉ
server có khoá bí mật `JWT_SECRET` mới tạo và kiểm được**, nên không ai giả mạo vé.

Mật khẩu **không bao giờ lưu dạng gốc**, mà lưu qua hàm băm một chiều `bcrypt` (có "muối" ngẫu nhiên
nhúng sẵn, cố ý làm chậm để chống dò mật khẩu hàng loạt). Khi đăng nhập, server băm lại mật khẩu vừa
nhập và so với bản đã lưu.

Mỗi request sau đó được kiểm bởi hai mảnh phối hợp: **Guard** (quyết định cho qua hay chặn — mặc định
mọi endpoint bị khoá, chỉ mở khi gắn `@Public()`) và **Strategy** (cách đọc và verify vé, nạp người
dùng vào request). Nguyên tắc "an toàn mặc định": quên đánh dấu thì endpoint bị khoá, chứ không hở.

### 6.2. Object storage & Presigned URL (phần của Mạnh)

Ảnh nặng; nếu file nào cũng đi qua backend thì backend thành nút cổ chai. Giải pháp chuẩn của S3/MinIO
là **presigned URL**: backend không nhận file, chỉ cấp một **"giấy phép tạm thời"** (URL đã ký, sống
15 phút) để trình duyệt **tự đẩy file thẳng lên kho**. Backend chỉ ghi lại "đã có ảnh này". Khi cần
xem, backend ký một URL đọc tạm thời cho từng ảnh — nhờ vậy kho ảnh không cần công khai, chỉ người đã
đăng nhập mới nhận được link.

### 6.3. Hai hệ toạ độ & canvas (phần của Hoạt)

Đây là kiến thức lõi của công cụ gán nhãn. Tồn tại song song **hai hệ toạ độ**:

- **Hệ ảnh gốc**: kích thước thật của ảnh (ví dụ 4000×3000 px), dùng để **lưu** vào DB, cố định.
- **Hệ canvas**: khung hiển thị trên màn hình (ví dụ 800×600 px), thay đổi khi zoom/pan, dùng để **vẽ**.

Quy tắc: chuột cho toạ độ *canvas* → phải đổi sang *ảnh gốc* trước khi **lưu**; DB trả toạ độ *ảnh gốc*
→ phải đổi sang *canvas* trước khi **vẽ**. Hai phép đổi là phép nhân/chia với hệ số `scale` và cộng/trừ
`offset`.

Konva (thư viện vẽ trên canvas) tổ chức như Photoshop mini: một **Stage** chứa hai **Layer** (lớp ảnh
nền và lớp hình vẽ) — tách ra để khi thêm một box chỉ vẽ lại lớp hình, không phải render lại ảnh nền
(nặng). Triết lý hiển thị: **canvas là hàm của trạng thái** — mọi thay đổi chỉ cần cập nhật mảng dữ
liệu rồi "vẽ lại từ đầu", giao diện luôn khớp dữ liệu.

### 6.4. YOLO, SAM và thuật toán mask → polygon (phần của Trí)

Hai loại AI làm hai việc khác nhau:

- **YOLO** trả lời "có gì, ở khoảng nào?" — cho ra **box** + tên class, tự quét cả ảnh, không cần gợi ý.
- **SAM (Segment Anything Model)** trả lời "vật ở đúng chỗ này có hình dạng ra sao?" — cần một **gợi ý**
  (điểm click hoặc box), cho ra **mask** (ảnh nhị phân, mỗi pixel 0/1: thuộc vật hay không). Nhóm dùng
  **FastSAM** — bản nhẹ, chạy được CPU, cùng thư viện với YOLO.

Mask không lưu trực tiếp (nặng, khó sửa). Ta biến nó thành polygon qua hai bước OpenCV:

1. **`findContours`** — dò đường bao quanh vùng mask, giữ vùng liên thông lớn nhất (là vật chính người
   dùng click). Kết quả là đường viền rất nhiều điểm (bám từng pixel).
2. **`approxPolyDP` (Ramer–Douglas–Peucker)** — rút gọn viền còn vài chục điểm mà vẫn giữ hình dạng.
   Ý tưởng: nối điểm đầu–cuối bằng đoạn thẳng, tìm điểm xa đoạn đó nhất; nếu khoảng cách > ngưỡng ε thì
   giữ điểm đó làm "góc" rồi chia đôi làm tiếp, nếu < ε thì bỏ hết điểm giữa. Ngưỡng ε tính theo **tỷ lệ
   chu vi** (0.5% chu vi) để tự thích ứng: vật to ε lớn, vật nhỏ ε nhỏ, tránh vật nhỏ bị bóp méo.

Toàn bộ có "lưới an toàn": nếu chưa cài được model hoặc mạng lỗi, service tự trả kết quả giả (mock)
đúng định dạng để hệ thống không bao giờ chết cứng lúc demo.

### 6.5. WebSocket & cộng tác thời gian thực (phần của Mạnh)

REST là hỏi–đáp: backend không thể chủ động báo cho frontend. **WebSocket** mở một "đường dây" luôn nối
hai chiều, backend chủ động đẩy tin bất cứ lúc nào. Để không loạn, người dùng được chia vào **"phòng"
theo ảnh** (room `image:<id>`): ai vẽ trên ảnh nào chỉ báo cho những người đang mở đúng ảnh đó.

Thiết kế quan trọng: **việc lưu vẫn đi qua REST**, WebSocket chỉ để **báo tin**. Không lưu dữ liệu qua
WebSocket — REST dễ kiểm soát, có mã lỗi rõ ràng; WebSocket chỉ làm đúng việc nó giỏi là đẩy tin tức
thời. Kênh được xác thực JWT ngay lúc bắt tay: không có vé hợp lệ thì bị cắt kết nối.

### 6.6. Định dạng export YOLO & COCO (phần của Mạnh)

Gán nhãn để tạo dữ liệu huấn luyện. Mỗi framework đọc một định dạng:

- **YOLO**: mỗi ảnh một file `.txt`, toạ độ **chuẩn hoá về 0..1** (chia theo chiều rộng/cao ảnh — đây là
  lý do phải lưu `width/height` của ảnh từ khâu upload). Kèm `data.yaml` mô tả số class và tên.
- **COCO**: một file `annotations.json`, toạ độ **pixel tuyệt đối**, polygon xuất vào trường
  `segmentation`.

Các file được đóng gói ZIP, đẩy lên MinIO, trả về link tải có hạn — tái dùng đúng cơ chế presigned của
khâu upload.

---

## 7. Sơ đồ các luồng hệ thống (dùng khi chạy demo)

Phần này chỉ gồm sơ đồ + giải thích ngắn. Khi báo cáo, nhóm vừa chạy code thật vừa trỏ vào từng luồng.

### 7.1. Luồng đăng nhập (Auth)

```latex
\begin{tikzpicture}[
  font=\small, node distance=0.7cm,
  step/.style={rectangle, draw, rounded corners, text width=11cm, minimum height=0.8cm, align=left}
]
  \node[step] (s1) {1. Đăng ký: web gửi email + mật khẩu $\rightarrow$ api băm bằng bcrypt $\rightarrow$ lưu User (chỉ lưu hash)};
  \node[step, below=of s1] (s2) {2. Đăng nhập: api so hash $\rightarrow$ đúng thì ký JWT \{sub = id\} $\rightarrow$ trả token về web};
  \node[step, below=of s2] (s3) {3. web cất token vào cookie};
  \node[step, below=of s3] (s4) {4. Mọi request sau: web gắn "Bearer token" $\rightarrow$ Guard kiểm $\rightarrow$ Strategy nạp user $\rightarrow$ controller};
  \draw[-{Stealth}] (s1) -- (s2);
  \draw[-{Stealth}] (s2) -- (s3);
  \draw[-{Stealth}] (s3) -- (s4);
\end{tikzpicture}
```

*Giải thích:* token là "vé vào cửa". Sau khi có vé, mọi lời gọi đều đính vé; Guard chặn nếu thiếu/sai vé
trước khi chạm vào code nghiệp vụ. Mật khẩu chỉ lưu dạng băm, kể cả lộ DB cũng không đọc ra được.

### 7.2. Luồng upload ảnh (Presigned URL)

```latex
\begin{tikzpicture}[
  font=\small, node distance=1.6cm and 2.4cm,
  actor/.style={rectangle, draw, rounded corners, minimum width=2cm, minimum height=0.9cm, align=center}
]
  \node[actor] (web) {web};
  \node[actor, right=of web] (api) {api};
  \node[actor, right=of api] (minio) {MinIO};

  \draw[-{Stealth}] (web) -- node[above,align=center]{1. xin URL} (api);
  \draw[{Stealth}-] (web) to[bend right=18] node[below]{\{uploadUrl, objKey\}} (api);
  \draw[-{Stealth}] (web) to[bend left=32] node[above]{2. PUT file thẳng lên} (minio);
  \draw[-{Stealth}] (web) to[bend right=42] node[below,align=center]{3. báo complete\\(lưu objKey + w + h)} (api.south);
\end{tikzpicture}
```

*Giải thích:* backend **không đụng vào file** — chỉ ký giấy phép rồi ghi metadata. File đi thẳng từ
trình duyệt lên kho. `width/height` được đọc ở bước 3 vì khâu export về sau cần để chuẩn hoá toạ độ.

### 7.3. Hai hệ toạ độ trên canvas

```latex
\begin{tikzpicture}[font=\small]
  % Ảnh gốc
  \draw[thick] (0,0) rectangle (4,3);
  \node at (2,3.3) {Ảnh gốc 4000$\times$3000 (lưu DB)};
  \fill[red] (2.6,1.8) circle (2pt);
  \node[red, right] at (2.65,1.8) {(800, 600)};

  % Canvas
  \draw[thick] (7,0.4) rectangle (9.4,2.2);
  \node at (8.2,2.5) {Canvas 800$\times$600 (màn hình)};
  \fill[red] (8.5,1.4) circle (2pt);
  \node[red, right] at (8.55,1.4) {(160, 120)};

  \draw[-{Stealth}, thick] (4.2,1.5) -- node[above,align=center]{$\div$ scale (0.2)\\ lưu} (6.8,1.5);
  \draw[{Stealth}-, thick] (4.2,1.0) -- node[below,align=center]{$\times$ scale\\ vẽ} (6.8,1.0);
\end{tikzpicture}
```

*Giải thích:* cùng một điểm, hai hệ số khác nhau. Chuột cho toạ độ canvas → chia scale để về ảnh gốc
khi lưu; đọc từ DB → nhân scale để vẽ. Lẫn lộn hai hệ này là nguồn lỗi phổ biến nhất của công cụ vẽ.

### 7.4. Luồng vẽ và lưu annotation

```latex
\begin{tikzpicture}[
  font=\small, node distance=0.65cm,
  step/.style={rectangle, draw, rounded corners, text width=11.5cm, minimum height=0.75cm, align=left}
]
  \node[step] (a) {Box: mousedown (nhớ điểm) $\rightarrow$ mousemove (vẽ box tạm) $\rightarrow$ mouseup (đổi sang ảnh gốc, lưu)};
  \node[step, below=of a] (b) {Polygon: click nhiều lần (thêm đỉnh) $\rightarrow$ double-click hoặc Enter khi $\geq 3$ đỉnh (lưu)};
  \node[step, below=of b] (c) {saveAnnotation $\rightarrow$ POST /annotations $\rightarrow$ api lưu DB $\rightarrow$ broadcast realtime};
  \node[step, below=of c] (d) {Cập nhật mảng annotations $\rightarrow$ redraw() vẽ lại toàn bộ};
  \draw[-{Stealth}] (a) -- (b); \draw[-{Stealth}] (b) -- (c); \draw[-{Stealth}] (c) -- (d);
\end{tikzpicture}
```

*Giải thích:* box và polygon là hai cách tạo, nhưng cùng chảy về một hàm `saveAnnotation`. Sau khi lưu,
backend còn phát tin realtime — nên phía vẽ có chốt chặn "không thêm nếu đã có" để tránh box nhân đôi.

### 7.5. Luồng click-to-segment (SAM → polygon)

```latex
\begin{tikzpicture}[
  font=\small, node distance=0.9cm and 1.5cm,
  box/.style={rectangle, draw, rounded corners, minimum width=2.3cm, minimum height=0.85cm, align=center}
]
  \node[box] (click) {Click điểm\\(toạ độ ảnh gốc)};
  \node[box, right=of click] (api) {api\\ký URL ảnh};
  \node[box, right=of api] (sam) {FastSAM\\predict(point)};
  \node[box, below=of sam] (mask) {MASK\\(ảnh 0/1)};
  \node[box, left=of mask] (contour) {findContours\\(dò viền)};
  \node[box, left=of contour] (dp) {Douglas–Peucker\\(rút gọn đỉnh)};
  \node[box, below=of dp] (poly) {polygon\\$\rightarrow$ saveAnnotation};

  \draw[-{Stealth}] (click) -- (api);
  \draw[-{Stealth}] (api) -- (sam);
  \draw[-{Stealth}] (sam) -- (mask);
  \draw[-{Stealth}] (mask) -- (contour);
  \draw[-{Stealth}] (contour) -- (dp);
  \draw[-{Stealth}] (dp) -- (poly);
\end{tikzpicture}
```

*Giải thích:* SAM chỉ tính toán, không tự lưu — nó trả polygon rồi frontend lưu y như polygon vẽ tay.
Bước "ăn tiền" về khoa học là `Douglas–Peucker`: biến viền hàng nghìn điểm thành đa giác gọn vài chục
đỉnh mà vẫn bám hình.

### 7.6. Luồng cộng tác thời gian thực

```latex
\begin{tikzpicture}[
  font=\small, node distance=1.3cm and 2.6cm,
  u/.style={circle, draw, minimum size=1cm, align=center},
  s/.style={rectangle, draw, rounded corners, minimum width=2.2cm, minimum height=0.9cm, align=center}
]
  \node[u] (an) {An};
  \node[s, right=of an] (api) {api\\(gateway)};
  \node[u, right=of api] (binh) {Bình};

  \draw[-{Stealth}] (an) -- node[above]{POST /annotations} (api);
  \draw[-{Stealth}] (api) -- node[above]{emit annotation:created} (binh);
  \node[align=center, below=0.2cm of api] {phòng \texttt{image:5}\\(An + Bình)};
\end{tikzpicture}
```

*Giải thích:* An vẽ box (qua REST), backend lưu xong thì phát tin `annotation:created` tới cả phòng
`image:5`; màn hình Bình nhận tin và vẽ box lên ngay. Chia phòng theo ảnh để chỉ báo cho đúng người
liên quan.

### 7.7. Luồng export dữ liệu

```latex
\begin{tikzpicture}[
  font=\small, node distance=0.65cm,
  step/.style={rectangle, draw, rounded corners, text width=11.5cm, minimum height=0.75cm, align=left}
]
  \node[step] (a) {Gom từ DB: labels + images + annotations của dự án; lập bảng labelId $\rightarrow$ chỉ số 0,1,2...};
  \node[step, below=of a] (b) {YOLO: mỗi ảnh 1 file .txt, toạ độ chuẩn hoá 0..1 (chia w/h) + data.yaml};
  \node[step, below=of b] (c) {COCO: 1 file annotations.json, toạ độ pixel tuyệt đối, polygon vào "segmentation"};
  \node[step, below=of c] (d) {Đóng gói ZIP $\rightarrow$ đẩy lên MinIO $\rightarrow$ trả link tải có hạn};
  \draw[-{Stealth}] (a) -- (b); \draw[-{Stealth}] (b) -- (c); \draw[-{Stealth}] (c) -- (d);
\end{tikzpicture}
```

*Giải thích:* đây là "đích đến" — chứng minh dữ liệu gán nhãn dùng được thật để đem đi huấn luyện.
Việc lưu `width/height` từ khâu upload phục vụ đúng bước chuẩn hoá toạ độ YOLO ở đây.

---

## 8. Ba sợi chỉ xuyên suốt (để trả lời khi thầy hỏi "hệ thống thiết kế theo triết lý gì")

1. **api là trung tâm** — frontend không bao giờ gọi thẳng AI hay database; mọi thứ qua backend để kiểm
   quyền và che giấu service nội bộ.
2. **Toạ độ lưu theo ảnh gốc** — bất biến với zoom, màn hình và người dùng; là điều kiện để realtime và
   export cùng đúng.
3. **Giao diện là hàm của trạng thái** — cập nhật dữ liệu rồi vẽ lại, không sửa từng phần tử; nhờ vậy
   dữ liệu từ REST và từ realtime hội tụ về cùng một cách hiển thị.
