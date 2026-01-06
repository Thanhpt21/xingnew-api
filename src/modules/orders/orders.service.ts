import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { Prisma, OrderStatus, PaymentStatus } from '@prisma/client';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { OrderResponseDto } from './dto/order-response.dto';

@Injectable()
export class OrdersService {
  constructor(
    private prisma: PrismaService,
  ) {}

  // Tạo đơn hàng
  async create(userId: number, dto: CreateOrderDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException(`Người dùng ID ${userId} không tồn tại`);

    if (!dto.items?.length) {
      throw new BadRequestException('Thiếu thông tin sản phẩm');
    }

    // Validate các trường quan hệ
    if (dto.paymentMethodId) {
      const paymentMethod = await this.prisma.paymentMethod.findUnique({
        where: { id: dto.paymentMethodId }
      });
      if (!paymentMethod) {
        throw new BadRequestException(`Phương thức thanh toán ID ${dto.paymentMethodId} không tồn tại`);
      }
    }

    if (dto.shippingAddressId) {
      const shippingAddress = await this.prisma.shippingAddress.findUnique({
        where: { id: dto.shippingAddressId }
      });
      if (!shippingAddress) {
        throw new BadRequestException(`Địa chỉ giao hàng ID ${dto.shippingAddressId} không tồn tại`);
      }
    }

    const deductStatuses: OrderStatus[] = [OrderStatus.PAID, OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED];

    // Kiểm tra sản phẩm/variant và đủ kho
    for (const item of dto.items) {
      // Phải có ít nhất một trong hai: productVariantId hoặc productId
      if (!item.productVariantId && !item.productId) {
        throw new BadRequestException('Mỗi sản phẩm phải có productVariantId hoặc productId');
      }

      // Kiểm tra variant nếu có
      if (item.productVariantId) {
        const variant = await this.prisma.productVariant.findUnique({
          where: { id: item.productVariantId },
          include: { product: true },
        });

        if (!variant) {
          throw new BadRequestException(`Không tìm thấy biến thể sản phẩm có id = ${item.productVariantId}`);
        }

        // Kiểm tra số lượng tồn kho của variant
        if (dto.status && deductStatuses.includes(dto.status)) {
          if (variant.stock < item.quantity) {
            throw new BadRequestException(`Số lượng tồn kho không đủ cho sản phẩm ${variant.product?.name || variant.sku}`);
          }
        }

        // Đảm bảo productId khớp với variant
        if (item.productId && item.productId !== variant.productId) {
          throw new BadRequestException(`productId không khớp với variant ${item.productVariantId}`);
        }

        // Nếu không có productId, lấy từ variant
        if (!item.productId) {
          item.productId = variant.productId;
        }
      } else if (item.productId) {
        // Kiểm tra product nếu chỉ có productId
        const product = await this.prisma.product.findUnique({
          where: { id: item.productId }
        });
        if (!product) {
          throw new BadRequestException(`Không tìm thấy sản phẩm có id = ${item.productId}`);
        }
      }

      // Kiểm tra giá
      if (!item.unitPrice || item.unitPrice <= 0) {
        throw new BadRequestException(`Giá sản phẩm không hợp lệ cho item: ${item.productVariantId || item.productId}`);
      }

      // Kiểm tra gift product nếu có
      if (item.giftProductId) {
        const giftProduct = await this.prisma.product.findUnique({
          where: { id: item.giftProductId }
        });
        if (!giftProduct) {
          throw new BadRequestException(`Quà tặng ID ${item.giftProductId} không tồn tại`);
        }
      }
    }

    // Tính tổng tiền (có thể tính lại để đảm bảo chính xác)
    const totalAmount = dto.items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    );

    // Tạo đơn hàng - LOẠI BỎ shippingInfo
    const order = await this.prisma.order.create({
      data: {
        userId: userId,
        totalAmount: dto.totalAmount || totalAmount,
        status: dto.status ?? OrderStatus.DRAFT,
        paymentStatus: dto.paymentStatus ?? PaymentStatus.PENDING,
        shippingFee: dto.shippingFee ?? 0,
        deliveryMethod: dto.deliveryMethod || 'STANDARD',
        paymentMethodId: dto.paymentMethodId,
        shippingAddressId: dto.shippingAddressId,
      },
    });

    // Tạo order items
    await this.prisma.orderItem.createMany({
      data: dto.items.map((item) => ({
        orderId: order.id,
        productVariantId: item.productVariantId,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        giftProductId: item.giftProductId ?? null,
        giftQuantity: item.giftQuantity ?? 0,
      })),
    });

    // Trừ kho nếu trạng thái đơn hàng cần trừ kho ngay
    const statusDeductImmediately: OrderStatus[] = [OrderStatus.PAID, OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED];
    if (dto.status && statusDeductImmediately.includes(dto.status)) {
      await this.updateStockFromOrder(order.id, 'DEDUCT');
    }

    // Lấy order đầy đủ quan hệ để trả về frontend
    const created = await this.prisma.order.findUnique({
      where: { id: order.id },
      include: {
        items: {
          include: {
            productVariant: {
              include: { product: true },
            },
            product: true,
          },
        },
        payments: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            gender: true,
            avatar: true,
            isActive: true,
            type_account: true,
            createdAt: true,
            updatedAt: true,
          }
        },
        paymentMethod: true,
        shippingAddress: true,
      },
    });

    if (!created) {
      throw new BadRequestException('Không tìm thấy đơn hàng sau khi tạo');
    }

    return {
      success: true,
      message: 'Tạo đơn hàng thành công',
      data: new OrderResponseDto(created as any),
    };
  }

  // Lấy danh sách order (có phân trang, tìm kiếm)
  async getOrders(
    page = 1,
    limit = 10,
    userId?: number,
    status?: string,
    search = '',
    startDate?: Date,
    endDate?: Date,
  ) {
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {};
    
    if (userId) where.userId = userId;
    if (status) where.status = status as OrderStatus;

    // Tìm kiếm theo ID, tên người dùng, email
    if (search) {
      const searchNum = Number(search);
      where.OR = [
        ...(isNaN(searchNum) ? [] : [{ id: searchNum }]),
        {
          user: {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ]
          }
        }
      ].filter(Boolean) as Prisma.OrderWhereInput[];
    }

    // Filter theo ngày
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        include: {
          items: {
            include: { 
              productVariant: { 
                include: { 
                  product: {
                    include: {
                      brand: true,
                      category: true,
                    }
                  } 
                } 
              },
              product: true,
            },
          },
          payments: {
            include: {
              method: true,
            }
          },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              gender: true,
              avatar: true,
              isActive: true,
              type_account: true,
              createdAt: true,
              updatedAt: true,
            }
          },
          paymentMethod: true,
          shippingAddress: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách đơn hàng thành công',
      data: {
        data: orders.map((o) => new OrderResponseDto(o as any)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  // Lấy chi tiết order theo ID
  async getOrderById(id: number) {
    const order = await this.prisma.order.findUnique({
      where: { 
        id,
      },
      include: {
        items: { 
          include: { 
            productVariant: { 
              include: { 
                product: {
                  include: {
                    brand: true,
                    category: true,
                  }
                }
              } 
            },
            product: true,
          } 
        },
        payments: {
          include: {
            method: true,
          }
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            gender: true,
            avatar: true,
            isActive: true,
            type_account: true,
            createdAt: true,
            updatedAt: true,
          }
        },
        paymentMethod: true,
        shippingAddress: true,
      },
    });

    if (!order) {
      return { 
        success: false, 
        message: 'Đơn hàng không tồn tại', 
        data: null 
      };
    }

    return {
      success: true,
      message: 'Lấy đơn hàng thành công',
      data: new OrderResponseDto(order as any),
    };
  }

  async updateOrder(id: number, dto: UpdateOrderDto) {
    const existing = await this.prisma.order.findUnique({ 
      where: { 
        id,
      },
      include: {
        items: true,
      }
    });
    
    if (!existing) {
      return { 
        success: false, 
        message: 'Đơn hàng không tồn tại' 
      };
    }

    const oldStatus = existing.status;
    const newStatus = dto.status ?? oldStatus;

    // Define allowed transitions
    const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
      [OrderStatus.DRAFT]: [OrderStatus.PAID_PENDING, OrderStatus.CANCELLED],
      [OrderStatus.PAID_PENDING]: [OrderStatus.PAID, OrderStatus.CANCELLED],
      [OrderStatus.PAID]: [OrderStatus.PROCESSING, OrderStatus.REFUNDED],
      [OrderStatus.PROCESSING]: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
      [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
      [OrderStatus.DELIVERED]: [OrderStatus.REFUNDED],
      [OrderStatus.CANCELLED]: [],
      [OrderStatus.REFUNDED]: [],
    };

    // Validate status transition
    if (newStatus !== oldStatus) {
      if (!allowedTransitions[oldStatus]?.includes(newStatus)) {
        return { 
          success: false, 
          message: `Không thể chuyển từ trạng thái ${oldStatus} sang ${newStatus}` 
        };
      }

      // Update stock based on status change
      await this.handleStockUpdate(existing.id, oldStatus, newStatus, existing.items);
    }

    // Validate relations
    if (dto.paymentMethodId) {
      const paymentMethod = await this.prisma.paymentMethod.findUnique({
        where: { id: dto.paymentMethodId }
      });
      if (!paymentMethod) {
        throw new BadRequestException(`Phương thức thanh toán ID ${dto.paymentMethodId} không tồn tại`);
      }
    }

    if (dto.shippingAddressId) {
      const shippingAddress = await this.prisma.shippingAddress.findUnique({
        where: { id: dto.shippingAddressId }
      });
      if (!shippingAddress) {
        throw new BadRequestException(`Địa chỉ giao hàng ID ${dto.shippingAddressId} không tồn tại`);
      }
    }

    // Cập nhật đơn hàng - LOẠI BỎ shippingInfo
    const updated = await this.prisma.order.update({
      where: { id },
      data: dto,
      include: {
        items: { 
          include: { 
            productVariant: { 
              include: { 
                product: true 
              } 
            },
            product: true,
          } 
        },
        payments: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            gender: true,
            avatar: true,
            isActive: true,
            type_account: true,
            createdAt: true,
            updatedAt: true,
          }
        },
        paymentMethod: true,
        shippingAddress: true,
      },
    });

    return {
      success: true,
      message: 'Cập nhật đơn hàng thành công',
      data: new OrderResponseDto(updated as any),
    };
  }

  private async handleStockUpdate(
    orderId: number, 
    oldStatus: OrderStatus, 
    newStatus: OrderStatus,
    items: any[]
  ) {
    const deductStatuses: OrderStatus[] = [OrderStatus.PAID, OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED];
    const restoreStatuses: OrderStatus[] = [OrderStatus.CANCELLED, OrderStatus.REFUNDED];

    // Trừ kho khi chuyển sang trạng thái cần trừ
    if (deductStatuses.includes(newStatus) && !deductStatuses.includes(oldStatus)) {
      await this.updateStock(items, 'DEDUCT');
      
      // Cập nhật số lượng đã bán cho sản phẩm
      for (const item of items) {
        await this.updateProductSoldQuantity(item, 'INCREMENT');
      }
    }
    
    // Cộng lại kho khi hủy/hoàn tiền
    if (restoreStatuses.includes(newStatus) && !restoreStatuses.includes(oldStatus)) {
      await this.updateStock(items, 'RESTORE');
      
      // Giảm số lượng đã bán cho sản phẩm
      for (const item of items) {
        await this.updateProductSoldQuantity(item, 'DECREMENT');
      }
    }
  }

  private async updateStock(items: any[], action: 'DEDUCT' | 'RESTORE') {
    for (const item of items) {
      // Chỉ trừ kho nếu có productVariantId (vì stock nằm ở variant)
      if (item.productVariantId) {
        await this.prisma.productVariant.update({
          where: { id: item.productVariantId },
          data: {
            stock: action === 'DEDUCT' 
              ? { decrement: item.quantity }
              : { increment: item.quantity }
          }
        });
      }
    }
  }

  private async updateProductSoldQuantity(item: any, action: 'INCREMENT' | 'DECREMENT') {
    // Cập nhật số lượng bán cho product
    if (item.productId) {
      await this.prisma.product.update({
        where: { id: item.productId },
        data: {
          numberSold: action === 'INCREMENT'
            ? { increment: item.quantity }
            : { decrement: item.quantity }
        }
      });
    }
  }

  // Helper method để trừ kho từ đơn hàng
  private async updateStockFromOrder(orderId: number, action: 'DEDUCT' | 'RESTORE') {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
      },
    });

    if (!order) return;

    await this.updateStock(order.items, action);
    
    // Cập nhật số lượng đã bán
    for (const item of order.items) {
      await this.updateProductSoldQuantity(item, action === 'DEDUCT' ? 'INCREMENT' : 'DECREMENT');
    }
  }

  // Xóa order
  async deleteOrder(id: number) {
    const existing = await this.prisma.order.findUnique({ 
      where: { 
        id,
      },
      include: {
        items: true,
      }
    });
    
    if (!existing) {
      return { 
        success: false, 
        message: 'Đơn hàng không tồn tại' 
      };
    }

    // Chỉ cho phép xóa đơn hàng ở trạng thái DRAFT hoặc CANCELLED
    if (existing.status !== OrderStatus.DRAFT && existing.status !== OrderStatus.CANCELLED) {
      return { 
        success: false, 
        message: 'Chỉ có thể xóa đơn hàng ở trạng thái DRAFT hoặc CANCELLED' 
      };
    }

    // Nếu đơn hàng đã trừ kho, cộng lại kho trước khi xóa
    if (existing.status === OrderStatus.CANCELLED) {
      await this.updateStock(existing.items, 'RESTORE');
      
      // Giảm số lượng đã bán
      for (const item of existing.items) {
        await this.updateProductSoldQuantity(item, 'DECREMENT');
      }
    }

    await this.prisma.order.delete({ where: { id } });

    return { 
      success: true, 
      message: 'Xóa đơn hàng thành công' 
    };
  }

  // Lấy đơn hàng của người dùng
  async getOrdersByUser(userId: number, page = 1, limit = 10) {
    const skip = (page - 1) * limit;

    const where = {
      userId,
    };

    const orders = await this.prisma.order.findMany({
      where,
      skip,
      take: Number(limit),
      include: {
        items: {
          include: { 
            productVariant: { 
              include: { 
                product: true 
              } 
            },
            product: true,
          },
        },
        payments: {
          include: {
            method: true,
          }
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            gender: true,
            avatar: true,
            isActive: true,
            type_account: true,
            createdAt: true,
            updatedAt: true,
          }
        },
        paymentMethod: true,
        shippingAddress: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const total = await this.prisma.order.count({ where });

    return {
      success: true,
      message: 'Lấy danh sách đơn hàng của người dùng thành công',
      data: {
        data: orders.map((order) => new OrderResponseDto(order as any)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  // Kiểm tra người dùng đã mua sản phẩm chưa
  async checkUserPurchasedProduct(productId: number, userId: number) {
    const order = await this.prisma.order.findFirst({
      where: {
        userId: userId,
        status: OrderStatus.DELIVERED
      },
      include: {
        items: {
          where: {
            OR: [
              { productVariant: { productId: productId } },
              { productId: productId }
            ]
          },
          include: {
            productVariant: {
              select: {
                id: true,
                productId: true
              }
            },
            product: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    // Nếu không tìm thấy order hoặc order không có item nào
    if (!order || !order.items || order.items.length === 0) {
      return {
        success: true,
        data: {
          hasPurchased: false,
          orderId: null,
          orderItemId: null
        }
      };
    }

    // Lấy item đầu tiên (nếu có nhiều lần mua cùng sản phẩm)
    const firstItem = order.items[0];

    return {
      success: true,
      data: {
        hasPurchased: true,
        orderId: order.id,
        orderItemId: firstItem.id,
        orderStatus: order.status,
        purchasedAt: order.createdAt,
        productName: firstItem.product?.name || 'Sản phẩm'
      }
    };
  }

  // Thống kê doanh thu
  async getTotalRevenue(
    startDate: string | Date,
    endDate: string | Date,
    status: OrderStatus = OrderStatus.DELIVERED
  ) {
    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      
      // Đảm bảo end date bao gồm cả ngày cuối
      end.setHours(23, 59, 59, 999);

      // Validate dates
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new BadRequestException('Ngày tháng không hợp lệ');
      }
      
      if (start > end) {
        throw new BadRequestException('Ngày bắt đầu không thể lớn hơn ngày kết thúc');
      }

      // Tính tổng doanh thu từ các đơn hàng
      const revenueResult = await this.prisma.order.aggregate({
        where: {
          status: status,
          createdAt: {
            gte: start,
            lte: end
          }
        },
        _sum: {
          totalAmount: true
        }
      });

      const totalRevenue = revenueResult._sum.totalAmount || 0;

      return {
        success: true,
        message: 'Thống kê doanh thu thành công',
        data: {
          totalRevenue,
          currency: 'VND',
          startDate: start,
          endDate: end,
          status: status
        }
      };
    } catch (error) {
      console.error('Lỗi thống kê doanh thu:', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('Lỗi khi thống kê doanh thu: ' + error.message);
    }
  }

  // Thống kê tổng số đơn hàng
  async getTotalOrders(
    startDate: string | Date,
    endDate: string | Date,
    status?: OrderStatus
  ) {
    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      
      // Validate dates
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new BadRequestException('Ngày tháng không hợp lệ');
      }
      
      if (start > end) {
        throw new BadRequestException('Ngày bắt đầu không thể lớn hơn ngày kết thúc');
      }

      const whereClause: Prisma.OrderWhereInput = {
        createdAt: {
          gte: start,
          lte: end
        }
      };

      // Thêm điều kiện status nếu có
      if (status) {
        whereClause.status = status;
      }

      // Đếm tổng số đơn hàng
      const totalOrders = await this.prisma.order.count({
        where: whereClause
      });

      // Thống kê theo từng trạng thái
      const ordersByStatus = await this.prisma.order.groupBy({
        by: ['status'],
        where: whereClause,
        _count: {
          id: true
        }
      });

      return {
        success: true,
        message: 'Thống kê số lượng đơn hàng thành công',
        data: {
          totalOrders,
          startDate: start,
          endDate: end,
          status: status || 'ALL',
          breakdownByStatus: ordersByStatus.map(item => ({
            status: item.status,
            count: item._count.id
          }))
        }
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('Lỗi khi thống kê số lượng đơn hàng: ' + error.message);
    }
  }

  // Thống kê doanh số tổng hợp
  async getSalesStatistics(
    startDate: string | Date,
    endDate: string | Date
  ) {
    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      
      // Validate dates
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new BadRequestException('Ngày tháng không hợp lệ');
      }
      
      if (start > end) {
        throw new BadRequestException('Ngày bắt đầu không thể lớn hơn ngày kết thúc');
      }

      const whereClause: Prisma.OrderWhereInput = {
        createdAt: {
          gte: start,
          lte: end
        }
      };

      // Thống kê tổng hợp
      const [totalRevenueResult, totalOrdersCount, ordersByStatus] = await Promise.all([
        // Tổng doanh thu từ các đơn hàng đã giao
        this.prisma.order.aggregate({
          where: {
            ...whereClause,
            status: OrderStatus.DELIVERED
          },
          _sum: {
            totalAmount: true
          }
        }),
        
        // Tổng số đơn hàng
        this.prisma.order.count({
          where: whereClause
        }),
        
        // Thống kê theo trạng thái
        this.prisma.order.groupBy({
          by: ['status'],
          where: whereClause,
          _count: {
            id: true
          },
          _sum: {
            totalAmount: true
          }
        })
      ]);

      const totalRevenue = totalRevenueResult._sum.totalAmount || 0;
      const totalOrders = totalOrdersCount;

      // Tính tỷ lệ đơn hàng thành công
      const deliveredOrders = ordersByStatus.find(item => item.status === OrderStatus.DELIVERED)?._count.id || 0;
      const successRate = totalOrders > 0 ? (deliveredOrders / totalOrders) * 100 : 0;

      return {
        success: true,
        message: 'Thống kê doanh số thành công',
        data: {
          summary: {
            totalRevenue,
            totalOrders,
            successRate: Math.round(successRate * 100) / 100,
            currency: 'VND',
            period: {
              startDate: start,
              endDate: end
            }
          },
          breakdown: {
            byStatus: ordersByStatus.map(item => ({
              status: item.status,
              orderCount: item._count.id,
              revenue: item._sum.totalAmount || 0
            }))
          }
        }
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('Lỗi khi thống kê doanh số: ' + error.message);
    }
  }

  // Thống kê doanh thu theo tháng
  async getMonthlyRevenue(year: number = new Date().getFullYear()) {
    try {
      const startDate = new Date(year, 0, 1);
      const endDate = new Date(year, 11, 31, 23, 59, 59, 999);

      // Lấy dữ liệu doanh thu theo từng tháng
      const monthlyRevenue = await this.prisma.$queryRaw`
        SELECT 
          EXTRACT(MONTH FROM "createdAt") as month,
          SUM("totalAmount") as revenue,
          COUNT(*) as order_count
        FROM "Order" 
        WHERE 
          "status" = 'DELIVERED'
          AND "createdAt" >= ${startDate}
          AND "createdAt" <= ${endDate}
        GROUP BY EXTRACT(MONTH FROM "createdAt")
        ORDER BY month
      `;

      // Tạo mảng đầy đủ 12 tháng
      const fullYearData = Array.from({ length: 12 }, (_, i) => {
        const month = i + 1;
        const found = (monthlyRevenue as any[]).find((item: any) => Number(item.month) === month);
        
        return {
          month,
          revenue: found ? Number(found.revenue) : 0,
          orderCount: found ? Number(found.order_count) : 0
        };
      });

      return {
        success: true,
        message: 'Thống kê doanh thu theo tháng thành công',
        data: {
          year,
          monthlyData: fullYearData
        }
      };
    } catch (error) {
      console.error('Lỗi thống kê doanh thu theo tháng:', error);
      throw new BadRequestException('Lỗi khi thống kê doanh thu theo tháng: ' + error.message);
    }
  }

  // Lấy thống kê đơn hàng mới nhất (cho dashboard)
  async getDashboardStats() {
    const today = new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startOfYear = new Date(today.getFullYear(), 0, 1);

    const [
      totalOrders,
      todayOrders,
      monthlyOrders,
      yearlyOrders,
      totalRevenue,
      todayRevenue,
      monthlyRevenue,
      yearlyRevenue,
      pendingOrders,
      processingOrders,
    ] = await Promise.all([
      // Tổng đơn hàng
      this.prisma.order.count(),
      
      // Đơn hàng hôm nay
      this.prisma.order.count({
        where: {
          createdAt: { gte: startOfDay }
        }
      }),
      
      // Đơn hàng tháng này
      this.prisma.order.count({
        where: {
          createdAt: { gte: startOfMonth }
        }
      }),
      
      // Đơn hàng năm nay
      this.prisma.order.count({
        where: {
          createdAt: { gte: startOfYear }
        }
      }),
      
      // Tổng doanh thu
      this.prisma.order.aggregate({
        where: { status: OrderStatus.DELIVERED },
        _sum: { totalAmount: true }
      }),
      
      // Doanh thu hôm nay
      this.prisma.order.aggregate({
        where: { 
          status: OrderStatus.DELIVERED,
          createdAt: { gte: startOfDay }
        },
        _sum: { totalAmount: true }
      }),
      
      // Doanh thu tháng này
      this.prisma.order.aggregate({
        where: { 
          status: OrderStatus.DELIVERED,
          createdAt: { gte: startOfMonth }
        },
        _sum: { totalAmount: true }
      }),
      
      // Doanh thu năm nay
      this.prisma.order.aggregate({
        where: { 
          status: OrderStatus.DELIVERED,
          createdAt: { gte: startOfYear }
        },
        _sum: { totalAmount: true }
      }),
      
      // Đơn hàng chờ xử lý
      this.prisma.order.count({
        where: { status: OrderStatus.PAID_PENDING }
      }),
      
      // Đơn hàng đang xử lý
      this.prisma.order.count({
        where: { status: OrderStatus.PROCESSING }
      }),
    ]);

    return {
      success: true,
      message: 'Lấy thống kê dashboard thành công',
      data: {
        orders: {
          total: totalOrders,
          today: todayOrders,
          monthly: monthlyOrders,
          yearly: yearlyOrders,
          pending: pendingOrders,
          processing: processingOrders,
        },
        revenue: {
          total: totalRevenue._sum.totalAmount || 0,
          today: todayRevenue._sum.totalAmount || 0,
          monthly: monthlyRevenue._sum.totalAmount || 0,
          yearly: yearlyRevenue._sum.totalAmount || 0,
        }
      }
    };
  }

  // Kiểm tra số lượng tồn kho
  async checkStockAvailability(productVariantId: number, quantity: number) {
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: productVariantId },
      select: { stock: true, product: { select: { name: true } } }
    });

    if (!variant) {
      return {
        success: false,
        message: 'Sản phẩm không tồn tại',
        data: { available: false, requested: quantity, availableStock: 0 }
      };
    }

    const available = variant.stock >= quantity;

    return {
      success: true,
      message: available ? 'Còn đủ hàng' : 'Không đủ hàng',
      data: {
        available,
        requested: quantity,
        availableStock: variant.stock,
        productName: variant.product?.name
      }
    };
  }
}