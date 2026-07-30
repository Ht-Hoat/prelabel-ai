"""
Pydantic schemas cho AI service.

Các schema này PHẢN ÁNH ĐÚNG hợp đồng trong docs/API_CONTRACT.md (mục AI API).
Toạ độ trả về LUÔN theo pixel của ẢNH GỐC (không phải toạ độ canvas).

Người phụ trách: Trí (AI Service).
Trong Milestone 0 các endpoint trả dữ liệu mock đúng format này để cả hệ thống
chạy được end-to-end. Sang Milestone 1-2 sẽ thay phần thân bằng YOLOv8 + SAM thật.
"""
from typing import List, Optional
from pydantic import BaseModel, Field


# ---------- /ai/detect ----------
class DetectRequest(BaseModel):
    imageUrl: str = Field(..., description="URL ảnh (MinIO presigned hoặc public)")
    confidence: float = Field(0.5, ge=0.0, le=1.0, description="Ngưỡng tin cậy")
    targetClasses: Optional[List[str]] = Field(
        None, description="Lọc theo danh sách class; None = lấy tất cả"
    )


class Box(BaseModel):
    """Bounding box theo pixel ảnh gốc, format {x, y, width, height}."""
    x: float
    y: float
    width: float
    height: float


class Detection(BaseModel):
    label: str
    confidence: float
    box: Box


class DetectResponse(BaseModel):
    detections: List[Detection]


# ---------- /ai/segment ----------
class SegmentRequest(BaseModel):
    imageUrl: str = Field(..., description="URL ảnh")
    # SAM prompt: hoặc là 1 điểm click, hoặc là 1 box gợi ý. Ít nhất một trong hai.
    point: Optional[List[float]] = Field(
        None, description="Điểm click [x, y] theo pixel ảnh gốc"
    )
    # Box gợi ý dạng mảng [x, y, width, height] theo pixel ảnh gốc — ĐÚNG hợp đồng
    # docs/API_CONTRACT.md mục 2.3 (backend gửi mảng, không phải object).
    box: Optional[List[float]] = Field(
        None, description="Box gợi ý [x, y, width, height] theo pixel ảnh gốc"
    )


class SegmentResponse(BaseModel):
    # polygon là mảng điểm [[x, y], ...] theo pixel ảnh gốc, đa giác kín.
    polygon: List[List[float]]


# ---------- /ai/smart-segment (SAM tạo polygon + YOLO tự đoán lớp) ----------
class SmartSegmentRequest(BaseModel):
    imageUrl: str = Field(..., description="URL ảnh")
    point: List[float] = Field(..., description="Điểm click [x, y] theo pixel ảnh gốc")


class SmartSegmentResponse(BaseModel):
    polygon: List[List[float]]
    label: Optional[str] = Field(None, description="Tên lớp YOLO đoán được (nếu có), vd 'car'")


# ---------- /ai/uncertainty (độ bất định cho Active Learning) ----------
class UncertaintyResponse(BaseModel):
    uncertainty: float
    numBoxes: int


# ---------- /health ----------
class HealthResponse(BaseModel):
    status: str
    service: str
    modelsLoaded: bool
