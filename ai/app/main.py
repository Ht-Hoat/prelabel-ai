"""
AI Service - FastAPI.

/ai/detect  -> YOLOv8 (yolov8n) object detection.
/ai/segment -> FastSAM (Ultralytics) interactive segmentation: point/box
               prompt -> mask -> polygon (app/geometry.py: findContours +
               approxPolyDP / Douglas-Peucker).

Cả 2 model được nạp 1 lần khi khởi động app (module load), bọc trong
try/except: nếu thiếu package, không tải được weight (không có mạng), hoặc
lỗi bất kỳ khi nạp -> log cảnh báo và chạy ở chế độ MOCK (trả bbox/polygon
giả đúng format hợp đồng docs/API_CONTRACT.md) để service luôn khởi động và
demo được end-to-end.

Ép chế độ mock (bỏ qua model thật) bằng biến môi trường: AI_USE_MOCK=1.

Chạy dev:  uvicorn app.main:app --reload --port 8000
"""
import logging
import math
import os
from io import BytesIO
from typing import List

import requests
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

from app.geometry import mask_to_polygon, simplify_polygon
from app.schemas import (
    Box,
    Detection,
    DetectRequest,
    DetectResponse,
    HealthResponse,
    SegmentRequest,
    SegmentResponse,
    SmartSegmentRequest,
    SmartSegmentResponse,
    UncertaintyResponse,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ai-service")

app = FastAPI(
    title="PreLabel-AI :: AI Service",
    description="Object detection (YOLOv8) + interactive segmentation (FastSAM). "
    "Tự động fallback sang mock nếu model thật không nạp được.",
    version="0.2.0",
)

# CORS mở cho dev; production sẽ siết lại theo domain thật.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Nạp model thật (1 lần khi module load) — có fallback mock khi lỗi.
# ---------------------------------------------------------------------------
AI_USE_MOCK = os.getenv("AI_USE_MOCK", "0") == "1"

# Tên file weight: ultralytics tự tải về nếu chưa có trong thư mục làm việc.
YOLO_WEIGHTS = os.getenv("YOLO_WEIGHTS", "yolov8n.pt")
FASTSAM_WEIGHTS = os.getenv("FASTSAM_WEIGHTS", "FastSAM-s.pt")

_yolo_model = None
_fastsam_model = None
MODELS_LOADED = False

if AI_USE_MOCK:
    logger.info("AI_USE_MOCK=1 -> chạy chế độ MOCK, không nạp model thật.")
else:
    try:
        from ultralytics import FastSAM, YOLO

        _yolo_model = YOLO(YOLO_WEIGHTS)
        _fastsam_model = FastSAM(FASTSAM_WEIGHTS)
        MODELS_LOADED = True
        logger.info(
            "Đã nạp model thật: YOLOv8=%s, FastSAM=%s", YOLO_WEIGHTS, FASTSAM_WEIGHTS
        )
    except Exception as exc:  # noqa: BLE001 - bất kỳ lỗi nạp model đều fallback mock
        logger.warning(
            "Không nạp được model AI thật (%s). Fallback sang chế độ MOCK.", exc
        )
        _yolo_model = None
        _fastsam_model = None
        MODELS_LOADED = False


def _download_image(url: str) -> Image.Image:
    """Tải ảnh từ URL (MinIO presigned hoặc public) và mở bằng PIL (RGB)."""
    resp = requests.get(url, timeout=15)
    resp.raise_for_status()
    return Image.open(BytesIO(resp.content)).convert("RGB")


@app.get("/health", response_model=HealthResponse)
async def health():
    """Health check cho docker-compose và cho Backend gọi kiểm tra AI sống."""
    return HealthResponse(
        status="ok",
        service="ai-service",
        modelsLoaded=MODELS_LOADED,
    )


# ---------------------------------------------------------------------------
# /ai/detect
# ---------------------------------------------------------------------------
def _mock_detections(req: DetectRequest) -> List[Detection]:
    mock = [
        Detection(label="person", confidence=0.91, box=Box(x=120, y=80, width=200, height=350)),
        Detection(label="dog", confidence=0.78, box=Box(x=400, y=260, width=180, height=140)),
    ]
    if req.targetClasses:
        mock = [d for d in mock if d.label in req.targetClasses]
    return [d for d in mock if d.confidence >= req.confidence]


@app.post("/ai/detect", response_model=DetectResponse)
async def detect(req: DetectRequest):
    """
    Phát hiện vật thể bằng YOLOv8 (yolov8n): tải ảnh từ req.imageUrl, chạy
    inference, map kết quả sang list Detection (box theo pixel ảnh gốc —
    YOLO trả toạ độ đúng theo kích thước ảnh input nên không cần quy đổi).

    Nếu model chưa nạp được, hoặc bất kỳ bước nào ở trên lỗi (URL sai, ảnh
    hỏng, timeout mạng...), fallback sang mock để luôn trả response hợp lệ.
    """
    if _yolo_model is None:
        return DetectResponse(detections=_mock_detections(req))

    try:
        image = _download_image(req.imageUrl)
        results = _yolo_model.predict(image, conf=req.confidence, verbose=False)

        detections: List[Detection] = []
        for result in results:
            names = result.names
            if result.boxes is None:
                continue
            for box in result.boxes:
                label = names[int(box.cls[0])]
                if req.targetClasses and label not in req.targetClasses:
                    continue
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                detections.append(
                    Detection(
                        label=label,
                        confidence=float(box.conf[0]),
                        box=Box(x=x1, y=y1, width=x2 - x1, height=y2 - y1),
                    )
                )
        return DetectResponse(detections=detections)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Detect thật lỗi (%s) -> fallback mock cho request này.", exc)
        return DetectResponse(detections=_mock_detections(req))


# ---------------------------------------------------------------------------
# /ai/segment
# ---------------------------------------------------------------------------
def _mock_polygon(req: SegmentRequest) -> List[List[float]]:
    if req.point:
        cx, cy = req.point[0], req.point[1]
    elif req.box:
        # box = [x, y, width, height] (mảng, đúng hợp đồng)
        x, y, w, h = req.box
        cx, cy = x + w / 2, y + h / 2
    else:
        cx, cy = 100.0, 100.0
    r = 60.0
    return [[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r]]


@app.post("/ai/segment", response_model=SegmentResponse)
async def segment(req: SegmentRequest):
    """
    Phân đoạn tương tác bằng FastSAM: nhận prompt point [x,y] hoặc box, chạy
    model để ra mask nhị phân cùng kích thước ảnh gốc, rồi dùng
    geometry.mask_to_polygon() (cv2.findContours + cv2.approxPolyDP) để
    chuyển mask -> polygon gọn theo pixel ảnh gốc.

    Fallback mock nếu model chưa nạp được, không có mask hợp lệ, hoặc lỗi
    bất kỳ (tải ảnh, inference...).
    """
    if _fastsam_model is None:
        return SegmentResponse(polygon=_mock_polygon(req))

    try:
        image = _download_image(req.imageUrl)

        prompt_kwargs = {}
        if req.point:
            prompt_kwargs["points"] = [req.point]
            prompt_kwargs["labels"] = [1]
        elif req.box:
            # box = [x, y, width, height] -> bbox [x1, y1, x2, y2] cho FastSAM
            x, y, w, h = req.box
            prompt_kwargs["bboxes"] = [[x, y, x + w, y + h]]

        results = _fastsam_model.predict(
            image, device="cpu", verbose=False, **prompt_kwargs
        )

        r = results[0] if results else None
        if r is None or r.masks is None or len(r.masks.xy) == 0:
            return SegmentResponse(polygon=_mock_polygon(req))

        # masks.xy = đường viền theo ĐÚNG pixel ảnh gốc (ultralytics đã map về ảnh
        # gốc) -> không lệch tỉ lệ. Chỉ cần rút gọn đỉnh bằng Douglas-Peucker.
        polygon = simplify_polygon(r.masks.xy[0])
        if polygon is None:
            return SegmentResponse(polygon=_mock_polygon(req))
        return SegmentResponse(polygon=polygon)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Segment thật lỗi (%s) -> fallback mock cho request này.", exc)
        return SegmentResponse(polygon=_mock_polygon(req))


# ---------------------------------------------------------------------------
# /ai/smart-segment  (SAM tạo polygon + YOLO tự đoán tên lớp)
# ---------------------------------------------------------------------------
def _yolo_label_at_point(image, px, py):
    """Chạy YOLO, trả TÊN LỚP của box nhỏ nhất CHỨA điểm (px, py); None nếu không có."""
    if _yolo_model is None:
        return None
    try:
        yres = _yolo_model.predict(image, conf=0.25, verbose=False)[0]
        names = yres.names
        best = None  # (diện tích, tên lớp)
        for b in (yres.boxes or []):
            x1, y1, x2, y2 = b.xyxy[0].tolist()
            if x1 <= px <= x2 and y1 <= py <= y2:
                area = (x2 - x1) * (y2 - y1)
                if best is None or area < best[0]:
                    best = (area, names[int(b.cls[0])])
        return best[1] if best else None
    except Exception:  # noqa: BLE001
        return None


@app.post("/ai/smart-segment", response_model=SmartSegmentResponse)
async def smart_segment(req: SmartSegmentRequest):
    """
    Click 1 điểm -> FastSAM tạo polygon + YOLO tự đoán TÊN LỚP của vật tại điểm đó.
    Sửa đúng vụ "click con chó lại ra nhãn person": lớp lấy từ box YOLO chứa điểm.
    """
    seg_req = SegmentRequest(imageUrl=req.imageUrl, point=req.point)
    if _fastsam_model is None:
        return SmartSegmentResponse(polygon=_mock_polygon(seg_req), label=None)
    try:
        image = _download_image(req.imageUrl)
        label = _yolo_label_at_point(image, req.point[0], req.point[1])
        results = _fastsam_model.predict(
            image, device="cpu", verbose=False, points=[req.point], labels=[1]
        )
        r = results[0] if results else None
        if r is None or r.masks is None or len(r.masks.xy) == 0:
            return SmartSegmentResponse(polygon=_mock_polygon(seg_req), label=label)
        polygon = simplify_polygon(r.masks.xy[0]) or _mock_polygon(seg_req)
        return SmartSegmentResponse(polygon=polygon, label=label)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Smart-segment lỗi (%s) -> fallback mock.", exc)
        return SmartSegmentResponse(polygon=_mock_polygon(seg_req), label=None)


# ---------------------------------------------------------------------------
# /ai/uncertainty  (độ bất định cho Active Learning)
# ---------------------------------------------------------------------------
@app.post("/ai/uncertainty", response_model=UncertaintyResponse)
async def uncertainty(req: DetectRequest):
    """Entropy trung bình theo độ tự tin các box. Cao = model lúng túng -> gán trước."""
    if _yolo_model is None:
        return UncertaintyResponse(uncertainty=1.0, numBoxes=0)
    try:
        image = _download_image(req.imageUrl)
        r = _yolo_model.predict(image, conf=req.confidence, verbose=False)[0]
        confs = [float(c) for c in r.boxes.conf] if r.boxes is not None else []
        if not confs:
            return UncertaintyResponse(uncertainty=1.0, numBoxes=0)
        total = 0.0
        for p in confs:
            p = min(max(p, 1e-6), 1 - 1e-6)
            total += -(p * math.log(p) + (1 - p) * math.log(1 - p))
        return UncertaintyResponse(uncertainty=total / len(confs), numBoxes=len(confs))
    except Exception as exc:  # noqa: BLE001
        logger.warning("Uncertainty lỗi (%s).", exc)
        return UncertaintyResponse(uncertainty=1.0, numBoxes=0)
