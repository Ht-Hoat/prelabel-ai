"""
geometry.py — chuyển segmentation mask (ảnh nhị phân) thành polygon gọn.

Dùng cho /ai/segment: SAM/MobileSAM trả về mask dạng ảnh (mỗi pixel 0/1 = có
thuộc vật thể hay không), nhưng hợp đồng API (docs/DATA_MODEL.md) yêu cầu
polygon dạng danh sách điểm [[x, y], ...] theo pixel ảnh gốc. Hai bước:

1) cv2.findContours — dò biên vùng mask=1.
   Trả về danh sách "contour" (mỗi contour là 1 mảng điểm bám sát biên pixel
   của 1 vùng liên thông). Nếu mask có nhiều vùng rời rạc hoặc nhiễu, ta chỉ
   giữ contour có diện tích lớn nhất — coi đó là đối tượng chính người dùng
   muốn khoanh (click/box chỉ nhắm vào 1 vật).

2) cv2.approxPolyDP — thuật toán Ramer–Douglas–Peucker.
   Contour thô từ bước 1 có thể có hàng trăm/nghìn điểm (bám theo từng pixel),
   không phù hợp để lưu DB hay cho người dùng chỉnh sửa trên canvas. Ý tưởng
   của Douglas–Peucker:
     - Nối điểm đầu và điểm cuối của đường bằng 1 đoạn thẳng.
     - Tìm điểm trên đường nằm xa đoạn thẳng đó nhất, đo khoảng cách.
     - Nếu khoảng cách > epsilon: giữ lại điểm đó làm điểm chia, đệ quy xử lý
       tiếp 2 nửa đường (trước và sau điểm chia).
     - Nếu khoảng cách <= epsilon: bỏ hết điểm trung gian, xấp xỉ cả đoạn
       bằng đường thẳng nối 2 đầu.
   Kết quả là polygon ít điểm hơn nhiều nhưng vẫn bám sát hình dạng gốc trong
   phạm vi sai số epsilon. epsilon được tính theo tỉ lệ chu vi contour
   (epsilon_ratio * perimeter) để tự thích ứng theo kích thước vật thể: vật
   to thì epsilon (tuyệt đối) lớn hơn, vật nhỏ thì epsilon nhỏ hơn, tránh vật
   nhỏ bị "bóp" mất hình dạng.
"""
from typing import List, Optional

import cv2
import numpy as np


def mask_to_polygon(
    mask: np.ndarray,
    epsilon_ratio: float = 0.005,
    min_points: int = 3,
) -> Optional[List[List[float]]]:
    """
    Chuyển 1 mask nhị phân thành 1 polygon [[x, y], ...].

    Args:
        mask: ảnh 2D (H, W), giá trị > 0 coi là thuộc vật thể. Không yêu cầu
            dtype cụ thể (bool/uint8/float đều được) — hàm tự nhị phân hoá.
            Mask phải cùng kích thước (pixel) với ảnh gốc; việc resize mask
            từ độ phân giải của model về độ phân giải ảnh gốc là trách nhiệm
            của phía gọi (main.py), không phải của hàm này.
        epsilon_ratio: tỉ lệ epsilon/chu vi contour dùng cho approxPolyDP.
            Giá trị khuyến nghị 0.002–0.01; mặc định 0.005 (0.5% chu vi).
        min_points: số điểm tối thiểu để coi là 1 polygon hợp lệ (đúng
            ràng buộc DATA_MODEL.md: tối thiểu 3 điểm).

    Returns:
        Danh sách [[x, y], ...] (pixel ảnh gốc, chưa đóng vòng — điểm cuối
        không lặp lại điểm đầu, đúng quy ước trong DATA_MODEL.md), hoặc
        None nếu mask trống / không tìm được contour hợp lệ.
    """
    if mask is None or mask.size == 0:
        return None

    binary = (mask > 0).astype(np.uint8) * 255

    contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None

    # Vùng liên thông lớn nhất = đối tượng chính.
    largest = max(contours, key=cv2.contourArea)
    if cv2.contourArea(largest) <= 0:
        return None

    perimeter = cv2.arcLength(largest, closed=True)
    epsilon = max(epsilon_ratio * perimeter, 1.0)
    approx = cv2.approxPolyDP(largest, epsilon, closed=True)

    points = approx.reshape(-1, 2).tolist()
    if len(points) < min_points:
        # epsilon giảm quá tay (vật quá nhỏ / góc quá đơn giản) -> lùi về
        # contour gốc (chưa giảm điểm) để không mất hẳn hình dạng.
        points = largest.reshape(-1, 2).tolist()
        if len(points) < min_points:
            return None

    return [[float(x), float(y)] for x, y in points]


def simplify_polygon(
    points,
    epsilon_ratio: float = 0.005,
    min_points: int = 3,
) -> Optional[List[List[float]]]:
    """
    Rút gọn một đường viền CÓ SẴN (danh sách [x, y] theo pixel ảnh gốc) bằng
    Ramer–Douglas–Peucker. Dùng khi model (FastSAM/ultralytics) đã trả về polygon
    theo toạ độ ảnh gốc (masks.xy) — không cần dò contour lại, chỉ giảm số đỉnh.
    """
    if points is None or len(points) < min_points:
        return None
    cnt = np.asarray(points, dtype=np.float32).reshape(-1, 1, 2)
    if cv2.contourArea(cnt) <= 0:
        return None
    perimeter = cv2.arcLength(cnt, closed=True)
    epsilon = max(epsilon_ratio * perimeter, 1.0)
    approx = cv2.approxPolyDP(cnt, epsilon, closed=True)
    pts = approx.reshape(-1, 2).tolist()
    if len(pts) < min_points:
        pts = np.asarray(points, dtype=np.float32).reshape(-1, 2).tolist()
        if len(pts) < min_points:
            return None
    return [[float(x), float(y)] for x, y in pts]
