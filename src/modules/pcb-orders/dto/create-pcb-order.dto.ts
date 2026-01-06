import {
  IsNotEmpty,
  IsString,
  IsNumber,
  IsBoolean,
  IsOptional,
  IsEnum,
  IsObject,
  IsPositive,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PcbOrderStatus, PcbPaymentStatus } from '@prisma/client';

export class CreatePcbOrderDto {
  @IsNotEmpty()
  @IsString()
  pcbOrderType: 'pcb' | 'assembly' | 'stencil';

  // User ID (bắt buộc vì đơn hàng phải thuộc về user)
  @IsNotEmpty()
  @IsNumber()
  @IsPositive()
  userId: number;

  @IsNotEmpty()
  @IsNumber()
  @IsPositive()
  quantity: number;

  @IsNotEmpty()
  @IsNumber()
  @IsPositive()
  unitPrice: number;

  @IsNotEmpty()
  @IsNumber()
  @IsPositive()
  totalPrice: number;

  @IsNotEmpty()
  @IsBoolean()
  fastDelivery: boolean;

  @IsNotEmpty()
  @IsNumber()
  fastDeliveryFee: number;

  @IsNotEmpty()
  @IsNumber()
  @IsPositive()
  finalTotal: number;

  @IsNotEmpty()
  @IsNumber()
  @IsPositive()
  boardWidth: number;

  @IsNotEmpty()
  @IsNumber()
  @IsPositive()
  boardHeight: number;

  @IsNotEmpty()
  @IsNumber()
  @IsPositive()
  totalArea: number;

  @IsOptional()
  gerberFileName?: string;

  @IsOptional()
  @IsNumber()
  gerberFileSize?: number;

  @IsOptional()
  @IsString()
  gerberFileType?: string;

  @IsOptional()
  @IsObject()
  pcbDetails?: Record<string, any>;

  @IsOptional()
  @IsObject()
  assemblyDetails?: Record<string, any>;

  @IsOptional()
  @IsObject()
  stencilDetails?: Record<string, any>;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsEnum(PcbOrderStatus)
  status?: PcbOrderStatus;

  @IsOptional()
  @IsEnum(PcbPaymentStatus)
  paymentStatus?: PcbPaymentStatus;
}