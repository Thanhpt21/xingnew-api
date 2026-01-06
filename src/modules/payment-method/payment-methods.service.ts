import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CreatePaymentMethodDto } from './dto/create-payment-method.dto';
import { UpdatePaymentMethodDto } from './dto/update-payment-method.dto';
import { PaymentMethodResponseDto } from './dto/payment-method-response.dto';

@Injectable()
export class PaymentMethodsService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async create(dto: CreatePaymentMethodDto) {
    // Kiểm tra code đã tồn tại chưa (phải là unique toàn hệ thống)
    const existing = await this.prisma.paymentMethod.findUnique({
      where: { 
        code: dto.code,
      },
    });

    if (existing) {
      throw new BadRequestException(`Phương thức thanh toán với code "${dto.code}" đã tồn tại`);
    }

    const paymentMethod = await this.prisma.paymentMethod.create({
      data: {
        code: dto.code,
        name: dto.name,
      },
    });

    return {
      success: true,
      message: 'Tạo phương thức thanh toán thành công',
      data: new PaymentMethodResponseDto(paymentMethod),
    };
  }

  async getPaymentMethods(page = 1, limit = 10, search = '', isActive?: boolean) {
    const skip = (page - 1) * limit;

    const where: any = {};
    
    if (search) {
      where.OR = [
        { code: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (isActive !== undefined) {
      // Nếu bạn có trường isActive trong model
      // where.isActive = isActive;
      // Nếu không, bạn có thể dựa vào số lượng payment sử dụng
    }

    const [paymentMethods, total] = await this.prisma.$transaction([
      this.prisma.paymentMethod.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: 'asc' }, // Sắp xếp theo ID để ổn định
      }),
      this.prisma.paymentMethod.count({ where }),
    ]);

    // Thêm thông tin số lượng payment sử dụng mỗi method
    const paymentMethodsWithStats = await Promise.all(
      paymentMethods.map(async (method) => {
        const paymentCount = await this.prisma.payment.count({
          where: { methodId: method.id },
        });
        return {
          ...method,
          paymentCount,
        };
      })
    );

    return {
      success: true,
      message: 'Lấy danh sách phương thức thanh toán thành công',
      data: {
        data: paymentMethodsWithStats.map((pm) => new PaymentMethodResponseDto(pm)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getPaymentMethodById(id: number) {
    const paymentMethod = await this.prisma.paymentMethod.findUnique({
      where: { 
        id,
      },
    });

    if (!paymentMethod) {
      throw new BadRequestException('Phương thức thanh toán không tồn tại');
    }

    // Thêm thông tin số lượng payment sử dụng
    const paymentCount = await this.prisma.payment.count({
      where: { methodId: id },
    });

    const methodWithStats = {
      ...paymentMethod,
      paymentCount,
    };

    return {
      success: true,
      message: 'Lấy phương thức thanh toán thành công',
      data: new PaymentMethodResponseDto(methodWithStats),
    };
  }

  async updatePaymentMethod(id: number, dto: UpdatePaymentMethodDto) {
    const existing = await this.prisma.paymentMethod.findUnique({ 
      where: { 
        id,
      },
    });
    
    if (!existing) {
      throw new BadRequestException('Phương thức thanh toán không tồn tại');
    }

    // Nếu update code, kiểm tra code mới có trùng không
    if (dto.code && dto.code !== existing.code) {
      const duplicateCode = await this.prisma.paymentMethod.findFirst({
        where: { 
          code: dto.code,
          id: { not: id },
        },
      });

      if (duplicateCode) {
        throw new BadRequestException(`Phương thức thanh toán với code "${dto.code}" đã tồn tại`);
      }
    }

    const updated = await this.prisma.paymentMethod.update({
      where: { id },
      data: dto,
    });

    return {
      success: true,
      message: 'Cập nhật phương thức thanh toán thành công',
      data: new PaymentMethodResponseDto(updated),
    };
  }

  async deletePaymentMethod(id: number) {
    const existing = await this.prisma.paymentMethod.findUnique({ 
      where: { 
        id,
      },
    });
    
    if (!existing) {
      throw new BadRequestException('Phương thức thanh toán không tồn tại');
    }

    // Kiểm tra xem có payment nào đang sử dụng payment method này không
    const paymentsUsingMethod = await this.prisma.payment.count({
      where: { 
        methodId: id,
      },
    });

    if (paymentsUsingMethod > 0) {
      throw new BadRequestException(
        `Không thể xóa phương thức thanh toán này vì đang có ${paymentsUsingMethod} thanh toán đang sử dụng`,
      );
    }

    await this.prisma.paymentMethod.delete({ where: { id } });

    return { 
      success: true, 
      message: 'Xóa phương thức thanh toán thành công' 
    };
  }

  // Lấy tất cả payment methods (không phân trang) - dùng cho dropdown
  async getAllPaymentMethods() {
    const paymentMethods = await this.prisma.paymentMethod.findMany({
      orderBy: { name: 'asc' },
    });

    // Thêm thông tin số lượng payment sử dụng
    const paymentMethodsWithStats = await Promise.all(
      paymentMethods.map(async (method) => {
        const paymentCount = await this.prisma.payment.count({
          where: { methodId: method.id },
        });
        return {
          ...method,
          paymentCount,
        };
      })
    );

    return {
      success: true,
      message: 'Lấy tất cả phương thức thanh toán thành công',
      data: paymentMethodsWithStats.map((pm) => new PaymentMethodResponseDto(pm)),
    };
  }

  // Lấy payment method theo code
  async getPaymentMethodByCode(code: string) {
    const paymentMethod = await this.prisma.paymentMethod.findUnique({
      where: { 
        code,
      },
    });

    if (!paymentMethod) {
      return { 
        success: false, 
        message: 'Phương thức thanh toán không tồn tại' 
      };
    }

    // Thêm thông tin số lượng payment sử dụng
    const paymentCount = await this.prisma.payment.count({
      where: { methodId: paymentMethod.id },
    });

    const methodWithStats = {
      ...paymentMethod,
      paymentCount,
    };

    return {
      success: true,
      message: 'Lấy phương thức thanh toán thành công',
      data: new PaymentMethodResponseDto(methodWithStats),
    };
  }

}