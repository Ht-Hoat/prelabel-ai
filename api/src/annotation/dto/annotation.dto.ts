import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsObject,
  IsOptional,
  IsNumber,
  IsString,
} from 'class-validator';

export class CreateAnnotationDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  labelId: number;

  @ApiProperty({ example: 'bbox', enum: ['bbox', 'polygon'] })
  @IsString()
  type: string;

  @ApiProperty({
    description: 'bbox: {type,x,y,width,height} | polygon: {type,points:[[x,y]]}',
    example: { type: 'bbox', x: 120, y: 80, width: 200, height: 150 },
  })
  @IsObject()
  dataJson: any;

  @ApiProperty({ required: false, enum: ['MANUAL', 'AI'] })
  @IsOptional()
  @IsString()
  source?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  confidence?: number;
}

export class UpdateAnnotationDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  labelId?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsObject()
  dataJson?: any;
}
