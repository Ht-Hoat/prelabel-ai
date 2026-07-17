import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

// Kiểu dữ liệu khớp API_CONTRACT mục 2 (AI service trả về).
export interface AiDetection {
  label: string;
  confidence: number;
  box: { x: number; y: number; width: number; height: number };
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly baseUrl: string;

  constructor(private readonly config: ConfigService) {
    this.baseUrl =
      this.config.get<string>('AI_SERVICE_URL') ?? 'http://localhost:8000';
  }

  // POST /ai/detect — YOLO. Trả list detection (box theo pixel ảnh gốc).
  async detect(imageUrl: string, confidence = 0.5): Promise<AiDetection[]> {
    try {
      const { data } = await axios.post(
        `${this.baseUrl}/ai/detect`,
        { imageUrl, confidence },
        { timeout: 30000 },
      );
      // AI service có thể trả {detections:[...]} hoặc {predictions:[...]} — nhận cả hai.
      return data.detections ?? data.predictions ?? [];
    } catch (err) {
      this.logger.error(`Gọi /ai/detect lỗi: ${(err as Error).message}`);
      throw err;
    }
  }

  // POST /ai/segment — SAM. Trả polygon [[x,y],...] theo pixel ảnh gốc.
  async segment(
    imageUrl: string,
    prompt: { point?: [number, number]; box?: [number, number, number, number] },
  ): Promise<number[][]> {
    try {
      const { data } = await axios.post(
        `${this.baseUrl}/ai/segment`,
        { imageUrl, ...prompt },
        { timeout: 30000 },
      );
      return data.polygon ?? [];
    } catch (err) {
      this.logger.error(`Gọi /ai/segment lỗi: ${(err as Error).message}`);
      throw err;
    }
  }
}
