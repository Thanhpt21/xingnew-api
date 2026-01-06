import { Injectable } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CreateShippingAddressDto } from './dto/create-shipping-address.dto';
import { UpdateShippingAddressDto } from './dto/update-shipping-address.dto';
import { ShippingAddressResponseDto } from './dto/shipping-address-response.dto';

@Injectable()
export class ShippingAddressService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async create(dto: CreateShippingAddressDto, userId: number) {
    // Kiểm tra user tồn tại
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      return { 
        success: false, 
        message: 'User không tồn tại' 
      };
    }

    // Kiểm tra địa chỉ đã tồn tại (cùng phone và userId)
    const existing = await this.prisma.shippingAddress.findFirst({
      where: { 
        phone: dto.phone, 
        userId: userId,
      },
    });
    if (existing) {
      return { 
        success: false, 
        message: 'Địa chỉ đã tồn tại cho user này' 
      };
    }

    const address = await this.prisma.shippingAddress.create({
      data: {
        name: dto.name,
        phone: dto.phone,
        address: dto.address,
        note: dto.note ?? null,
        province_id: dto.province_id,
        province: dto.province,
        district_id: dto.district_id,
        district: dto.district,
        ward_id: dto.ward_id,
        ward: dto.ward,
        is_default: dto.is_default ?? false,
        userId: userId,
      },
    });

    return { 
      success: true, 
      message: 'Tạo địa chỉ giao hàng thành công', 
      data: new ShippingAddressResponseDto(address) 
    };
  }

  async getShippingAddresses(page = 1, limit = 10, search = '') {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [addresses, total] = await this.prisma.$transaction([
      this.prisma.shippingAddress.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            }
          }
        },
      }),
      this.prisma.shippingAddress.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách địa chỉ giao hàng thành công',
      data: {
        data: addresses.map((a) => new ShippingAddressResponseDto(a)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getAllShippingAddresses(search?: string) {
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
      ];
    }

    const addresses = await this.prisma.shippingAddress.findMany({
      where,
      orderBy: { name: 'asc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          }
        }
      },
    });

    return {
      success: true,
      message: 'Lấy tất cả địa chỉ giao hàng thành công',
      data: addresses.map((a) => new ShippingAddressResponseDto(a)),
    };
  }

  async getShippingAddressById(id: number) {
    const address = await this.prisma.shippingAddress.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          }
        }
      },
    });

    if (!address) {
      return { 
        success: false, 
        message: 'Địa chỉ không tồn tại' 
      };
    }

    return { 
      success: true, 
      message: 'Lấy địa chỉ giao hàng thành công', 
      data: new ShippingAddressResponseDto(address) 
    };
  }

  async updateShippingAddress(id: number, dto: UpdateShippingAddressDto) {
    const address = await this.prisma.shippingAddress.findUnique({
      where: { id },
    });

    if (!address) {
      return { 
        success: false, 
        message: 'Địa chỉ không tồn tại' 
      };
    }

    const updated = await this.prisma.shippingAddress.update({
      where: { id },
      data: { ...dto },
    });

    return { 
      success: true, 
      message: 'Cập nhật địa chỉ giao hàng thành công', 
      data: new ShippingAddressResponseDto(updated) 
    };
  }

  async deleteShippingAddress(id: number) {
    const address = await this.prisma.shippingAddress.findUnique({
      where: { id },
    });

    if (!address) {
      return { 
        success: false, 
        message: 'Địa chỉ không tồn tại' 
      };
    }

    await this.prisma.shippingAddress.delete({ where: { id } });

    return { 
      success: true, 
      message: 'Xóa địa chỉ giao hàng thành công' 
    };
  }

  async getShippingAddressesByUserId(userId: number) {
    // Kiểm tra user tồn tại
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      return { 
        success: false, 
        message: 'User không tồn tại' 
      };
    }

    const addresses = await this.prisma.shippingAddress.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return {
      success: true,
      message: 'Lấy tất cả địa chỉ giao hàng theo userId thành công',
      data: addresses.map((a) => new ShippingAddressResponseDto(a)),
    };
  }

  async setDefaultShippingAddress(userId: number, addressId: number) {
    // Kiểm tra user tồn tại
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      return { 
        success: false, 
        message: 'User không tồn tại' 
      };
    }

    // Kiểm tra địa chỉ tồn tại và thuộc về user
    const address = await this.prisma.shippingAddress.findFirst({
      where: { 
        id: addressId,
        userId: userId,
      },
    });
    if (!address) {
      return { 
        success: false, 
        message: 'Địa chỉ không tồn tại hoặc không thuộc về user này' 
      };
    }

    const result = await this.prisma.$transaction(async (prisma) => {
      // Reset tất cả địa chỉ mặc định của user
      await prisma.shippingAddress.updateMany({
        where: {
          userId,
          is_default: true,
        },
        data: {
          is_default: false,
        },
      });

      // Set địa chỉ mới làm mặc định
      const updatedAddress = await prisma.shippingAddress.update({
        where: { id: addressId },
        data: { is_default: true },
      });

      return updatedAddress;
    });

    return {
      success: true,
      message: 'Địa chỉ mặc định đã được cập nhật thành công',
      data: new ShippingAddressResponseDto(result),
    };
  }
}