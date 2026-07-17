import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AnnotationService } from './annotation.service';
import { CreateAnnotationDto, UpdateAnnotationDto } from './dto/annotation.dto';
import { CurrentUser, CurrentUserPayload } from '../common/decorators/current-user.decorator';

@ApiTags('annotations')
@ApiBearerAuth()
@Controller()
export class AnnotationController {
  constructor(private readonly service: AnnotationService) {}

  @Get('annotations')
  list(@Query('imageId', ParseIntPipe) imageId: number) {
    return this.service.listByImage(imageId);
  }

  @Post('annotations')
  create(
    @CurrentUser() user: CurrentUserPayload,
    @Query('imageId', ParseIntPipe) imageId: number,
    @Body() dto: CreateAnnotationDto,
  ) {
    return this.service.create(user.id, imageId, dto);
  }

  @Put('annotations/:id')
  update(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAnnotationDto,
  ) {
    return this.service.update(user.id, id, dto);
  }

  @Delete('annotations/:id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
