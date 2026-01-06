import {
  IsOptional,
  IsString,
  IsNumber,
  IsEnum,
  IsDateString,
  Min,
  IsPositive,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { PcbOrderStatus, PcbPaymentStatus } from '@prisma/client';

export class PcbOrderQueryDto {
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @IsNumber()
  @Min(1)
  @IsPositive()
  limit?: number = 10;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(PcbOrderStatus)
  status?: PcbOrderStatus;

  @IsOptional()
  @IsEnum(PcbPaymentStatus)
  paymentStatus?: PcbPaymentStatus;

  @IsOptional()
  @IsString()
  pcbOrderType?: string; // 'pcb', 'assembly', 'stencil'

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value, 10))
  userId?: number;

  @IsOptional()
  @IsString()
  userEmail?: string;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}