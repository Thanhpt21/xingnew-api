// client-cart-item.dto.ts
import { IsNumber, IsOptional } from 'class-validator';
import { AtLeastOne } from './add-cart-item.dto';

export class ClientCartItemDto {
  @IsNumber()
  @IsOptional()
  productVariantId?: number;

  @IsNumber()
  @IsOptional()
  productId?: number;

  @IsNumber()
  quantity: number;

  @AtLeastOne()
  requiredField: never;
}