import {
  IsNotEmpty,
  IsNumber,
  IsArray,
  ValidateNested,
  IsOptional,
  IsEnum,
  IsObject,
  IsString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DeliveryMethod, OrderStatus, PaymentStatus } from '@prisma/client';

class OrderItemDto {
  @IsOptional()
  @IsNumber()
  productVariantId?: number;

  @IsOptional()
  @IsNumber()
  productId?: number;

  @IsNumber()
  @IsNotEmpty()
  quantity: number;

  @IsNumber()
  @IsNotEmpty()
  unitPrice: number;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsNumber()
  warehouseId?: number;

  @IsOptional()
  @IsNumber()
  giftProductId?: number | null;

  @IsOptional()
  @IsNumber()
  giftQuantity?: number;
}

export class CreateOrderDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  @IsNotEmpty()
  items: OrderItemDto[];

  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @IsNumber()
  @IsNotEmpty()
  totalAmount: number;

  @IsOptional()
  @IsNumber()
  paymentMethodId?: number;

  @IsOptional()
  @IsNumber()
  shippingAddressId?: number;

  @IsNumber()
  @IsNotEmpty()
  shippingFee: number;

  @IsOptional()
  @IsEnum(DeliveryMethod)
  deliveryMethod?: DeliveryMethod;
}