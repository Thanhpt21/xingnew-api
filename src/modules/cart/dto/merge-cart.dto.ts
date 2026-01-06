// merge-cart.dto.ts
import { IsNumber, IsOptional, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class MergeCartItemDto {
  @IsOptional()
  @IsNumber()
  productId?: number | null;

  @IsOptional()
  @IsNumber()
  productVariantId?: number | null;

  @IsNumber()
  quantity: number;

  @IsOptional()
  @IsNumber()
  priceAtAdd?: number;
}

export class MergeCartDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MergeCartItemDto)
  items: MergeCartItemDto[];
}