import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// Wrapper AWS SDK v3 để làm việc với MinIO (S3-compatible) — presigned URL upload/download.
@Injectable()
export class MinioService implements OnModuleInit {
  private readonly logger = new Logger(MinioService.name);
  // client nội bộ: dùng cho thao tác server-side (tạo bucket, upload buffer export).
  // Trong Docker endpoint là http://minio:9000 (tên service trong mạng Docker).
  private readonly client: S3Client;
  // client "công khai": CHỈ dùng để KÝ presigned URL cho TRÌNH DUYỆT.
  // Trình duyệt không phân giải được host "minio" -> phải ký bằng http://localhost:9000.
  // Việc ký chỉ là tính toán chuỗi (không gọi mạng) nên dùng endpoint public là hợp lệ.
  private readonly publicClient: S3Client;
  private readonly bucket: string;

  constructor(private readonly config: ConfigService) {
    this.bucket = this.config.get<string>('MINIO_BUCKET') ?? 'prelabel';
    const internalEndpoint =
      this.config.get<string>('MINIO_ENDPOINT') ?? 'http://localhost:9000';
    // Nếu không cấu hình public endpoint (chạy local), dùng luôn endpoint nội bộ.
    const publicEndpoint =
      this.config.get<string>('MINIO_PUBLIC_ENDPOINT') ?? internalEndpoint;
    const region = this.config.get<string>('MINIO_REGION') ?? 'us-east-1';
    const credentials = {
      accessKeyId: this.config.get<string>('MINIO_ACCESS_KEY') ?? 'minioadmin',
      secretAccessKey: this.config.get<string>('MINIO_SECRET_KEY') ?? 'minioadmin',
    };
    this.client = new S3Client({
      endpoint: internalEndpoint,
      region,
      credentials,
      forcePathStyle: true, // bắt buộc với MinIO
    });
    this.publicClient = new S3Client({
      endpoint: publicEndpoint,
      region,
      credentials,
      forcePathStyle: true,
    });
  }

  async onModuleInit() {
    // Best-effort: đảm bảo bucket tồn tại. Không throw để app vẫn chạy được khi MinIO
    // chưa sẵn sàng trong môi trường dev (chỉ log cảnh báo).
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`Đã tạo bucket MinIO "${this.bucket}"`);
      } catch (err) {
        this.logger.warn(
          `Không thể kết nối/tạo bucket MinIO ("${this.bucket}"). Bỏ qua trong dev: ${
            (err as Error).message
          }`,
        );
      }
    }
  }

  async getPresignedPutUrl(objKey: string, contentType: string, expiresIn = 900) {
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: objKey,
      ContentType: contentType,
    });
    // Ký bằng publicClient: URL trả cho TRÌNH DUYỆT PUT thẳng lên MinIO (localhost:9000).
    return getSignedUrl(this.publicClient, cmd, { expiresIn });
  }

  async getPresignedGetUrl(objKey: string, expiresIn = 900) {
    const cmd = new GetObjectCommand({ Bucket: this.bucket, Key: objKey });
    // Ký bằng publicClient: URL trả cho TRÌNH DUYỆT hiển thị ảnh (localhost:9000).
    return getSignedUrl(this.publicClient, cmd, { expiresIn });
  }

  async uploadBuffer(objKey: string, buffer: Buffer, contentType: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: objKey,
        Body: buffer,
        ContentType: contentType,
      }),
    );
  }
}
