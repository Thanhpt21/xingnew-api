import { Injectable } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CreateAttributeValueDto } from './dto/create-attribute-value.dto';
import { UpdateAttributeValueDto } from './dto/update-attribute-value.dto';
import { AttributeValueResponseDto } from './dto/attribute-value-response.dto';

@Injectable()
export class AttributeValuesService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async create(dto: CreateAttributeValueDto) {
    // Kiểm tra attribute tồn tại
    const attribute = await this.prisma.attribute.findUnique({
      where: { id: dto.attributeId },
    });
    if (!attribute) {
      return { 
        success: false, 
        message: 'Attribute không tồn tại' 
      };
    }

    // Kiểm tra value đã tồn tại cho attribute này
    const existing = await this.prisma.attributeValue.findFirst({
      where: { 
        attributeId: dto.attributeId, 
        value: dto.value 
      },
    });
    if (existing) {
      return { 
        success: false, 
        message: 'Value này đã tồn tại cho attribute này' 
      };
    }

    const attributeValue = await this.prisma.attributeValue.create({
      data: {
        attributeId: dto.attributeId,
        value: dto.value,
      },
    });

    return {
      success: true,
      message: 'Tạo AttributeValue thành công',
      data: new AttributeValueResponseDto(attributeValue),
    };
  }

  async getAll(attributeId?: number, search?: string) {
    const where: any = {};
    
    if (attributeId) {
      where.attributeId = attributeId;
    }

    if (search) {
      where.value = { 
        contains: search, 
        mode: 'insensitive' 
      };
    }

    const values = await this.prisma.attributeValue.findMany({ 
      where,
      orderBy: { id: 'asc' },
      include: {
        attribute: {
          select: {
            id: true,
            name: true,
          }
        }
      }
    });

    return {
      success: true,
      message: 'Lấy danh sách AttributeValue thành công',
      data: values.map((v) => new AttributeValueResponseDto(v)),
    };
  }

  async getById(id: number) {
    const value = await this.prisma.attributeValue.findUnique({ 
      where: { id },
      include: {
        attribute: {
          select: {
            id: true,
            name: true,
          }
        },
        variants: {
          select: {
            variant: {
              select: {
                id: true,
                product: {
                  select: {
                    id: true,
                    name: true,
                  }
                }
              }
            }
          }
        }
      }
    });
    
    if (!value) {
      return { 
        success: false, 
        message: 'AttributeValue không tồn tại' 
      };
    }

    return {
      success: true,
      message: 'Lấy AttributeValue thành công',
      data: new AttributeValueResponseDto(value),
    };
  }

  async update(id: number, dto: UpdateAttributeValueDto) {
    const value = await this.prisma.attributeValue.findUnique({ 
      where: { id } 
    });
    
    if (!value) {
      return { 
        success: false, 
        message: 'AttributeValue không tồn tại' 
      };
    }

    // Nếu có thay đổi value, kiểm tra value mới đã tồn tại cho attribute này chưa
    if (dto.value && dto.value !== value.value) {
      const existing = await this.prisma.attributeValue.findFirst({
        where: { 
          attributeId: value.attributeId, 
          value: dto.value 
        },
      });
      if (existing) {
        return { 
          success: false, 
          message: 'Value này đã tồn tại cho attribute này' 
        };
      }
    }

    const updated = await this.prisma.attributeValue.update({
      where: { id },
      data: dto,
    });

    return {
      success: true,
      message: 'Cập nhật AttributeValue thành công',
      data: new AttributeValueResponseDto(updated),
    };
  }

  async delete(id: number) {
    const value = await this.prisma.attributeValue.findUnique({ 
      where: { id } 
    });
    
    if (!value) {
      return { 
        success: false, 
        message: 'AttributeValue không tồn tại' 
      };
    }

    // Kiểm tra xem attribute value có đang được sử dụng trong variants không
    const variantCount = await this.prisma.variantAttributeValue.count({
      where: { attributeValueId: id },
    });

    if (variantCount > 0) {
      return { 
        success: false, 
        message: 'Không thể xóa AttributeValue đang được sử dụng trong product variants' 
      };
    }

    await this.prisma.attributeValue.delete({ where: { id } });

    return { 
      success: true, 
      message: 'Xóa AttributeValue thành công' 
    };
  }

  async getValuesByAttributeId(attributeId: number) {
    // Kiểm tra attribute tồn tại
    const attribute = await this.prisma.attribute.findUnique({
      where: { id: attributeId },
    });
    if (!attribute) {
      return { 
        success: false, 
        message: 'Attribute không tồn tại' 
      };
    }

    const values = await this.prisma.attributeValue.findMany({
      where: { attributeId },
      orderBy: { id: 'asc' },
    });

    return {
      success: true,
      message: 'Lấy danh sách giá trị attribute thành công',
      data: values.map((v) => new AttributeValueResponseDto(v)),
    };
  }
}