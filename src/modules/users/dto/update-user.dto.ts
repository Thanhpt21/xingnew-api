import { IsEmail, IsOptional, IsString, MinLength, IsBoolean, IsNumber } from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @MinLength(6)
  password?: string;

  @IsOptional()
  @IsString()
  role?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  gender?: string;

  @IsOptional()
  @IsString()
  avatar?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  type_account?: string;

  @IsOptional()
  @IsNumber()
  tokenAI?: number;

  @IsOptional()
  @IsString()
  token?: string;

  @IsOptional()
  @IsNumber()
  defaultTokens?: number; // Token mặc định (renew hàng tháng)

  @IsOptional()
  @IsNumber()
  fixedTokens?: number; // Token cố định (không bị reset)
}
