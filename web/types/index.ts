// Kiểu dữ liệu chung cho toàn Frontend.
// Đồng bộ với docs/API_CONTRACT.md và docs/DATA_MODEL.md — KHÔNG tự đổi shape ở đây,
// nếu backend đổi contract thì sửa lại đúng theo tài liệu rồi báo Lead.

export interface User {
  id: number
  email: string
  fullName: string
}

export interface Project {
  id: number
  name: string
  ownerId: number
  imageCount?: number
  labels?: Label[]
}

export interface Label {
  id: number
  name: string
  colorHex: string
}

export type ImageStatus = 'PENDING' | 'ANNOTATING' | 'AUTO_LABELED' | 'REVIEWED'

export interface ProjectImage {
  id: number
  objKey: string
  url?: string
  width: number
  height: number
  status: ImageStatus
}

export type AnnotationType = 'bbox' | 'polygon'
export type AnnotationSource = 'MANUAL' | 'AI'

export interface BBoxData {
  type: 'bbox'
  x: number
  y: number
  width: number
  height: number
}

export interface PolygonData {
  type: 'polygon'
  points: [number, number][]
}

export type AnnotationData = BBoxData | PolygonData

export interface Annotation {
  id: number
  imageId: number
  labelId: number
  type: AnnotationType
  dataJson: AnnotationData
  source: AnnotationSource
  confidence?: number | null
}

export interface PresenceUser {
  id: number
  fullName: string
}

// Khung response thống nhất của backend: { code, message, data }
export interface ApiEnvelope<T> {
  code: number
  message: string
  data: T
}
