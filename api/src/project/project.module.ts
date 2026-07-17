import { Module } from '@nestjs/common';
import { ProjectService } from './project.service';
import { ProjectController } from './project.controller';
import { LabelController } from './label.controller';

@Module({
  controllers: [ProjectController, LabelController],
  providers: [ProjectService],
  exports: [ProjectService],
})
export class ProjectModule {}
