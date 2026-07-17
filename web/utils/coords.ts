// Quy đổi toạ độ canvas <-> ảnh gốc.
// Theo docs/DATA_MODEL.md mục 4: annotation LUÔN lưu theo pixel ảnh gốc.
// scale/offsetX/offsetY là trạng thái zoom+pan hiện tại của canvas (do component quản lý).

export interface Point {
  x: number
  y: number
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/** canvas (đã zoom/pan) -> pixel ảnh gốc. Dùng khi LƯU toạ độ. */
export function canvasToImage(point: Point, scale: number, offsetX: number, offsetY: number): Point {
  return {
    x: (point.x - offsetX) / scale,
    y: (point.y - offsetY) / scale,
  }
}

/** pixel ảnh gốc -> canvas (đã zoom/pan). Dùng khi HIỂN THỊ. */
export function imageToCanvas(point: Point, scale: number, offsetX: number, offsetY: number): Point {
  return {
    x: point.x * scale + offsetX,
    y: point.y * scale + offsetY,
  }
}

/** Ép toạ độ ảnh vào trong biên [0, width] x [0, height] trước khi lưu. */
export function clampToImage(point: Point, imgW: number, imgH: number): Point {
  return {
    x: clamp(point.x, 0, imgW),
    y: clamp(point.y, 0, imgH),
  }
}

/** Hệ số scale để ảnh vừa khít khung hiển thị (fit-to-screen), dùng làm mốc zoom = 100%. */
export function fitScale(containerW: number, containerH: number, imgW: number, imgH: number): number {
  if (imgW <= 0 || imgH <= 0 || containerW <= 0 || containerH <= 0) return 1
  return Math.min(containerW / imgW, containerH / imgH)
}
