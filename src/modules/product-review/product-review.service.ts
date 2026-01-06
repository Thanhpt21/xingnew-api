import { Injectable } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CreateProductReviewDto } from './dto/create-product-review.dto';
import { UpdateProductReviewDto } from './dto/update-product-review.dto';
import { ProductReviewResponseDto } from './dto/product-review-response.dto';
import { ValidationHelper } from 'src/core/helpers/validation.helper';

@Injectable()
export class ProductReviewService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async create(dto: CreateProductReviewDto, userId: number) {
    // 1. Kiểm tra bắt buộc phải có orderId và orderItemId
    if (!dto.orderId || !dto.orderItemId) {
      return { 
        success: false, 
        message: 'Bạn chỉ có thể đánh giá sản phẩm đã mua. Vui lòng cung cấp thông tin đơn hàng.' 
      };
    }

    // 2. Kiểm tra sản phẩm có tồn tại không
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId },
    });
    if (!product) {
      return { success: false, message: 'Sản phẩm không tồn tại' };
    }

    // 3. Kiểm tra người dùng đã đánh giá sản phẩm này chưa
    const existingReview = await this.prisma.productReview.findFirst({
      where: {
        productId: dto.productId,
        userId: userId,
      },
    });
    if (existingReview) {
      return { success: false, message: 'Bạn đã đánh giá sản phẩm này rồi' };
    }

    // 4. Kiểm tra đơn hàng có tồn tại và thuộc về user hiện tại không
    const order = await this.prisma.order.findFirst({
      where: { 
        id: dto.orderId, 
        userId: userId, 
      },
    });
    if (!order) {
      return { 
        success: false, 
        message: 'Đơn hàng không tồn tại hoặc không thuộc về bạn' 
      };
    }

    // 5. Kiểm tra orderItem có tồn tại, thuộc đơn hàng này và chứa sản phẩm này không
    const orderItem = await this.prisma.orderItem.findFirst({
      where: { 
        id: dto.orderItemId,
        orderId: dto.orderId,
      },
      include: {
        productVariant: {
          select: { productId: true },
        }
      }
    });

    if (!orderItem) {
      return { 
        success: false, 
        message: 'Mục đơn hàng không tồn tại hoặc không thuộc đơn hàng này' 
      };
    }

    // 6. Kiểm tra orderItem có chứa sản phẩm đang đánh giá không
    if (orderItem.productVariant?.productId !== dto.productId) {
      return { 
        success: false, 
        message: 'Sản phẩm này không có trong đơn hàng của bạn' 
      };
    }

    // 7. Kiểm tra trạng thái đơn hàng
    if (order.status !== 'DELIVERED') {
      return { 
        success: false, 
        message: 'Bạn chỉ có thể đánh giá sau khi đơn hàng được giao thành công' 
      };
    }

    // 8. Kiểm tra rating hợp lệ (1-5 sao)
    const rating = ValidationHelper.parseNumber(dto.rating);
    if (!rating || rating < 1 || rating > 5) {
      return { 
        success: false, 
        message: 'Đánh giá phải từ 1 đến 5 sao' 
      };
    }

    // 9. Tạo review và cập nhật Product trong một transaction
    const review = await this.prisma.$transaction(async (tx) => {
      // Tạo review
      const newReview = await tx.productReview.create({
        data: {
          productId: dto.productId,
          userId: userId,
          rating: rating,
          orderId: dto.orderId,
          orderItemId: dto.orderItemId,
          isPurchased: true,
          comment: dto.comment || null,
        },
      });

      // Lấy tổng số reviews và tổng ratings hiện tại
      const agg = await tx.productReview.aggregate({
        where: { productId: dto.productId },
        _count: { id: true },
        _avg: { rating: true },
      });

      // Cập nhật sản phẩm
      await tx.product.update({
        where: { id: dto.productId },
        data: {
          totalReviews: agg._count.id,
          totalRatings: agg._avg.rating || 0,
        },
      });

      return newReview;
    });

    return {
      success: true,
      message: 'Đánh giá sản phẩm thành công',
      data: new ProductReviewResponseDto(review),
    };
  }

  async getProductReviews(page = 1, limit = 10, search = '') {
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where.OR = [
        { comment: { contains: search, mode: 'insensitive' } },
        { product: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [reviews, total] = await this.prisma.$transaction([
      this.prisma.productReview.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { 
          product: true, 
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              avatar: true,
            }
          } 
        },
      }),
      this.prisma.productReview.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách đánh giá sản phẩm thành công',
      data: {
        data: reviews.map((r) => new ProductReviewResponseDto(r)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getProductReviewById(id: number) {
    const review = await this.prisma.productReview.findFirst({
      where: { id },
      include: { 
        product: true, 
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatar: true,
          }
        } 
      },
    });

    if (!review) {
      return { success: false, message: 'Đánh giá không tồn tại' };
    }

    return {
      success: true,
      message: 'Lấy đánh giá sản phẩm thành công',
      data: new ProductReviewResponseDto(review),
    };
  }

  async updateProductReview(id: number, dto: UpdateProductReviewDto, userId: number) {
    // Kiểm tra xem đánh giá có tồn tại không
    const review = await this.prisma.productReview.findFirst({
      where: { id },
    });

    if (!review) {
      return { success: false, message: 'Đánh giá không tồn tại' };
    }

    // Kiểm tra quyền chỉnh sửa (chỉ người tạo đánh giá hoặc admin có thể chỉnh sửa)
    if (review.userId !== userId) {
      return { success: false, message: 'Bạn không có quyền chỉnh sửa đánh giá này' };
    }

    // Kiểm tra tính hợp lệ của productId, orderId, orderItemId nếu được cập nhật
    let productId = review.productId;

    if (dto.productId && dto.productId !== review.productId) {
      const product = await this.prisma.product.findFirst({
        where: { id: dto.productId },
      });
      if (!product) {
        return { success: false, message: 'Sản phẩm không tồn tại' };
      }
      productId = dto.productId;
    }

    if (dto.orderId && dto.orderId !== review.orderId) {
      const order = await this.prisma.order.findFirst({
        where: { id: dto.orderId },
      });
      if (!order) {
        return { success: false, message: 'Đơn hàng không tồn tại' };
      }
    }

    if (dto.orderItemId && dto.orderItemId !== review.orderItemId) {
      const orderItem = await this.prisma.orderItem.findFirst({
        where: { id: dto.orderItemId },
      });
      if (!orderItem) {
        return { success: false, message: 'Mục đơn hàng không tồn tại' };
      }
    }

    // Transaction: update review và cập nhật tổng rating cho sản phẩm
    const updatedReview = await this.prisma.$transaction(async (tx) => {
      // 1. Cập nhật review
      const updated = await tx.productReview.update({
        where: { id },
        data: {
          productId: productId,
          rating: dto.rating !== undefined ? ValidationHelper.parseNumber(dto.rating) ?? review.rating : review.rating,
          orderId: dto.orderId ?? review.orderId,
          orderItemId: dto.orderItemId ?? review.orderItemId,
          isPurchased: dto.isPurchased !== undefined ? ValidationHelper.parseBoolean(dto.isPurchased) : review.isPurchased,
          comment: dto.comment ?? review.comment,
        },
      });

      // 2. Tính lại tổng số reviews và trung bình rating
      const agg = await tx.productReview.aggregate({
        where: { productId: productId },
        _count: { id: true },
        _avg: { rating: true },
      });

      // 3. Cập nhật product
      await tx.product.update({
        where: { id: productId },
        data: {
          totalReviews: agg._count.id,
          totalRatings: agg._avg.rating || 0,
        },
      });

      return updated;
    });

    return {
      success: true,
      message: 'Cập nhật đánh giá sản phẩm thành công',
      data: new ProductReviewResponseDto(updatedReview),
    };
  }

  async deleteProductReview(id: number) {
    const review = await this.prisma.productReview.findFirst({
      where: { id },
    });

    if (!review) {
      return { success: false, message: 'Đánh giá không tồn tại' };
    }

    await this.prisma.productReview.delete({ where: { id } });

    return {
      success: true,
      message: 'Xóa đánh giá sản phẩm thành công',
    };
  }

  async getProductReviewsByProductId(productId: number, page = 1, limit = 10, search = '') {
    const skip = (page - 1) * limit;

    // Kiểm tra xem sản phẩm có tồn tại không
    const product = await this.prisma.product.findFirst({
      where: { id: productId },
    });
    if (!product) {
      return { success: false, message: 'Sản phẩm không tồn tại' };
    }

    const where: any = {
      productId,
    };
    if (search) {
      where.OR = [
        { comment: { contains: search, mode: 'insensitive' } },
        { user: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [reviews, total] = await this.prisma.$transaction([
      this.prisma.productReview.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { 
          product: true, 
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              avatar: true,
            }
          } 
        },
      }),
      this.prisma.productReview.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách đánh giá theo sản phẩm thành công',
      data: {
        data: reviews.map((r) => new ProductReviewResponseDto(r)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getProductReviewsByUserId(userId: number, page = 1, limit = 10) {
    const skip = (page - 1) * limit;

    const where: any = {
      userId,
    };

    const [reviews, total] = await this.prisma.$transaction([
      this.prisma.productReview.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { 
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              thumb: true,
              basePrice: true,
            }
          }, 
        },
      }),
      this.prisma.productReview.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách đánh giá của người dùng thành công',
      data: {
        data: reviews.map((r) => new ProductReviewResponseDto(r)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }
}