import { Module } from '@nestjs/common';
import { ImageService } from './image.service';
import { ImageController } from './image.controller';
import { StorageModule } from '../storage/storage.module';
import { ProjectModule } from '../project/project.module';
import { AiModule } from '../ai/ai.module';
import { AnnotationModule } from '../annotation/annotation.module';

@Module({
  imports: [StorageModule, ProjectModule, AiModule, AnnotationModule],
  controllers: [ImageController],
  providers: [ImageService],
  exports: [ImageService],
})
export class ImageModule {}
