import { ApiProperty } from '@nestjs/swagger';
import { IsHexColor, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateProjectDto {
  @ApiProperty({ example: 'Dự án gán nhãn xe cộ' })
  @IsString()
  @MinLength(1)
  name: string;
}

export class UpdateProjectDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  name: string;
}

export class CreateLabelDto {
  @ApiProperty({ example: 'car' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({ example: '#FF0000', required: false })
  @IsOptional()
  @IsHexColor()
  colorHex?: string;
}

export class UpdateLabelDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsHexColor()
  colorHex?: string;
}
