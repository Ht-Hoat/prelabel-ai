import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateLabelDto,
  CreateProjectDto,
  UpdateLabelDto,
  UpdateProjectDto,
} from './dto/project.dto';

@Injectable()
export class ProjectService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- Project ----
  async list(userId: number) {
    const projects = await this.prisma.project.findMany({
      where: { ownerId: userId, deletedAt: null },
      orderBy: { id: 'desc' },
    });
    // Đếm ảnh cho mỗi project (join thủ công vì không dùng relation).
    const result: any[] = [];
    for (const p of projects) {
      const imageCount = await this.prisma.image.count({
        where: { projectId: p.id, deletedAt: null },
      });
      result.push({ id: p.id, name: p.name, ownerId: p.ownerId, imageCount });
    }
    return result;
  }

  async create(userId: number, dto: CreateProjectDto) {
    const p = await this.prisma.project.create({
      data: { name: dto.name, ownerId: userId },
    });
    return { id: p.id, name: p.name };
  }

  // Lấy project + kiểm tra quyền sở hữu (dùng lại ở nhiều nơi).
  async getOwned(userId: number, projectId: number) {
    const p = await this.prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
    });
    if (!p) throw new NotFoundException('Không tìm thấy project');
    if (p.ownerId !== userId) throw new ForbiddenException('Bạn không sở hữu project này');
    return p;
  }

  async detail(userId: number, projectId: number) {
    const p = await this.getOwned(userId, projectId);
    const labels = await this.prisma.label.findMany({ where: { projectId } });
    return { id: p.id, name: p.name, labels };
  }

  async update(userId: number, projectId: number, dto: UpdateProjectDto) {
    await this.getOwned(userId, projectId);
    const p = await this.prisma.project.update({
      where: { id: projectId },
      data: { name: dto.name },
    });
    return { id: p.id, name: p.name };
  }

  async remove(userId: number, projectId: number) {
    await this.getOwned(userId, projectId);
    await this.prisma.project.update({
      where: { id: projectId },
      data: { deletedAt: new Date() },
    });
    return null;
  }

  // ---- Label ----
  async listLabels(userId: number, projectId: number) {
    await this.getOwned(userId, projectId);
    return this.prisma.label.findMany({ where: { projectId } });
  }

  async createLabel(userId: number, projectId: number, dto: CreateLabelDto) {
    await this.getOwned(userId, projectId);
    return this.prisma.label.create({
      data: {
        projectId,
        name: dto.name,
        colorHex: dto.colorHex ?? '#FF0000',
      },
    });
  }

  async updateLabel(userId: number, labelId: number, dto: UpdateLabelDto) {
    const label = await this.prisma.label.findUnique({ where: { id: labelId } });
    if (!label) throw new NotFoundException('Không tìm thấy label');
    await this.getOwned(userId, label.projectId);
    return this.prisma.label.update({
      where: { id: labelId },
      data: { name: dto.name ?? label.name, colorHex: dto.colorHex ?? label.colorHex },
    });
  }

  async removeLabel(userId: number, labelId: number) {
    const label = await this.prisma.label.findUnique({ where: { id: labelId } });
    if (!label) throw new NotFoundException('Không tìm thấy label');
    await this.getOwned(userId, label.projectId);
    await this.prisma.label.delete({ where: { id: labelId } });
    return null;
  }
}
