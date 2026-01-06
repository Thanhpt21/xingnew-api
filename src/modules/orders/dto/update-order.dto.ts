import { IsOptional, IsEnum, IsNumber } from 'class-validator';
import { OrderStatus, PaymentStatus, DeliveryMethod } from '@prisma/client';

export class UpdateOrderDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @IsOptional()
  @IsEnum(DeliveryMethod)
  deliveryMethod?: DeliveryMethod;

  @IsOptional()
  @IsNumber()
  totalAmount?: number;

  @IsOptional()
  @IsNumber()
  paymentMethodId?: number;

  @IsOptional()
  @IsNumber()
  shippingAddressId?: number;

  @IsOptional()
  @IsNumber()
  shippingFee?: number;
}