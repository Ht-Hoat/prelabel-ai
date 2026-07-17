<script setup lang="ts">
// Workspace canvas gán nhãn — trái tim của Frontend.
// Hỗ trợ: vẽ BBOX + POLYGON, click-to-segment (AI/SAM), auto-detect (YOLO),
// lưu qua REST, đồng bộ realtime (Socket.IO), presence.
//
// Nguyên tắc toạ độ (docs/DATA_MODEL.md): annotation LUÔN lưu theo pixel ảnh gốc.
// Canvas chỉ scale khi hiển thị -> mọi toạ độ chuột phải quy đổi qua canvasToImage().
import { ref, reactive, onMounted, onBeforeUnmount, computed } from 'vue'
import { useRoute } from 'vue-router'
import Konva from 'konva'
import { useApi } from '~/composables/useApi'
import { useSocket } from '~/composables/useSocket'
import { useAuth } from '~/composables/useAuth'
import { canvasToImage, clampToImage, fitScale, type Point } from '~/utils/coords'
import type { Annotation, Label, PresenceUser } from '~/types'

definePageMeta({ middleware: 'auth', layout: false })

const route = useRoute()
const projectId = Number(route.params.id)
const imageId = Number(route.params.imageId)
const api = useApi()
const socket = useSocket()
const { user } = useAuth()

// --- Trạng thái canvas ---
const containerRef = ref<HTMLDivElement | null>(null)
type Tool = 'bbox' | 'polygon' | 'segment' | 'pan'
const tool = ref<Tool>('bbox')
const labels = ref<Label[]>([])
const activeLabelId = ref<number | null>(null)
const annotations = ref<Annotation[]>([])
const presence = ref<PresenceUser[]>([])
const status = ref('')
const imageUrl = ref('')

let stage: Konva.Stage
let imageLayer: Konva.Layer
let shapeLayer: Konva.Layer
let bgImage: Konva.Image
const view = reactive({ scale: 1, offsetX: 0, offsetY: 0, imgW: 0, imgH: 0 })

// Polygon đang vẽ dở (danh sách điểm theo toạ độ ảnh gốc).
const polyPoints = ref<Point[]>([])

const activeLabel = computed(() => labels.value.find(l => l.id === activeLabelId.value) || null)

// ---------- Khởi tạo ----------
onMounted(async () => {
  await loadMeta()
  initStage()
  await loadImage()
  await loadAnnotations()
  connectRealtime()
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  socket.disconnect(imageId)
  window.removeEventListener('keydown', onKey)
  stage?.destroy()
})

async function loadMeta() {
  const p = await api.get<{ labels: Label[] }>(`/projects/${projectId}`)
  labels.value = p.labels || []
  if (labels.value.length) activeLabelId.value = labels.value[0].id
}

function initStage() {
  const el = containerRef.value!
  stage = new Konva.Stage({ container: el, width: el.clientWidth, height: el.clientHeight })
  imageLayer = new Konva.Layer()
  shapeLayer = new Konva.Layer()
  stage.add(imageLayer)
  stage.add(shapeLayer)

  stage.on('mousedown', onMouseDown)
  stage.on('mousemove', onMouseMove)
  stage.on('mouseup', onMouseUp)
  // Zoom bằng lăn chuột (quanh con trỏ).
  stage.on('wheel', onWheel)
}

async function loadImage() {
  const img = await api.get<{ url: string, width: number, height: number }>(`/images/${imageId}`)
  imageUrl.value = img.url
  await new Promise<void>((resolve) => {
    const el = new window.Image()
    el.crossOrigin = 'anonymous'
    el.onload = () => {
      view.imgW = img.width || el.naturalWidth
      view.imgH = img.height || el.naturalHeight
      const s = fitScale(stage.width(), stage.height(), view.imgW, view.imgH)
      view.scale = s
      view.offsetX = (stage.width() - view.imgW * s) / 2
      view.offsetY = (stage.height() - view.imgH * s) / 2
      bgImage = new Konva.Image({ image: el, x: view.offsetX, y: view.offsetY, width: view.imgW * s, height: view.imgH * s })
      imageLayer.add(bgImage)
      imageLayer.draw()
      resolve()
    }
    el.src = img.url
  })
}

async function loadAnnotations() {
  annotations.value = await api.get<Annotation[]>(`/annotations?imageId=${imageId}`)
  redraw()
}

// ---------- Vẽ lại toàn bộ annotation ----------
function labelColor(labelId: number) {
  return labels.value.find(l => l.id === labelId)?.colorHex || '#FF3B30'
}

function redraw() {
  shapeLayer.destroyChildren()
  for (const ann of annotations.value) {
    const color = labelColor(ann.labelId)
    if (ann.type === 'bbox' && ann.dataJson.type === 'bbox') {
      const d = ann.dataJson
      shapeLayer.add(new Konva.Rect({
        x: view.offsetX + d.x * view.scale,
        y: view.offsetY + d.y * view.scale,
        width: d.width * view.scale,
        height: d.height * view.scale,
        stroke: color,
        strokeWidth: 2,
        dash: ann.source === 'AI' ? [6, 4] : undefined,
      }))
    }
    else if (ann.type === 'polygon' && ann.dataJson.type === 'polygon') {
      const flat = ann.dataJson.points.flatMap(([x, y]) => [
        view.offsetX + x * view.scale,
        view.offsetY + y * view.scale,
      ])
      shapeLayer.add(new Konva.Line({
        points: flat,
        stroke: color,
        strokeWidth: 2,
        closed: true,
        fill: color + '22',
        dash: ann.source === 'AI' ? [6, 4] : undefined,
      }))
    }
  }
  drawPolygonInProgress()
  shapeLayer.draw()
}

function drawPolygonInProgress() {
  if (!polyPoints.value.length) return
  const flat = polyPoints.value.flatMap(p => [
    view.offsetX + p.x * view.scale,
    view.offsetY + p.y * view.scale,
  ])
  shapeLayer.add(new Konva.Line({ points: flat, stroke: '#007AFF', strokeWidth: 2, dash: [4, 4] }))
  polyPoints.value.forEach((p) => {
    shapeLayer.add(new Konva.Circle({
      x: view.offsetX + p.x * view.scale,
      y: view.offsetY + p.y * view.scale,
      radius: 4,
      fill: '#007AFF',
    }))
  })
}

// ---------- Tương tác chuột ----------
let drawing = false
let startImg: Point | null = null
let tempRect: Konva.Rect | null = null

function pointerImageCoord(): Point {
  const pos = stage.getPointerPosition()!
  const raw = canvasToImage({ x: pos.x, y: pos.y }, view.scale, view.offsetX, view.offsetY)
  return clampToImage(raw, view.imgW, view.imgH)
}

function onMouseDown() {
  if (!activeLabelId.value && tool.value !== 'segment') {
    status.value = 'Hãy chọn hoặc tạo một nhãn trước.'
    return
  }
  const p = pointerImageCoord()

  if (tool.value === 'bbox') {
    drawing = true
    startImg = p
    tempRect = new Konva.Rect({
      x: stage.getPointerPosition()!.x,
      y: stage.getPointerPosition()!.y,
      width: 0, height: 0,
      stroke: activeLabel.value?.colorHex || '#FF3B30',
      strokeWidth: 2,
    })
    shapeLayer.add(tempRect)
  }
  else if (tool.value === 'polygon') {
    polyPoints.value.push(p)
    redraw()
  }
  else if (tool.value === 'segment') {
    runSegment(p)
  }
}

function onMouseMove() {
  if (tool.value === 'bbox' && drawing && startImg && tempRect) {
    const cur = stage.getPointerPosition()!
    const startCanvas = {
      x: view.offsetX + startImg.x * view.scale,
      y: view.offsetY + startImg.y * view.scale,
    }
    tempRect.setAttrs({
      x: Math.min(startCanvas.x, cur.x),
      y: Math.min(startCanvas.y, cur.y),
      width: Math.abs(cur.x - startCanvas.x),
      height: Math.abs(cur.y - startCanvas.y),
    })
    shapeLayer.batchDraw()
  }
}

async function onMouseUp() {
  if (tool.value === 'bbox' && drawing && startImg) {
    drawing = false
    const end = pointerImageCoord()
    const x = Math.min(startImg.x, end.x)
    const y = Math.min(startImg.y, end.y)
    const width = Math.abs(end.x - startImg.x)
    const height = Math.abs(end.y - startImg.y)
    tempRect?.destroy()
    tempRect = null
    startImg = null
    if (width < 3 || height < 3) { redraw(); return } // bỏ click nhầm
    await saveAnnotation('bbox', { type: 'bbox', x, y, width, height })
  }
}

// Double-click để đóng polygon.
function onDblClick() {
  if (tool.value === 'polygon' && polyPoints.value.length >= 3) {
    const points = polyPoints.value.map(p => [p.x, p.y]) as [number, number][]
    polyPoints.value = []
    saveAnnotation('polygon', { type: 'polygon', points })
  }
}

function onWheel(e: Konva.KonvaEventObject<WheelEvent>) {
  e.evt.preventDefault()
  const scaleBy = 1.05
  const oldScale = view.scale
  const pointer = stage.getPointerPosition()!
  // Toạ độ ảnh tại con trỏ trước khi zoom (giữ nguyên điểm này sau zoom).
  const imgAtPointer = canvasToImage({ x: pointer.x, y: pointer.y }, view.scale, view.offsetX, view.offsetY)
  const newScale = e.evt.deltaY > 0 ? oldScale / scaleBy : oldScale * scaleBy
  view.scale = newScale
  view.offsetX = pointer.x - imgAtPointer.x * newScale
  view.offsetY = pointer.y - imgAtPointer.y * newScale
  bgImage.setAttrs({
    x: view.offsetX, y: view.offsetY,
    width: view.imgW * newScale, height: view.imgH * newScale,
  })
  imageLayer.batchDraw()
  redraw()
}

// ---------- Lưu / xoá annotation ----------
async function saveAnnotation(type: 'bbox' | 'polygon', dataJson: any) {
  if (!activeLabelId.value) { status.value = 'Chưa chọn nhãn.'; return }
  try {
    const created = await api.post<Annotation>(`/annotations?imageId=${imageId}`, {
      labelId: activeLabelId.value,
      type,
      dataJson,
    })
    // Không tự push — chờ event realtime để tránh nhân đôi (server broadcast cả cho người tạo).
    // Nhưng để phản hồi tức thì nếu socket chậm, vẫn thêm nếu chưa có.
    if (!annotations.value.find(a => a.id === created.id)) {
      annotations.value.push(created)
      redraw()
    }
    status.value = `Đã lưu ${type}.`
  }
  catch (e: any) {
    status.value = e?.data?.message || e?.message || 'Lưu thất bại'
    redraw()
  }
}

async function deleteAnnotation(id: number) {
  try {
    await api.del(`/annotations/${id}`)
    annotations.value = annotations.value.filter(a => a.id !== id)
    redraw()
  }
  catch (e: any) {
    status.value = e?.message || 'Xoá thất bại'
  }
}

// ---------- AI ----------
async function runSegment(point: Point) {
  status.value = 'Đang phân đoạn (SAM)...'
  try {
    const res = await api.post<{ type: string, dataJson: { type: string, points: number[][] } }>(
      `/images/${imageId}/segment`,
      { point: [Math.round(point.x), Math.round(point.y)] },
    )
    const points = res.dataJson.points as [number, number][]
    if (points?.length >= 3) {
      await saveAnnotation('polygon', { type: 'polygon', points })
      status.value = 'SAM tạo polygon xong.'
    }
    else { status.value = 'SAM không trả về vùng hợp lệ.' }
  }
  catch (e: any) {
    status.value = e?.data?.message || 'Segment lỗi'
  }
}

async function runAutoDetect() {
  status.value = 'Đang chạy YOLO...'
  try {
    await api.post(`/images/${imageId}/auto-detect`, { confidence: 0.4 })
    await loadAnnotations()
    status.value = 'Auto-detect xong.'
  }
  catch (e: any) {
    status.value = e?.data?.message || 'Auto-detect lỗi'
  }
}

// ---------- Realtime ----------
function connectRealtime() {
  socket.connect(imageId, {
    onCreated: (a) => {
      if (!annotations.value.find(x => x.id === a.id)) { annotations.value.push(a); redraw() }
    },
    onUpdated: (a) => {
      const i = annotations.value.findIndex(x => x.id === a.id)
      if (i >= 0) { annotations.value[i] = a; redraw() }
    },
    onDeleted: (id) => {
      annotations.value = annotations.value.filter(x => x.id !== id)
      redraw()
    },
    onPresence: (users) => { presence.value = users },
  })
}

// ---------- Bàn phím ----------
function onKey(e: KeyboardEvent) {
  if (e.key === 'b') tool.value = 'bbox'
  else if (e.key === 'g') tool.value = 'polygon'
  else if (e.key === 's') tool.value = 'segment'
  else if (e.key === 'Escape') { polyPoints.value = []; redraw() }
  else if (e.key === 'Enter') onDblClick()
}
</script>

<template>
  <div class="workspace">
    <!-- Thanh công cụ -->
    <aside class="toolbar">
      <NuxtLink :to="`/projects/${projectId}`" class="back">←</NuxtLink>
      <button :class="{ active: tool === 'bbox' }" title="Bounding box (b)" @click="tool = 'bbox'">▭ Box</button>
      <button :class="{ active: tool === 'polygon' }" title="Polygon (g)" @click="tool = 'polygon'">⬡ Polygon</button>
      <button :class="{ active: tool === 'segment' }" title="Click-to-segment SAM (s)" @click="tool = 'segment'">✨ SAM</button>
      <button title="Auto-detect YOLO" @click="runAutoDetect">🤖 YOLO</button>

      <div class="section">Nhãn</div>
      <select v-model.number="activeLabelId">
        <option v-for="l in labels" :key="l.id" :value="l.id">{{ l.name }}</option>
      </select>
      <span v-if="!labels.length" class="muted">Chưa có nhãn — thêm ở trang project.</span>

      <div class="section">Đang xem ({{ presence.length }})</div>
      <div class="presence">
        <span v-for="u in presence" :key="u.id" class="dot" :title="u.fullName">{{ u.fullName?.[0] || '?' }}</span>
      </div>

      <div class="section">Annotation ({{ annotations.length }})</div>
      <ul class="ann-list">
        <li v-for="a in annotations" :key="a.id">
          <span class="tag" :style="{ background: labelColor(a.labelId) }">{{ a.type }}</span>
          <span v-if="a.source === 'AI'" class="ai">AI</span>
          <button class="del" @click="deleteAnnotation(a.id)">✕</button>
        </li>
      </ul>

      <p class="hint">Phím tắt: b/g/s đổi công cụ · Enter đóng polygon · Esc huỷ</p>
    </aside>

    <!-- Canvas -->
    <div class="canvas-wrap">
      <div ref="containerRef" class="canvas" @dblclick="onDblClick" />
      <div class="statusbar">{{ status }}</div>
    </div>
  </div>
</template>

<style scoped>
.workspace { display: flex; height: 100vh; font-family: system-ui, sans-serif; }
.toolbar { width: 240px; background: #1e1e1e; color: #eee; padding: 12px; display: flex; flex-direction: column; gap: 8px; overflow-y: auto; }
.back { color: #aaa; text-decoration: none; font-size: 20px; }
.toolbar button { text-align: left; padding: 8px 12px; border-radius: 6px; border: 1px solid #444; background: #2a2a2a; color: #eee; cursor: pointer; }
.toolbar button.active { background: #007AFF; border-color: #007AFF; }
.section { margin-top: 12px; font-size: 12px; text-transform: uppercase; color: #888; }
select { padding: 6px; border-radius: 6px; background: #2a2a2a; color: #eee; border: 1px solid #444; }
.presence { display: flex; gap: 4px; flex-wrap: wrap; }
.dot { width: 26px; height: 26px; border-radius: 50%; background: #007AFF; color: #fff; display: grid; place-items: center; font-size: 12px; }
.ann-list { list-style: none; padding: 0; margin: 0; max-height: 200px; overflow-y: auto; }
.ann-list li { display: flex; align-items: center; gap: 6px; padding: 4px 0; }
.tag { padding: 2px 8px; border-radius: 4px; color: #fff; font-size: 11px; }
.ai { font-size: 10px; background: #22C55E; color: #fff; padding: 1px 5px; border-radius: 4px; }
.del { margin-left: auto; padding: 2px 6px !important; background: transparent !important; border: none !important; color: #f66 !important; }
.hint { font-size: 11px; color: #777; margin-top: auto; }
.muted { color: #888; font-size: 12px; }
.canvas-wrap { flex: 1; display: flex; flex-direction: column; background: #333; }
.canvas { flex: 1; }
.statusbar { height: 28px; background: #222; color: #9f9; font-size: 12px; padding: 4px 12px; }
</style>
