import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ImageService } from './image.service';
import {
  AutoDetectDto,
  CompleteUploadDto,
  SegmentDto,
  UploadUrlDto,
} from './dto/image.dto';
import {
  CurrentUser,
  CurrentUserPayload,
} from '../common/decorators/current-user.decorator';

@ApiTags('images')
@ApiBearerAuth()
@Controller()
export class ImageController {
  constructor(private readonly service: ImageService) {}

  // --- Upload (presigned MinIO) ---
  @Post('projects/:id/images/upload-url')
  createUploadUrl(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) projectId: number,
    @Body() dto: UploadUrlDto,
  ) {
    return this.service.createUploadUrl(user.id, projectId, dto);
  }

  @Post('projects/:id/images/complete')
  completeUpload(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) projectId: number,
    @Body() dto: CompleteUploadDto,
  ) {
    return this.service.completeUpload(user.id, projectId, dto);
  }

  @Get('projects/:id/images')
  list(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) projectId: number,
    @Query('status') status?: string,
  ) {
    return this.service.list(user.id, projectId, status);
  }

  @Get('images/:id')
  getById(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) imageId: number,
  ) {
    return this.service.getById(user.id, imageId);
  }

  // --- AI: auto-detect (YOLO) + segment (SAM) ---
  @Post('images/:id/auto-detect')
  autoDetect(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) imageId: number,
    @Body() dto: AutoDetectDto,
  ) {
    return this.service.autoDetect(user.id, imageId, dto.confidence ?? 0.5);
  }

  @Post('images/:id/segment')
  segment(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) imageId: number,
    @Body() dto: SegmentDto,
  ) {
    return this.service.segment(user.id, imageId, {
      point: dto.point,
      box: dto.box,
    });
  }
}
