import { Body, Controller, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';
import { ExportService } from './export.service';

class ExportDto {
  @IsString()
  @IsIn(['yolo', 'coco'])
  format: 'yolo' | 'coco';
}

@ApiTags('export')
@ApiBearerAuth()
@Controller()
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  // POST /projects/:id/export  { format: "yolo" | "coco" }  -> { downloadUrl }
  @Post('projects/:id/export')
  export(@Param('id', ParseIntPipe) id: number, @Body() dto: ExportDto) {
    return this.exportService.export(id, dto.format);
  }
}
