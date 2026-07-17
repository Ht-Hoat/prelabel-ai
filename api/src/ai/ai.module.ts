import { Module } from '@nestjs/common';
import { AiService } from './ai.service';

// Client gọi sang AI service (Python/FastAPI). Tách riêng để Annotation/Image dùng lại.
@Module({
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
