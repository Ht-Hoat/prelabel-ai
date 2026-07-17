import {
  Body,
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ProjectService } from './project.service';
import { UpdateLabelDto } from './dto/project.dto';
import {
  CurrentUser,
  CurrentUserPayload,
} from '../common/decorators/current-user.decorator';

// Label thao tác trực tiếp theo id (không lồng project) — theo API_CONTRACT mục 1.3.
@ApiTags('labels')
@ApiBearerAuth()
@Controller('labels')
export class LabelController {
  constructor(private readonly service: ProjectService) {}

  @Put(':id')
  update(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLabelDto,
  ) {
    return this.service.updateLabel(user.id, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.removeLabel(user.id, id);
  }
}
