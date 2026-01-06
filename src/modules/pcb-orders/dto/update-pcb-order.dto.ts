import {
  IsOptional,
  IsString,
  IsNumber,
  IsBoolean,
  IsEnum,
  IsObject,
  IsDateString,
} from 'class-validator';
import { PcbOrderStatus, PcbPaymentStatus } from '@prisma/client';

export class UpdatePcbOrderDto {
  @IsOptional()
  @IsNumber()
  userId?: number;

  @IsOptional()
  @IsNumber()
  quantity?: number;

  @IsOptional()
  @IsNumber()
  unitPrice?: number;

  @IsOptional()
  @IsNumber()
  totalPrice?: number;

  @IsOptional()
  @IsBoolean()
  fastDelivery?: boolean;

  @IsOptional()
  @IsNumber()
  fastDeliveryFee?: number;

  @IsOptional()
  @IsNumber()
  finalTotal?: number;

  @IsOptional()
  @IsNumber()
  boardWidth?: number;

  @IsOptional()
  @IsNumber()
  boardHeight?: number;

  @IsOptional()
  @IsNumber()
  totalArea?: number;

  @IsOptional()
  @IsString()
  gerberFileUrl?: string;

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

  @IsOptional()
  @IsDateString()
  estimatedCompleteDate?: string;

  @IsOptional()
  @IsDateString()
  actualCompleteDate?: string;
}