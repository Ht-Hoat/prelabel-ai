import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateAnnotationDto, UpdateAnnotationDto } from './dto/annotation.dto';

@Injectable()
export class AnnotationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  // Validate dataJson theo DATA_MODEL mục 3 (bbox / polygon).
  private validateDataJson(type: string, dataJson: any) {
    if (type === 'bbox') {
      const ok =
        dataJson &&
        ['x', 'y', 'width', 'height'].every((k) => typeof dataJson[k] === 'number');
      if (!ok) throw new BadRequestException('bbox cần {x,y,width,height} là số');
    } else if (type === 'polygon') {
      const pts = dataJson?.points;
      const ok =
        Array.isArray(pts) &&
        pts.length >= 3 &&
        pts.every(
          (p: any) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number'),
        );
      if (!ok)
        throw new BadRequestException('polygon cần points:[[x,y],...] tối thiểu 3 điểm');
    } else {
      throw new BadRequestException(`type không hợp lệ: ${type}`);
    }
  }

  async listByImage(imageId: number) {
    return this.prisma.annotation.findMany({
      where: { imageId, deletedAt: null },
      orderBy: { id: 'asc' },
    });
  }

  async create(userId: number, imageId: number, dto: CreateAnnotationDto) {
    this.validateDataJson(dto.type, dto.dataJson);
    // Lấy projectId từ ảnh để denormalize.
    const img = await this.prisma.image.findFirst({
      where: { id: imageId, deletedAt: null },
    });
    if (!img) throw new NotFoundException('Không tìm thấy ảnh');

    const ann = await this.prisma.annotation.create({
      data: {
        imageId,
        projectId: img.projectId,
        labelId: dto.labelId,
        type: dto.type as any,
        dataJson: dto.dataJson,
        source: (dto.source as any) ?? 'MANUAL',
        confidence: dto.confidence ?? null,
        createdBy: userId,
      },
    });
    this.realtime.broadcastCreated(imageId, ann);
    return ann;
  }

  async update(userId: number, id: number, dto: UpdateAnnotationDto) {
    const existing = await this.prisma.annotation.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy annotation');
    if (dto.dataJson) this.validateDataJson(existing.type, dto.dataJson);

    const ann = await this.prisma.annotation.update({
      where: { id },
      data: {
        labelId: dto.labelId ?? existing.labelId,
        dataJson: dto.dataJson ?? existing.dataJson,
      },
    });
    this.realtime.broadcastUpdated(existing.imageId, ann);
    return ann;
  }

  async remove(id: number) {
    const existing = await this.prisma.annotation.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy annotation');
    await this.prisma.annotation.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    this.realtime.broadcastDeleted(existing.imageId, id);
    return null;
  }

  // Lưu hàng loạt annotation từ AI (auto-detect) — dùng bởi ImageController.
  async createManyFromAi(
    userId: number,
    imageId: number,
    projectId: number,
    items: { labelId: number; type: string; dataJson: any; confidence: number }[],
  ) {
    const created: any[] = [];
    for (const it of items) {
      const ann = await this.prisma.annotation.create({
        data: {
          imageId,
          projectId,
          labelId: it.labelId,
          type: it.type as any,
          dataJson: it.dataJson,
          source: 'AI',
          confidence: it.confidence,
          createdBy: userId,
        },
      });
      this.realtime.broadcastCreated(imageId, ann);
      created.push(ann);
    }
    return created;
  }
}
