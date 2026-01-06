// add-cart-item.dto.ts
import { 
  IsNumber, 
  IsNotEmpty, 
  IsOptional, 
  ValidateIf, 
  Validate,
  registerDecorator,
  ValidationOptions,
  ValidationArguments
} from 'class-validator';

// Custom decorator
export function AtLeastOne(validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      name: 'atLeastOne',
      target: object.constructor,
      propertyName: propertyName,
      constraints: [],
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          const obj = args.object as any;
          return !!(obj.productVariantId || obj.productId);
        },
        defaultMessage(args: ValidationArguments) {
          return 'Either productVariantId or productId must be provided';
        }
      },
    });
  };
}

export class AddCartItemDto {
  @IsNumber()
  @IsOptional()
  productVariantId?: number;

  @IsNumber()
  @IsOptional()
  productId?: number;

  @IsNumber()
  @IsNotEmpty()
  quantity: number;

  @AtLeastOne()
  requiredField: never; // Field này chỉ để validate, không cần gửi từ client
}