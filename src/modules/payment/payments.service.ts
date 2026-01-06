import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { Prisma, PaymentStatus } from '@prisma/client';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { UpdatePaymentDto } from './dto/update-payment.dto';
import { PaymentResponseDto } from './dto/payment-response.dto';
import { convertVnpDate } from 'src/utils/date.util';

@Injectable()
export class PaymentsService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async create(dto: CreatePaymentDto) {
    // Kiểm tra order tồn tại
    const order = await this.prisma.order.findUnique({
      where: { 
        id: dto.orderId,
      },
    });

    if (!order) {
      throw new BadRequestException(`Order ID ${dto.orderId} không tồn tại`);
    }

    // Kiểm tra payment method tồn tại
    const paymentMethod = await this.prisma.paymentMethod.findUnique({
      where: { 
        id: dto.methodId,
      },
    });

    if (!paymentMethod) {
      throw new BadRequestException(`Payment method ID ${dto.methodId} không tồn tại`);
    }

    // Kiểm tra payment đã tồn tại cho order này chưa
    const existingPayment = await this.prisma.payment.findFirst({
      where: {
        orderId: dto.orderId,
        status: PaymentStatus.SUCCESS,
      },
    });

    if (existingPayment) {
      throw new BadRequestException('Order này đã được thanh toán thành công');
    }

    const payment = await this.prisma.payment.create({
      data: {
        orderId: dto.orderId,
        methodId: dto.methodId,
        amount: dto.amount,
        currency: dto.currency ?? 'VND',
        status: dto.status ?? PaymentStatus.PENDING,
        transactionId: dto.transactionId,
        providerData: dto.providerData
          ? (dto.providerData as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      },
      include: {
        method: true,
        order: {
          select: {
            id: true,
            userId: true,
            totalAmount: true,
            status: true,
          },
        },
      },
    });

    return {
      success: true,
      message: 'Tạo thanh toán thành công',
      data: new PaymentResponseDto(payment),
    };
  }

  async getPayments(
    page = 1,
    limit = 10,
    orderId?: number,
    status?: string,
    methodId?: number,
    search = '',
    startDate?: Date,
    endDate?: Date,
  ) {
    const skip = (page - 1) * limit;

    const where: Prisma.PaymentWhereInput = {};

    if (orderId) where.orderId = orderId;
    if (status) where.status = status as PaymentStatus;
    if (methodId) where.methodId = methodId;
    
    if (search) {
      where.OR = [
        { id: Number.isNaN(+search) ? undefined : +search },
      ].filter(Boolean);
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const [payments, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        skip,
        take: limit,
        include: {
          method: true,
          order: {
            select: {
              id: true,
              userId: true,
              totalAmount: true,
              status: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                }
              }
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách thanh toán thành công',
      data: {
        data: payments.map((p) => new PaymentResponseDto(p)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getPaymentById(id: number) {
    const payment = await this.prisma.payment.findUnique({
      where: {
        id,
      },
      include: {
        method: true,
        order: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
            items: {
              include: {
                productVariant: {
                  include: {
                    product: true,
                  }
                }
              }
            }
          },
        },
      },
    });

    if (!payment) {
      throw new BadRequestException('Thanh toán không tồn tại');
    }

    return {
      success: true,
      message: 'Lấy thông tin thanh toán thành công',
      data: new PaymentResponseDto(payment),
    };
  }

  async updatePayment(id: number, dto: UpdatePaymentDto) {
    const existing = await this.prisma.payment.findUnique({
      where: {
        id,
      },
    });

    if (!existing) {
      throw new BadRequestException('Thanh toán không tồn tại');
    }

    // Không cho phép cập nhật payment đã thành công
    if (existing.status === PaymentStatus.SUCCESS && dto.status && dto.status !== PaymentStatus.SUCCESS) {
      throw new BadRequestException('Không thể thay đổi trạng thái của thanh toán đã thành công');
    }

    const updated = await this.prisma.payment.update({
      where: { id },
      data: {
        ...dto,
        providerData: dto.providerData
          ? (dto.providerData as unknown as Prisma.InputJsonValue)
          : undefined,
      },
      include: {
        method: true,
        order: {
          select: {
            id: true,
            userId: true,
            totalAmount: true,
            status: true,
          },
        },
      },
    });

    // Nếu cập nhật trạng thái thành SUCCESS, cập nhật luôn order
    if (dto.status === PaymentStatus.SUCCESS) {
      await this.prisma.order.update({
        where: { id: existing.orderId },
        data: {
          status: 'PAID',
          paymentStatus: PaymentStatus.SUCCESS,
        },
      });
    }

    return {
      success: true,
      message: 'Cập nhật thanh toán thành công',
      data: new PaymentResponseDto(updated),
    };
  }

  async deletePayment(id: number) {
    const existing = await this.prisma.payment.findUnique({
      where: {
        id,
      },
    });

    if (!existing) {
      throw new BadRequestException('Thanh toán không tồn tại');
    }

    // Chỉ cho phép xóa nếu status là PENDING hoặc FAILED
    if (existing.status !== PaymentStatus.PENDING && existing.status !== PaymentStatus.FAILED) {
      throw new BadRequestException(
        `Không thể xóa thanh toán có trạng thái là ${existing.status}. Chỉ có thể xóa thanh toán PENDING hoặc FAILED`,
      );
    }

    await this.prisma.payment.delete({ where: { id } });

    return { success: true, message: 'Xóa thanh toán thành công' };
  }

  // Lấy payments theo orderId
  async getPaymentsByOrderId(orderId: number) {
    const order = await this.prisma.order.findUnique({
      where: {
        id: orderId,
      },
    });

    if (!order) {
      throw new BadRequestException('Đơn hàng không tồn tại');
    }

    const payments = await this.prisma.payment.findMany({
      where: { orderId },
      include: {
        method: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      success: true,
      message: 'Lấy danh sách thanh toán của đơn hàng thành công',
      data: payments.map((p) => new PaymentResponseDto(p)),
    };
  }

  // Thống kê payments
  async getPaymentStats(startDate?: Date, endDate?: Date) {
    const where: Prisma.PaymentWhereInput = {};
    
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const stats = await this.prisma.payment.groupBy({
      by: ['status'],
      where,
      _count: {
        id: true,
      },
      _sum: {
        amount: true,
      },
    });

    // Thêm tổng kết
    const totalStats = await this.prisma.payment.aggregate({
      where,
      _count: { id: true },
      _sum: { amount: true },
    });

    return {
      success: true,
      message: 'Lấy thống kê thanh toán thành công',
      data: {
        byStatus: stats,
        total: {
          count: totalStats._count.id,
          amount: totalStats._sum.amount,
        }
      },
    };
  }

  async createOrUpdateFromVnpay(result: {
    orderId: string;
    amount: number;
    transactionNo: string;
    bankCode: string;
    payDate: string;
    isValid: boolean;
    responseCode: string;
  }) {
    const orderId = parseInt(result.orderId, 10);

    // ✅ 1. Lấy methodId tương ứng với code "VNPAY"
    const method = await this.prisma.paymentMethod.findFirst({
      where: {
        code: 'VNPAY',
      },
    });

    if (!method) {
      throw new Error('Phương thức thanh toán "VNPAY" chưa được cấu hình trong hệ thống');
    }

    // ✅ 2. Kiểm tra order tồn tại
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new Error(`Order ID ${orderId} không tồn tại`);
    }

    // ✅ 3. Cập nhật trạng thái đơn hàng
    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: 'PAID',
        paymentStatus: 'SUCCESS',
      },
    });

    // ✅ 4. Kiểm tra xem payment đã tồn tại chưa
    const existing = await this.prisma.payment.findFirst({
      where: { transactionId: result.transactionNo },
    });

    const payDate = convertVnpDate(result.payDate);

    if (existing) {
      await this.prisma.payment.update({
        where: { id: existing.id },
        data: {
          amount: result.amount,
          status: 'SUCCESS',
          providerData: {
            transactionNo: result.transactionNo,
            bankCode: result.bankCode,
            payDate: payDate.toISOString(),
          },
        },
      });
    } else {
      await this.prisma.payment.create({
        data: {
          orderId: orderId,
          amount: result.amount,
          status: 'SUCCESS',
          transactionId: result.transactionNo,
          currency: 'VND',
          providerData: {
            bankCode: result.bankCode,
            payDate: payDate.toISOString(),
          },
          methodId: method.id,
        },
      });
    }

    return {
      success: true,
      message: 'Xử lý thanh toán VNPay thành công',
    };
  }

  async getPaymentMethods() {
    const methods = await this.prisma.paymentMethod.findMany({
      orderBy: { id: 'asc' },
    });

    return {
      success: true,
      message: 'Lấy danh sách phương thức thanh toán thành công',
      data: methods,
    };
  }
}