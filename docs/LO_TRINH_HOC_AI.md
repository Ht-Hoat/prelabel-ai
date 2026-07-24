# Lộ trình học AI thị giác máy tính — từ số 0 đến cải tiến được hệ thống

> Tài liệu tự học cho nhóm NCKH CNTT-2026-01. Đọc từ trên xuống.
> Mục tiêu: hiểu **hệ thống đang dùng thuật toán gì**, **vì sao gán nhãn chưa tốt**,
> **thị trường đang dùng gì**, và **cải tiến bằng cách nào** — rồi mang kiến thức
> quay lại thảo luận với Tech Lead để triển khai.

---

## PHẦN 0 — Sự thật về trạng thái hiện tại (đọc trước tiên)

Hệ thống ngay lúc này đang chạy **chế độ MOCK** (`modelsLoaded: false`). Nghĩa là:

- `/ai/detect` (YOLO) → trả 2 box GIẢ cứng ("person", "dog") ở toạ độ cố định, **không nhìn ảnh**.
- `/ai/segment` (SAM) → trả 1 hình VUÔNG giả quanh điểm click, **không segment gì**.

=> "Gán nhãn sai" hiện tại KHÔNG phải do thuật toán tồi, mà vì **chưa có thuật toán thật chạy**.

**Cách bật model thật** (làm cùng Tech Lead khi đã hiểu lý thuyết):
1. Sửa `docker-compose.yml`: `AI_USE_MOCK: 0` và `AI_REQ: requirements.txt` (bản đầy đủ có torch).
2. Build lại service `ai` (tải ~vài trăm MB–vài GB: torch + weight YOLO/FastSAM).
3. Lần đầu chạy, ultralytics tự tải `yolov8n.pt` và `FastSAM-s.pt`.

---

## PHẦN 1 — Hai bài toán cốt lõi cần phân biệt

Trước khi học model, phải hiểu ta đang giải bài toán gì. Thị giác máy tính có 4 bài toán, ta dùng 2:

| Bài toán | Câu hỏi | Đầu ra | Trong dự án |
|---|---|---|---|
| Classification | "Ảnh này là con gì?" | 1 nhãn/ảnh | không dùng |
| **Object Detection** | "Có gì, nằm ở ô nào?" | nhiều **box** + nhãn | YOLO — `/ai/detect` |
| **Segmentation** | "Từng pixel thuộc vật nào?" | **mask/polygon** theo viền | SAM — `/ai/segment` |
| Instance Segmentation | detection + segmentation | box + mask cho từng vật | đích hướng tới |

**Việc học của bạn xoay quanh 2 dòng in đậm.**

### Từ khoá để tra cứu
- "object detection tutorial", "bounding box", "IoU", "mAP", "confidence threshold"
- "image segmentation", "semantic vs instance segmentation", "mask", "polygon annotation"

---

## PHẦN 2 — Lộ trình học theo tuần (thực tế cho sinh viên)

### Tuần 1 — Nền tảng: hiểu "AI nhìn ảnh" nghĩa là gì
Mục tiêu: hiểu ảnh số là ma trận pixel, model nhận ma trận → xuất số.

- **Học:** ảnh = ma trận H×W×3 (RGB); pixel 0–255; tensor là gì.
- **Khái niệm:** neural network là gì (ở mức trực giác — "hàm học từ dữ liệu"), CNN (convolutional) vì sao hợp với ảnh.
- **Tài liệu:**
  - 3Blue1Brown "But what is a neural network?" (YouTube, có phụ đề Việt) — xem để có trực giác.
  - Bài "Image Kernels explained visually" (setosa.io) — hiểu convolution bằng hình.
- **Làm được:** giải thích được "vì sao máy tính coi ảnh là số".

### Tuần 2 — Object Detection & YOLO
Mục tiêu: hiểu YOLO trả ra cái gì và các chỉ số đánh giá.

- **Học:**
  - YOLO = "You Only Look Once" — chia ảnh thành lưới, mỗi ô đoán box + class + confidence.
  - **Confidence threshold**: ngưỡng lọc box (dự án đang để 0.4–0.5). Cao → ít box nhưng chắc; thấp → nhiều box nhưng nhiễu.
  - **IoU (Intersection over Union)**: đo 2 box trùng nhau bao nhiêu (0–1). Dùng để chấm điểm và để NMS.
  - **NMS (Non-Max Suppression)**: bỏ box trùng lặp cho cùng 1 vật.
  - **mAP (mean Average Precision)**: điểm tổng đánh giá model detection. Đây là con số bạn sẽ báo cáo.
- **Tài liệu:**
  - docs.ultralytics.com → mục "Predict", "YOLO tasks" (chính thư viện dự án dùng).
  - Bài giảng CS231n (Stanford) lecture về detection — nặng nhưng chuẩn.
  - Video "YOLO object detection explained" của bất kỳ kênh nào có phụ đề.
- **Làm được:** giải thích confidence/IoU/mAP; biết vì sao chỉnh threshold thì kết quả đổi.

### Tuần 3 — Segmentation & SAM
Mục tiêu: hiểu SAM và vì sao ta biến mask → polygon.

- **Học:**
  - **SAM (Segment Anything Model)** của Meta: model "khoanh vùng bất kỳ vật nào" theo prompt (điểm/box).
  - **FastSAM / MobileSAM**: bản nhẹ chạy được CPU (dự án dùng FastSAM).
  - **Mask** (ảnh nhị phân 0/1) → **polygon** (danh sách đỉnh) bằng:
    - `cv2.findContours` (dò viền)
    - `cv2.approxPolyDP` = thuật toán **Ramer–Douglas–Peucker** (rút gọn điểm).
- **Tài liệu:**
  - segment-anything.com (trang demo chính chủ Meta — nghịch thử để thấy sức mạnh).
  - docs.ultralytics.com → mục "SAM", "FastSAM".
  - docs.opencv.org → "Contours" tutorial.
  - Wikipedia "Ramer–Douglas–Peucker algorithm" (có hình động rất dễ hiểu).
- **Làm được:** giải thích mask khác polygon; hiểu epsilon ảnh hưởng số đỉnh thế nào.

### Tuần 4 — Đánh giá & cải tiến (phần "nghiên cứu")
Mục tiêu: biết ĐO chất lượng và biết CẢI TIẾN theo hướng nào.

- **Học:**
  - Cách đo: mAP cho detection, IoU/Dice cho segmentation, và **thời gian gán nhãn** (thủ công vs AI).
  - Các hướng cải tiến (xem Phần 4).
- **Làm được:** thiết kế được 1 thí nghiệm nhỏ so sánh có số liệu.

---

## PHẦN 3 — Khảo sát thị trường (để biết mình đứng ở đâu)

Nghiên cứu khoa học cần "state of the art". Đây là các công cụ gán nhãn thật ngoài thị trường — hãy vào xem họ dùng gì, so với dự án mình:

| Công cụ | Điểm mạnh | Học được gì |
|---|---|---|
| **CVAT** (mã nguồn mở) | Chuẩn công nghiệp, có AI-assisted labeling, polygon, tracking | Nghiên cứu kỹ nhất — cùng bài toán với mình |
| **Roboflow** | Pipeline train + augment + export mượt | Cách họ tổ chức dataset, export |
| **Label Studio** | Đa dạng loại dữ liệu, ML backend cắm vào | Kiến trúc "ML backend" giống ý tưởng AI service của mình |
| **Segments.ai / Scale AI** | Thương mại, chất lượng cao | Quy trình review chất lượng |
| **Meta SAM demo** | Segment tương tác đỉnh cao | Chuẩn để so sánh phần SAM của mình |

**Cách khảo sát (viết vào báo cáo):** với mỗi công cụ ghi lại: (1) dùng model AI gì, (2) hỗ trợ polygon/mask không, (3) có cộng tác realtime không, (4) export định dạng gì. Rồi lập bảng so sánh với hệ thống nhóm → đây chính là phần "tổng quan nghiên cứu" của bài NCKH.

### Từ khoá tra cứu
- "AI-assisted annotation", "semi-automatic labeling", "human-in-the-loop annotation"
- "CVAT SAM integration", "interactive segmentation annotation"
- "active learning data annotation" (vòng lặp tự chọn ảnh khó cho người gán)

---

## PHẦN 4 — Các hướng cải tiến (mang về thảo luận với Tech Lead)

Khi đã hiểu lý thuyết, đây là các nấc cải tiến từ dễ → khó. Đừng làm hết — chọn 1–2 hướng phù hợp thời gian đề tài.

### Nấc 1 — Bật model thật (bắt buộc, làm trước)
Hiện đang mock. Bật YOLO + FastSAM thật là "cải tiến" đầu tiên và lớn nhất.

### Nấc 2 — Chọn model to hơn cho chính xác hơn
- YOLO có nhiều cỡ: `yolov8n` (nano, nhanh, kém chính xác) → `s` → `m` → `l` → `x` (to, chậm, chính xác).
- Dự án đang dùng `n` (nhỏ nhất). Đổi sang `m` hoặc `l` → chính xác hơn nhiều. Đánh đổi: chậm hơn, nặng hơn.
- **Đây là thí nghiệm dễ mà có số liệu đẹp:** so mAP + tốc độ giữa n/s/m.

### Nấc 3 — YOLO-World (phát hiện theo từ khoá mở)
- YOLO thường chỉ biết 80 lớp cố định (COCO). **YOLO-World** cho phép gõ text bất kỳ ("con mèo", "biển báo") → phát hiện được lớp mới.
- Đây là hướng đã ghi trong báo cáo tiến độ của nhóm — điểm mới đáng giá.

### Nấc 4 — Fine-tune trên dữ liệu riêng
- Nếu ảnh của nhóm là loại đặc thù (vd ảnh y tế, biển số VN) mà model sẵn không giỏi → **huấn luyện thêm** (fine-tune) YOLO trên chính dữ liệu nhóm gán nhãn.
- Đây là vòng khép kín đẹp nhất cho NCKH: **gán nhãn → train → model tốt hơn → gán nhãn nhanh hơn** (Active Learning).

### Nấc 5 — Active Learning (vòng lặp tự cải thiện)
- Model gán nhãn → người sửa chỗ sai → dữ liệu sửa được dùng train lại → model giỏi dần.
- Chọn "ảnh model đoán kém tự tin nhất" cho người gán trước → hiệu quả nhất.

---

## PHẦN 5 — Câu hỏi mang về thảo luận với Tech Lead

Sau khi học, quay lại trả lời được các câu này là bạn đã sẵn sàng cải tiến:

1. Model nào phù hợp dữ liệu của nhóm? (ảnh loại gì, bao nhiêu lớp?)
2. Nhóm cần chính xác hơn hay nhanh hơn? (chọn cỡ model theo đó)
3. Có cần YOLO-World (lớp mở) không, hay 80 lớp COCO là đủ?
4. Đo cải tiến bằng chỉ số nào? (mAP? IoU? thời gian gán nhãn?)
5. Có đủ dữ liệu + thời gian để fine-tune không?

---

## PHẦN 6 — Bản đồ kiến thức tối thiểu (checklist)

Đánh dấu khi hiểu:

- [ ] Ảnh số là ma trận pixel; tensor là gì
- [ ] Detection vs Segmentation khác nhau
- [ ] YOLO trả box + class + confidence
- [ ] Confidence threshold ảnh hưởng kết quả thế nào
- [ ] IoU là gì, tính ra sao
- [ ] mAP là gì (chỉ cần hiểu ý nghĩa)
- [ ] NMS bỏ box trùng
- [ ] SAM segment theo prompt (điểm/box)
- [ ] Mask khác polygon; findContours + Douglas–Peucker
- [ ] Các cỡ YOLO (n/s/m/l/x) đánh đổi tốc độ–chính xác
- [ ] YOLO-World là gì (lớp mở)
- [ ] Fine-tune và Active Learning là gì (ở mức ý tưởng)

Hiểu hết checklist này = đủ nền để cùng Tech Lead cải tiến hệ thống có cơ sở khoa học.
