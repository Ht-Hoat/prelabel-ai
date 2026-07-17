import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MinioService } from '../storage/minio.service';
import { ProjectService } from '../project/project.service';
import { AiService } from '../ai/ai.service';
import { AnnotationService } from '../annotation/annotation.service';
import { CompleteUploadDto, UploadUrlDto } from './dto/image.dto';

@Injectable()
export class ImageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly minio: MinioService,
    private readonly projects: ProjectService,
    private readonly ai: AiService,
    private readonly annotations: AnnotationService,
  ) {}

  // Bước 1: tạo presigned PUT URL để FE upload thẳng lên MinIO.
  async createUploadUrl(userId: number, projectId: number, dto: UploadUrlDto) {
    await this.projects.getOwned(userId, projectId);
    const safeName = dto.fileName.replace(/[^\w.\-]/g, '_');
    const objKey = `uploads/${projectId}/${randomUUID()}-${safeName}`;
    const uploadUrl = await this.minio.getPresignedPutUrl(objKey, dto.contentType);
    return { uploadUrl, objKey };
  }

  // Bước 2: FE báo đã upload xong → lưu record Image.
  async completeUpload(userId: number, projectId: number, dto: CompleteUploadDto) {
    await this.projects.getOwned(userId, projectId);
    const img = await this.prisma.image.create({
      data: {
        projectId,
        objKey: dto.objKey,
        width: dto.width ?? null,
        height: dto.height ?? null,
      },
    });
    return { id: img.id, objKey: img.objKey, status: img.status };
  }

  async list(userId: number, projectId: number, status?: string) {
    await this.projects.getOwned(userId, projectId);
    const images = await this.prisma.image.findMany({
      where: {
        projectId,
        deletedAt: null,
        ...(status ? { status: status as any } : {}),
      },
      orderBy: { id: 'desc' },
    });
    // Kèm presigned GET URL để FE hiển thị ảnh.
    const result: any[] = [];
    for (const img of images) {
      result.push({
        id: img.id,
        objKey: img.objKey,
        url: await this.minio.getPresignedGetUrl(img.objKey),
        width: img.width,
        height: img.height,
        status: img.status,
      });
    }
    return result;
  }

  async getById(userId: number, imageId: number) {
    const img = await this.prisma.image.findFirst({
      where: { id: imageId, deletedAt: null },
    });
    if (!img) throw new NotFoundException('Không tìm thấy ảnh');
    await this.projects.getOwned(userId, img.projectId);
    return {
      id: img.id,
      projectId: img.projectId,
      url: await this.minio.getPresignedGetUrl(img.objKey),
      width: img.width,
      height: img.height,
      status: img.status,
    };
  }

  // Lấy record thô + presigned URL (dùng nội bộ cho auto-detect/segment).
  async getRawWithUrl(userId: number, imageId: number) {
    const img = await this.prisma.image.findFirst({
      where: { id: imageId, deletedAt: null },
    });
    if (!img) throw new NotFoundException('Không tìm thấy ảnh');
    await this.projects.getOwned(userId, img.projectId);
    const url = await this.minio.getPresignedGetUrl(img.objKey);
    return { img, url };
  }

  async setStatus(imageId: number, status: string) {
    await this.prisma.image.update({
      where: { id: imageId },
      data: { status: status as any },
    });
  }

  // Tìm label theo tên trong project, chưa có thì tạo mới (AI trả tên class dạng string).
  private async findOrCreateLabel(projectId: number, name: string) {
    const existing = await this.prisma.label.findFirst({
      where: { projectId, name },
    });
    if (existing) return existing;
    return this.prisma.label.create({
      data: { projectId, name, colorHex: '#22C55E' },
    });
  }

  // POST /images/:id/auto-detect — gọi YOLO qua AI service, lưu annotation source=AI (bbox).
  async autoDetect(userId: number, imageId: number, confidence = 0.5) {
    const { img, url } = await this.getRawWithUrl(userId, imageId);
    const detections = await this.ai.detect(url, confidence);

    const items: any[] = [];
    for (const d of detections) {
      const label = await this.findOrCreateLabel(img.projectId, d.label);
      items.push({
        labelId: label.id,
        type: 'bbox',
        dataJson: {
          type: 'bbox',
          x: d.box.x,
          y: d.box.y,
          width: d.box.width,
          height: d.box.height,
        },
        confidence: d.confidence,
      });
    }
    const created = await this.annotations.createManyFromAi(
      userId,
      imageId,
      img.projectId,
      items,
    );
    await this.setStatus(imageId, 'AUTO_LABELED');
    return created;
  }

  // POST /images/:id/segment — gọi SAM qua AI service, trả polygon (chưa lưu, FE quyết định lưu).
  async segment(
    userId: number,
    imageId: number,
    prompt: { point?: [number, number]; box?: [number, number, number, number] },
  ) {
    const { url } = await this.getRawWithUrl(userId, imageId);
    const polygon = await this.ai.segment(url, prompt);
    return { type: 'polygon', dataJson: { type: 'polygon', points: polygon } };
  }
}
