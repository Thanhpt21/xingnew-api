import { Injectable } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CreateAttributeDto } from './dto/create-attribute.dto';
import { UpdateAttributeDto } from './dto/update-attribute.dto';
import { AttributeResponseDto } from './dto/attribute-response.dto';

@Injectable()
export class AttributesService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async create(dto: CreateAttributeDto) {
    // Kiểm tra attribute đã tồn tại (name unique)
    const existing = await this.prisma.attribute.findFirst({
      where: { name: dto.name },
    });
    if (existing) {
      return { 
        success: false, 
        message: 'Attribute đã tồn tại trong hệ thống' 
      };
    }

    const attribute = await this.prisma.attribute.create({
      data: {
        name: dto.name,
        position: dto.position ?? 0,
      },
    });

    return {
      success: true,
      message: 'Tạo attribute thành công',
      data: new AttributeResponseDto(attribute),
    };
  }

  async getAttributes(page = 1, limit = 10, search = '') {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (search) {
      where.name = { 
        contains: search, 
        mode: 'insensitive' 
      };
    }

    const [attributes, total] = await this.prisma.$transaction([
      this.prisma.attribute.findMany({
        where,
        skip,
        take: Number(limit),
        // FIX: Sử dụng array cho orderBy
        orderBy: [
          { position: 'asc' },
          { id: 'asc' }
        ],
        include: {
          _count: {
            select: {
              values: true,
              products: true,
            },
          },
        },
      }),
      this.prisma.attribute.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách attribute thành công',
      data: {
        data: attributes.map((a) => new AttributeResponseDto(a)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getAllAttributes(search = '') {
    const where: any = {};

    if (search) {
      where.name = { 
        contains: search, 
        mode: 'insensitive' 
      };
    }

    const attributes = await this.prisma.attribute.findMany({
      where,
      // FIX: Sử dụng array cho orderBy
      orderBy: [
        { position: 'asc' },
        { id: 'asc' }
      ],
      include: {
        _count: {
          select: {
            values: true,
            products: true,
          },
        },
      },
    });

    return {
      success: true,
      message: 'Lấy tất cả attribute thành công',
      data: attributes.map((a) => new AttributeResponseDto(a)),
    };
  }

  async getAttributeById(id: number) {
    const attribute = await this.prisma.attribute.findUnique({
      where: { id },
      include: {
        values: {
          // FIX: Sử dụng array cho orderBy
          orderBy: [{ id: 'asc' }],
        },
        _count: {
          select: {
            values: true,
            products: true,
          },
        },
      },
    });
    
    if (!attribute) {
      return { 
        success: false, 
        message: 'Attribute không tồn tại' 
      };
    }

    return {
      success: true,
      message: 'Lấy attribute thành công',
      data: new AttributeResponseDto(attribute),
    };
  }

  async updateAttribute(id: number, dto: UpdateAttributeDto) {
    const attribute = await this.prisma.attribute.findUnique({
      where: { id },
    });
    
    if (!attribute) {
      return { 
        success: false, 
        message: 'Attribute không tồn tại' 
      };
    }

    // Kiểm tra name unique nếu có thay đổi
    if (dto.name && dto.name !== attribute.name) {
      const existing = await this.prisma.attribute.findFirst({
        where: { 
          name: dto.name,
          id: { not: id } // Loại trừ chính nó
        },
      });
      if (existing) {
        return { 
          success: false, 
          message: 'Tên attribute đã tồn tại trong hệ thống' 
        };
      }
    }

    const updated = await this.prisma.attribute.update({
      where: { id },
      data: { 
        name: dto.name ?? attribute.name,
        position: dto.position ?? attribute.position,
      },
    });

    return {
      success: true,
      message: 'Cập nhật attribute thành công',
      data: new AttributeResponseDto(updated),
    };
  }

  async deleteAttribute(id: number) {
    const attribute = await this.prisma.attribute.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            values: true,
            products: true,
          },
        },
      },
    });
    
    if (!attribute) {
      return { 
        success: false, 
        message: 'Attribute không tồn tại' 
      };
    }

    // Kiểm tra xem attribute có giá trị nào không
    if (attribute._count.values > 0) {
      return { 
        success: false, 
        message: 'Không thể xóa attribute đang có giá trị' 
      };
    }

    // Kiểm tra xem attribute có được sử dụng trong sản phẩm nào không
    if (attribute._count.products > 0) {
      return { 
        success: false, 
        message: 'Không thể xóa attribute đang được sử dụng trong sản phẩm' 
      };
    }

    await this.prisma.attribute.delete({ where: { id } });

    return {
      success: true,
      message: 'Xóa attribute thành công',
    };
  }

  async getAttributesWithValues() {
    const attributes = await this.prisma.attribute.findMany({
      // FIX: Sử dụng array cho orderBy
      orderBy: [
        { position: 'asc' },
        { id: 'asc' }
      ],
      include: {
        values: {
          // FIX: Sử dụng array cho orderBy
          orderBy: [{ id: 'asc' }],
        },
      },
    });

    return {
      success: true,
      message: 'Lấy danh sách attribute với giá trị thành công',
      data: attributes.map((a) => new AttributeResponseDto(a)),
    };
  }
}