import { AttributeResponseDto } from '../../attributes/dto/attribute-response.dto';

export class ProductResponseDto {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  basePrice: number;
  thumb?: string | null;
  images?: string[] | null;
  status: string;
  isPublished: boolean;
  isFeatured: boolean;
  totalRatings: number;
  totalReviews: number;
  numberSold: number;
  categoryId?: number | null;
  brandId?: number | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoKeywords?: string | null;
  weight?: number | null;
  length?: number | null;
  width?: number | null;
  height?: number | null;
  stock?: number | null; // Thêm trường này
  createdAt: Date;
  updatedAt: Date;
  createdById?: number | null;

  constructor(partial: any) {
    this.id = partial.id;
    this.name = partial.name;
    this.slug = partial.slug;
    this.description = partial.description;
    this.basePrice = partial.basePrice;
    this.thumb = partial.thumb;
    this.status = partial.status;
    this.isPublished = partial.isPublished;
    this.isFeatured = partial.isFeatured;
    this.totalRatings = partial.totalRatings;
    this.totalReviews = partial.totalReviews;
    this.numberSold = partial.numberSold;
    this.categoryId = partial.categoryId;
    this.brandId = partial.brandId;
    this.seoTitle = partial.seoTitle;
    this.seoDescription = partial.seoDescription;
    this.seoKeywords = partial.seoKeywords;
    this.weight = partial.weight;
    this.length = partial.length;
    this.width = partial.width;
    this.height = partial.height;
    this.stock = partial.stock; // Thêm dòng này
    this.createdAt = partial.createdAt;
    this.updatedAt = partial.updatedAt;
    this.createdById = partial.createdById;

    // Parse images từ JSON/array
    if (partial.images) {
      try {
        if (typeof partial.images === 'string') {
          const parsed = JSON.parse(partial.images);
          this.images = Array.isArray(parsed) ? parsed : [parsed];
        } else if (Array.isArray(partial.images)) {
          this.images = partial.images;
        } else {
          this.images = null;
        }
      } catch (error) {
        this.images = null;
      }
    }
  }
}