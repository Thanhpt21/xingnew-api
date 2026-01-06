import { Injectable } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CreatePromotionProductDto } from './dto/create-promotion-product.dto';
import { UpdatePromotionProductDto } from './dto/update-promotion-product.dto';
import { PromotionProductResponseDto } from './dto/promotion-product-response.dto';

@Injectable()
export class PromotionProductService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async create(dto: CreatePromotionProductDto) {
    // Kiểm tra promotion tồn tại
    const promotion = await this.prisma.promotion.findUnique({
      where: { id: dto.promotionId },
    });
    if (!promotion) {
      return { 
        success: false, 
        message: 'Promotion không tồn tại' 
      };
    }

    // Kiểm tra product tồn tại
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
    });
    if (!product) {
      return { 
        success: false, 
        message: 'Product không tồn tại' 
      };
    }

    // Kiểm tra giftProduct nếu có
    if (dto.giftProductId) {
      const giftProduct = await this.prisma.product.findUnique({
        where: { id: dto.giftProductId },
      });
      if (!giftProduct) {
        return { 
          success: false, 
          message: 'Gift product không tồn tại' 
        };
      }
    }

    const promotionProduct = await this.prisma.promotionProduct.create({
      data: {
        promotionId: dto.promotionId,
        productId: dto.productId,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        giftProductId: dto.giftProductId || null,
        giftQuantity: dto.giftQuantity || 0,
        saleQuantity: dto.saleQuantity || 0,
      },
    });

    return {
      success: true,
      message: 'Tạo Promotion Product thành công',
      data: new PromotionProductResponseDto(promotionProduct),
    };
  }

  async getPromotionProducts(page = 1, limit = 10, search = '') {
    const skip = (page - 1) * limit;
    const where: any = {};

    // Nếu có search term, tìm theo tên sản phẩm thông qua relation
    if (search) {
      where.product = {
        name: { contains: search, mode: 'insensitive' },
      };
    }

    const [promotionProducts, total] = await this.prisma.$transaction([
      this.prisma.promotionProduct.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          product: true,
          giftProduct: true,
          promotion: true,
        },
      }),
      this.prisma.promotionProduct.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách Promotion Product thành công',
      data: {
        data: promotionProducts.map((p) => new PromotionProductResponseDto(p)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getById(id: number) {
    const promotionProduct = await this.prisma.promotionProduct.findUnique({
      where: { id },
      include: {
        promotion: true,
        product: true,
        giftProduct: true,
      },
    });

    if (!promotionProduct) {
      return {
        success: false,
        message: `Không tìm thấy Promotion Product với id: ${id}`,
      };
    }

    return {
      success: true,
      message: 'Lấy chi tiết Promotion Product thành công',
      data: new PromotionProductResponseDto(promotionProduct),
    };
  }

  async update(id: number, dto: UpdatePromotionProductDto) {
    const promotionProduct = await this.prisma.promotionProduct.findUnique({ 
      where: { id } 
    });
    
    if (!promotionProduct) {
      return { 
        success: false, 
        message: 'Promotion Product không tồn tại' 
      };
    }

    // Kiểm tra giftProduct nếu có
    if (dto.giftProductId) {
      const giftProduct = await this.prisma.product.findUnique({
        where: { id: dto.giftProductId },
      });
      if (!giftProduct) {
        return { 
          success: false, 
          message: 'Gift product không tồn tại' 
        };
      }
    }

    const updated = await this.prisma.promotionProduct.update({
      where: { id },
      data: {
        ...dto,
      },
    });

    return {
      success: true,
      message: 'Cập nhật Promotion Product thành công',
      data: new PromotionProductResponseDto(updated),
    };
  }

  async delete(id: number) {
    const promotionProduct = await this.prisma.promotionProduct.findUnique({ 
      where: { id } 
    });
    
    if (!promotionProduct) {
      return { 
        success: false, 
        message: 'Promotion Product không tồn tại' 
      };
    }

    await this.prisma.promotionProduct.delete({ where: { id } });

    return { 
      success: true, 
      message: 'Xóa Promotion Product thành công' 
    };
  }

  async getProductsByPromotionId(promotionId: number) {
    // Kiểm tra promotion tồn tại
    const promotion = await this.prisma.promotion.findUnique({
      where: { id: promotionId },
    });
    if (!promotion) {
      return {
        success: false,
        message: `Promotion với ID: ${promotionId} không tồn tại`,
      };
    }

    const promotionProducts = await this.prisma.promotionProduct.findMany({
      where: { promotionId },
      orderBy: { createdAt: 'desc' },
      include: {
        promotion: true,
        product: true,
        giftProduct: true,
      },
    });

    if (promotionProducts.length === 0) {
      return {
        success: true,
        message: 'Chưa có sản phẩm nào trong chương trình khuyến mãi này',
        data: [],
      };
    }

    return {
      success: true,
      message: 'Lấy danh sách sản phẩm khuyến mãi thành công',
      data: promotionProducts.map((p) => new PromotionProductResponseDto(p)),
    };
  }
}