// src/modules/category/dto/breadcrumb.dto.ts
export class BreadcrumbItemDto {
  id: number;
  name: string;
  slug: string;
  level?: number;
}

export class BreadcrumbResponseDto {
  success: boolean;
  message: string;
  data: BreadcrumbItemDto[];
}