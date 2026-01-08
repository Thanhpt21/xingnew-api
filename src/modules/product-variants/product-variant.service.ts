// src/modules/product-variants/product-variant.service.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { UploadService } from '../upload/upload.service';
import { CreateProductVariantDto } from './dto/create-product-variant.dto';
import { UpdateProductVariantDto } from './dto/update-product-variant.dto';
import { ProductVariantResponseDto } from './dto/product-variant-response.dto';

@Injectable()
export class ProductVariantService {
  constructor(
    private prisma: PrismaService,
    private readonly uploadService: UploadService,
  ) {}

  async create(
    productId: number,
    dto: CreateProductVariantDto,
    thumb?: Express.Multer.File,
  ) {
    // Kiểm tra product tồn tại
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      return { 
        success: false, 
        message: 'Product không tồn tại', 
        data: null 
      };
    }

    // Kiểm tra barcode trùng (nếu có)
    if (dto.barcode && dto.barcode.trim() !== '') {
      const existingBarcode = await this.prisma.productVariant.findUnique({
        where: { barcode: dto.barcode },
      });
      if (existingBarcode) {
        return { 
          success: false, 
          message: 'Barcode đã tồn tại', 
          data: null 
        };
      }
    }

    let thumbUrl: string | null = null;
    if (thumb) {
      thumbUrl = await this.uploadService.uploadLocalImage(thumb);
    }

    const variant = await this.prisma.productVariant.create({
      data: {
        productId,
        sku: dto.sku,
        barcode: dto.barcode?.trim() || null, // 👈 Sửa thành null thay vì ''
        priceDelta: Number(dto.priceDelta),
        stock: Number(dto.stock) || 0,
        attrValues: typeof dto.attrValues === 'string' 
          ? JSON.parse(dto.attrValues) 
          : dto.attrValues,
        thumb: thumbUrl,
      },
    });

    return {
      success: true,
      message: 'Tạo variant thành công',
      data: new ProductVariantResponseDto(variant),
    };
  }


  async getByProduct(productId: number) {
    const now = new Date();

    // Kiểm tra product tồn tại
    const productExists = await this.prisma.product.findUnique({
      where: { id: productId },
    });

    if (!productExists) {
      return { 
        success: false, 
        message: 'Product không tồn tại', 
        data: null 
      };
    }

    const variants = await this.prisma.productVariant.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      include: {
        product: {
          include: {
            promotionProducts: {
              include: { 
                promotion: true, 
                giftProduct: true 
              },
            },
          },
        },
      },
    });

    const variantsWithValidPromotions = variants.map((v) => {
      const validPromotions = v.product.promotionProducts.filter((pp) => {
        const promo = pp.promotion;
        return promo.status === 'ACTIVE' && 
               promo.startTime <= now && 
               promo.endTime >= now;
      });

      return {
        ...v,
        product: {
          ...v.product,
          promotionProducts: validPromotions,
        },
      };
    });

    return {
      success: true,
      message: 'Lấy variants thành công',
      data: variantsWithValidPromotions,
    };
  }

 async update(
    id: number,
    dto: UpdateProductVariantDto,
    thumb?: Express.Multer.File,
  ) {
    const variant = await this.prisma.productVariant.findUnique({ 
      where: { id } 
    });
    
    if (!variant) {
      return { 
        success: false, 
        message: 'Variant không tồn tại', 
        data: null 
      };
    }

    // Kiểm tra barcode trùng (nếu có và thay đổi)
    if (dto.barcode && dto.barcode.trim() !== '' && dto.barcode !== variant.barcode) {
      const existingBarcode = await this.prisma.productVariant.findUnique({
        where: { barcode: dto.barcode },
      });
      if (existingBarcode) {
        return { 
          success: false, 
          message: 'Barcode đã tồn tại', 
          data: null 
        };
      }
    }

    let thumbUrl = variant.thumb;
    if (thumb) {
      if (variant.thumb) {
        await this.uploadService.deleteLocalImage(variant.thumb);
      }
      thumbUrl = await this.uploadService.uploadLocalImage(thumb);
    }

    const updated = await this.prisma.productVariant.update({
      where: { id },
      data: {
        sku: dto.sku,
        barcode: dto.barcode?.trim() || null, // 👈 Sửa thành null thay vì ''
        priceDelta: Number(dto.priceDelta),
        stock: dto.stock !== undefined ? Number(dto.stock) : variant.stock,
        attrValues: typeof dto.attrValues === 'string' 
          ? JSON.parse(dto.attrValues) 
          : dto.attrValues,
        thumb: thumbUrl,
      },
    });

    return {
      success: true,
      message: 'Cập nhật variant thành công',
      data: new ProductVariantResponseDto(updated),
    };
  }

  async delete(id: number) {
    const variant = await this.prisma.productVariant.findUnique({ 
      where: { id } 
    });
    
    if (!variant) {
      return { 
        success: false, 
        message: 'Variant không tồn tại', 
        data: null 
      };
    }

    if (variant.thumb) {
      await this.uploadService.deleteLocalImage(variant.thumb);
    }

    await this.prisma.productVariant.delete({ where: { id } });

    return { 
      success: true, 
      message: 'Xóa variant thành công', 
      data: null 
    };
  }

  // Thêm method để cập nhật stock riêng
  async updateStock(id: number, stock: number) {
    const variant = await this.prisma.productVariant.findUnique({ 
      where: { id } 
    });
    
    if (!variant) {
      return { 
        success: false, 
        message: 'Variant không tồn tại', 
        data: null 
      };
    }

    const updated = await this.prisma.productVariant.update({
      where: { id },
      data: { stock: Number(stock) },
    });

    return {
      success: true,
      message: 'Cập nhật tồn kho thành công',
      data: new ProductVariantResponseDto(updated),
    };
  }
}