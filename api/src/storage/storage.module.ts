import { Global, Module } from '@nestjs/common';
import { MinioService } from './minio.service';

// @Global: mọi module dùng MinioService (upload ảnh, export zip) mà không cần import lại.
@Global()
@Module({
  providers: [MinioService],
  exports: [MinioService],
})
export class StorageModule {}
