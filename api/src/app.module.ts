import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';

import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';
import { HealthController } from './health/health.controller';

import { AuthModule } from './auth/auth.module';
import { ProjectModule } from './project/project.module';
import { ImageModule } from './image/image.module';
import { AnnotationModule } from './annotation/annotation.module';
import { AiModule } from './ai/ai.module';
import { RealtimeModule } from './realtime/realtime.module';
import { ExportModule } from './export/export.module';

import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    StorageModule,
    AuthModule,
    ProjectModule,
    ImageModule,
    AnnotationModule,
    AiModule,
    RealtimeModule,
    ExportModule,
  ],
  controllers: [HealthController],
  providers: [
    // JWT guard áp dụng TOÀN CỤC; route công khai đánh dấu bằng @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // Chuẩn hoá mọi lỗi về khung { code, message, data:null } (API_CONTRACT mục 0).
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // Bọc mọi response thành công về khung { code, message, data }.
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
