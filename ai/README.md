# AI Service (`ai/`) — phụ trách: Trí

Object detection (YOLOv8) + interactive segmentation (FastSAM). Framework: **FastAPI**.

## Trạng thái hiện tại

- `/ai/detect` chạy **YOLOv8 (yolov8n) thật**: tải ảnh từ `imageUrl`, inference, trả bbox theo pixel ảnh gốc.
- `/ai/segment` chạy **FastSAM (Ultralytics) thật**: nhận prompt `point` hoặc `box`, ra mask, rồi
  `app/geometry.py` (`cv2.findContours` + `cv2.approxPolyDP` — thuật toán Douglas–Peucker) chuyển
  mask thành polygon theo pixel ảnh gốc.
- Nếu môi trường thiếu package (`ultralytics`/`torch`) hoặc không tải được weight, service **tự
  fallback sang mock** (log cảnh báo, trả bbox/polygon giả đúng format hợp đồng) — service luôn
  khởi động và demo được, không bao giờ crash vì thiếu model.
- Ép chế độ mock (bỏ qua model thật) bằng biến môi trường: `AI_USE_MOCK=1`.
- `/health` trả thêm `modelsLoaded` để Backend biết AI đang chạy model thật hay mock.

## Chạy dev (không Docker)
```bash
cd ai
python -m venv .venv
.venv\Scripts\activate        # Windows PowerShell
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Lần đầu chạy với model thật, `ultralytics` sẽ tự tải `yolov8n.pt` và `FastSAM-s.pt` (đặt trong
`ai/`, đã bị `.gitignore` qua rule `*.pt`) nếu chưa có sẵn — cần mạng ra `github.com`.

Chạy ở chế độ mock (không cần model/mạng):
```bash
# PowerShell
$env:AI_USE_MOCK = "1"
uvicorn app.main:app --reload --port 8000
```

Mở http://localhost:8000/docs (Swagger) để thử endpoint.

## Cấu trúc
```
ai/
├── app/
│   ├── __init__.py
│   ├── main.py       # FastAPI app: /health, /ai/detect, /ai/segment (+ fallback mock)
│   ├── schemas.py    # Pydantic models (request/response theo contract)
│   └── geometry.py   # mask_to_polygon(): findContours + approxPolyDP (Douglas–Peucker)
├── requirements.txt
├── Dockerfile
└── README.md
```

## Ví dụ curl

Health:
```bash
curl http://localhost:8000/health
# { "status": "ok", "service": "ai-service", "modelsLoaded": true }
```

Detect:
```bash
curl -X POST http://localhost:8000/ai/detect \
  -H "Content-Type: application/json" \
  -d '{"imageUrl":"https://ultralytics.com/images/bus.jpg","confidence":0.5}'
```

Segment (click point):
```bash
curl -X POST http://localhost:8000/ai/segment \
  -H "Content-Type: application/json" \
  -d '{"imageUrl":"https://ultralytics.com/images/bus.jpg","point":[300,400]}'
```

## Lưu ý
- Toạ độ trả về **luôn theo pixel ảnh gốc** (xem `../docs/DATA_MODEL.md`).
- Không sửa gì ngoài thư mục `ai/`.
- Không cần JWT — AI service chỉ được gọi nội bộ (Backend → AI) trong docker network.
