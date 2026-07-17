import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MinioService } from '../storage/minio.service';
import archiver from 'archiver';
import { PassThrough } from 'stream';

// Export dataset ra định dạng YOLO hoặc COCO, đóng gói ZIP rồi upload lên MinIO,
// trả về presigned download URL. Kế thừa ý tưởng ExportServiceImpl của đồ án gốc
// (chuẩn hoá toạ độ, sinh data.yaml cho YOLO) nhưng viết lại cho Node/TypeScript.
@Injectable()
export class ExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly minio: MinioService,
  ) {}

  async export(projectId: number, format: 'yolo' | 'coco'): Promise<{ downloadUrl: string }> {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!project) throw new NotFoundException('Project không tồn tại');

    const labels = await this.prisma.label.findMany({ where: { projectId } });
    const images = await this.prisma.image.findMany({
      where: { projectId, deletedAt: null },
    });
    const annotations = await this.prisma.annotation.findMany({
      where: { projectId, deletedAt: null },
    });

    // labelId -> index 0-based (YOLO cần class index liên tục).
    const labelIndex = new Map<number, number>();
    labels.forEach((l, i) => labelIndex.set(l.id, i));

    const buffer =
      format === 'yolo'
        ? await this.buildYolo(images, annotations, labels, labelIndex)
        : await this.buildCoco(images, annotations, labels, labelIndex);

    const objKey = `exports/project-${projectId}-${format}-${Date.now()}.zip`;
    await this.minio.uploadBuffer(objKey, buffer, 'application/zip');
    const downloadUrl = await this.minio.getPresignedGetUrl(objKey, 3600);
    return { downloadUrl };
  }

  // Gom stream archiver thành 1 Buffer.
  private zipToBuffer(build: (archive: archiver.Archiver) => void): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const archive = archiver('zip', { zlib: { level: 9 } });
      const stream = new PassThrough();
      const chunks: Buffer[] = [];
      stream.on('data', (c) => chunks.push(c as Buffer));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      archive.on('error', reject);
      archive.pipe(stream);
      build(archive);
      archive.finalize();
    });
  }

  // ---- YOLO ----
  // Mỗi ảnh 1 file .txt: "<class> <cx> <cy> <w> <h>" (toạ độ chuẩn hoá 0..1).
  // Polygon xuất theo YOLO-seg: "<class> x1 y1 x2 y2 ..." (cũng chuẩn hoá 0..1).
  private async buildYolo(
    images: any[],
    annotations: any[],
    labels: any[],
    labelIndex: Map<number, number>,
  ): Promise<Buffer> {
    return this.zipToBuffer((archive) => {
      const byImage = new Map<number, any[]>();
      for (const a of annotations) {
        if (!byImage.has(a.imageId)) byImage.set(a.imageId, []);
        byImage.get(a.imageId)!.push(a);
      }

      for (const img of images) {
        const w = img.width ?? 1;
        const h = img.height ?? 1;
        const lines: string[] = [];
        for (const a of byImage.get(img.id) ?? []) {
          const cls = labelIndex.get(a.labelId);
          if (cls === undefined) continue;
          const d = a.dataJson;
          if (a.type === 'bbox') {
            const cx = (d.x + d.width / 2) / w;
            const cy = (d.y + d.height / 2) / h;
            lines.push(`${cls} ${cx.toFixed(6)} ${cy.toFixed(6)} ${(d.width / w).toFixed(6)} ${(d.height / h).toFixed(6)}`);
          } else if (a.type === 'polygon') {
            const pts = (d.points as number[][])
              .map(([x, y]) => `${(x / w).toFixed(6)} ${(y / h).toFixed(6)}`)
              .join(' ');
            lines.push(`${cls} ${pts}`);
          }
        }
        const base = img.objKey.split('/').pop()?.replace(/\.[^.]+$/, '') ?? `img-${img.id}`;
        archive.append(lines.join('\n') + '\n', { name: `labels/${base}.txt` });
      }

      // data.yaml — mô tả dataset cho YOLO.
      const names = labels.map((l) => l.name);
      const yaml = `# YOLO dataset export\nnc: ${labels.length}\nnames: [${names.map((n) => `'${n}'`).join(', ')}]\n`;
      archive.append(yaml, { name: 'data.yaml' });
      archive.append(
        'Export YOLO từ prelabel-ai.\nlabels/*.txt: mỗi dòng 1 annotation (bbox chuẩn hoá hoặc polygon YOLO-seg).\n',
        { name: 'README.txt' },
      );
    });
  }

  // ---- COCO ----
  // 1 file annotations.json theo cấu trúc COCO (images/annotations/categories).
  private async buildCoco(
    images: any[],
    annotations: any[],
    labels: any[],
    labelIndex: Map<number, number>,
  ): Promise<Buffer> {
    return this.zipToBuffer((archive) => {
      const categories = labels.map((l) => ({
        id: labelIndex.get(l.id)! + 1,
        name: l.name,
      }));
      const cocoImages = images.map((img) => ({
        id: img.id,
        file_name: img.objKey.split('/').pop() ?? `img-${img.id}`,
        width: img.width ?? 0,
        height: img.height ?? 0,
      }));
      const cocoAnns: any[] = [];
      let annId = 1;
      for (const a of annotations) {
        const catIdx = labelIndex.get(a.labelId);
        if (catIdx === undefined) continue;
        const d = a.dataJson;
        if (a.type === 'bbox') {
          cocoAnns.push({
            id: annId++,
            image_id: a.imageId,
            category_id: catIdx + 1,
            bbox: [d.x, d.y, d.width, d.height],
            area: d.width * d.height,
            iscrowd: 0,
            segmentation: [],
          });
        } else if (a.type === 'polygon') {
          const flat = (d.points as number[][]).flat();
          cocoAnns.push({
            id: annId++,
            image_id: a.imageId,
            category_id: catIdx + 1,
            segmentation: [flat],
            bbox: this.polygonBbox(d.points),
            area: 0,
            iscrowd: 0,
          });
        }
      }
      const coco = {
        images: cocoImages,
        annotations: cocoAnns,
        categories,
      };
      archive.append(JSON.stringify(coco, null, 2), { name: 'annotations.json' });
      archive.append('Export COCO từ prelabel-ai.\n', { name: 'README.txt' });
    });
  }

  // Bounding box bao quanh polygon (COCO cần cả bbox lẫn segmentation).
  private polygonBbox(points: number[][]): number[] {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return [minX, minY, Math.max(...xs) - minX, Math.max(...ys) - minY];
  }
}
