import { ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsNumber,
  IsString,
  MinLength,
} from 'class-validator';

export class UploadUrlDto {
  @ApiProperty({ example: 'photo.jpg' })
  @IsString()
  @MinLength(1)
  fileName: string;

  @ApiProperty({ example: 'image/jpeg' })
  @IsString()
  contentType: string;
}

export class CompleteUploadDto {
  @ApiProperty({ example: 'uploads/uuid-photo.jpg' })
  @IsString()
  objKey: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  width?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  height?: number;
}

export class AutoDetectDto {
  @ApiProperty({ required: false, example: 0.5 })
  @IsOptional()
  @IsNumber()
  confidence?: number;
}

export class SegmentDto {
  @ApiProperty({ required: false, example: [250, 160], description: 'point [x,y]' })
  @IsOptional()
  @IsArray()
  point?: [number, number];

  @ApiProperty({ required: false, example: [10, 20, 100, 80], description: 'box [x,y,w,h]' })
  @IsOptional()
  @IsArray()
  box?: [number, number, number, number];
}
