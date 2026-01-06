import { Injectable } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { ProductAttributeResponseDto } from './dto/product-attribute-response.dto';

@Injectable()
export class ProductAttributesService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async assign(productId: number, attributeId: number) {
    // Kiểm tra sản phẩm tồn tại
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      return { success: false, message: 'Sản phẩm không tồn tại' };
    }

    // Kiểm tra attribute tồn tại
    const attribute = await this.prisma.attribute.findUnique({
      where: { id: attributeId },
    });
    if (!attribute) {
      return { success: false, message: 'Thuộc tính không tồn tại' };
    }

    // Kiểm tra attribute đã được gán chưa
    const existing = await this.prisma.productAttribute.findUnique({
      where: { productId_attributeId: { productId, attributeId } },
    });
    if (existing) {
      return { success: false, message: 'Thuộc tính đã được gán cho sản phẩm này' };
    }

    // Gán attribute cho sản phẩm
    const pa = await this.prisma.productAttribute.create({
      data: { productId, attributeId },
      include: {
        attribute: true,
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
          }
        }
      }
    });

    return {
      success: true,
      message: 'Gán thuộc tính cho sản phẩm thành công',
      data: new ProductAttributeResponseDto(pa),
    };
  }

  async getByProduct(productId: number) {
    // Kiểm tra sản phẩm tồn tại
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      return { success: false, message: 'Sản phẩm không tồn tại' };
    }

    // Lấy danh sách attributes của sản phẩm
    const list = await this.prisma.productAttribute.findMany({
      where: { productId },
      include: {
        attribute: {
          include: {
            values: true
          }
        },
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
          }
        }
      },
      orderBy: {
        attribute: {
          position: 'asc'
        }
      }
    });

    return {
      success: true,
      message: 'Lấy danh sách thuộc tính của sản phẩm thành công',
      data: list.map((pa) => new ProductAttributeResponseDto(pa)),
    };
  }

  async remove(productId: number, attributeId: number) {
    // Kiểm tra sản phẩm tồn tại
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });
    if (!product) {
      return { success: false, message: 'Sản phẩm không tồn tại' };
    }

    // Kiểm tra attribute tồn tại
    const attribute = await this.prisma.attribute.findUnique({
      where: { id: attributeId },
    });
    if (!attribute) {
      return { success: false, message: 'Thuộc tính không tồn tại' };
    }

    // Kiểm tra attribute có được gán cho sản phẩm không
    const existing = await this.prisma.productAttribute.findUnique({
      where: { productId_attributeId: { productId, attributeId } },
    });
    if (!existing) {
      return { success: false, message: 'Thuộc tính không tồn tại trên sản phẩm này' };
    }

    // Xóa attribute khỏi sản phẩm
    await this.prisma.productAttribute.delete({
      where: { productId_attributeId: { productId, attributeId } },
    });

    return { 
      success: true, 
      message: 'Xóa thuộc tính khỏi sản phẩm thành công' 
    };
  }

  async getProductsByAttribute(attributeId: number, page = 1, limit = 10) {
    const skip = (page - 1) * limit;

    // Kiểm tra attribute tồn tại
    const attribute = await this.prisma.attribute.findUnique({
      where: { id: attributeId },
    });
    if (!attribute) {
      return { success: false, message: 'Thuộc tính không tồn tại' };
    }

    // Lấy danh sách sản phẩm có attribute này
    const [productAttributes, total] = await this.prisma.$transaction([
      this.prisma.productAttribute.findMany({
        where: { attributeId },
        skip,
        take: limit,
        include: {
          product: {
            include: {
              brand: true,
              category: true,
            }
          },
          attribute: true,
        },
        orderBy: {
          product: {
            createdAt: 'desc'
          }
        }
      }),
      this.prisma.productAttribute.count({ where: { attributeId } }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách sản phẩm theo thuộc tính thành công',
      data: {
        data: productAttributes.map((pa) => new ProductAttributeResponseDto(pa)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Tìm sản phẩm có thuộc tính và cùng categoryId
   */
  async findProductsWithSameAttributes(
    attributeId: number,
    valueId: number,
    categoryId: number,
    excludeProductId?: number
  ) {
    try {
      // Kiểm tra attribute có tồn tại không
      const attribute = await this.prisma.attribute.findUnique({
        where: { id: attributeId },
      });
      if (!attribute) {
        return {
          success: false,
          message: 'Thuộc tính không tồn tại'
        };
      }

      // Kiểm tra value có tồn tại và thuộc attribute không
      const value = await this.prisma.attributeValue.findUnique({
        where: { id: valueId },
      });
      if (!value) {
        return {
          success: false,
          message: 'Giá trị thuộc tính không tồn tại'
        };
      }
      if (value.attributeId !== attributeId) {
        return {
          success: false,
          message: 'Giá trị không thuộc thuộc tính này'
        };
      }

      // Kiểm tra category có tồn tại không
      const category = await this.prisma.category.findUnique({
        where: { id: categoryId },
      });
      if (!category) {
        return {
          success: false,
          message: 'Danh mục không tồn tại'
        };
      }

      // Điều kiện lọc: sản phẩm có categoryId và có gán attributeId
      const whereCondition: any = {
        categoryId: categoryId,
        productAttributes: {  // Sửa từ 'attributes' thành 'productAttributes'
          some: {
            attributeId: attributeId
          }
        }
      };

      // Loại trừ sản phẩm hiện tại nếu có
      if (excludeProductId) {
        whereCondition.id = {
          not: excludeProductId
        };
      }

      // Đếm số sản phẩm
      const count = await this.prisma.product.count({
        where: whereCondition
      });

      // Lấy danh sách sản phẩm (giới hạn 10 sản phẩm)
      const products = await this.prisma.product.findMany({
        where: whereCondition,
        take: 10,
        include: {
          category: {
            select: {
              id: true,
              name: true
            }
          },
          brand: {
            select: {
              id: true,
              name: true
            }
          },
          // Lấy thông tin attribute của sản phẩm
          attributes: {  // Sửa từ 'attributes' thành 'productAttributes'
            where: {
              attributeId: attributeId
            },
            include: {
              attribute: true
            }
          }
        },
        orderBy: {
          createdAt: 'desc'
        }
      });

      return {
        success: true,
        message: `Tìm thấy ${count} sản phẩm có thuộc tính "${attribute.name}" và cùng danh mục`,
        data: {
          count: count,
          products: products,
          attribute: {
            id: attribute.id,
            name: attribute.name
          },
          value: {
            id: value.id,
            value: value.value
          },
          category: {
            id: category.id,
            name: category.name
          }
        }
      };

    } catch (error) {
      return {
        success: false,
        message: 'Lỗi khi tìm sản phẩm',
        error: error.message
      };
    }
  }

  /**
   * Tìm sản phẩm với nhiều thuộc tính
   * Chỉ cần sản phẩm có gán TẤT CẢ các thuộc tính được chọn
   */
  async findProductsWithMultipleAttributes(
    filters: Array<{attributeId: number, valueId: number}>,
    categoryId: number,
    excludeProductId?: number
  ) {
    try {
      // Kiểm tra category
      const category = await this.prisma.category.findUnique({
        where: { id: categoryId },
      });
      if (!category) {
        return {
          success: false,
          message: 'Danh mục không tồn tại'
        };
      }

      // Kiểm tra từng filter và lưu thông tin
      const attributeDetails: Array<{
        attributeId: number;
        valueId: number;
        attributeName: string;
        valueName: string;
      }> = [];
      
      for (const filter of filters) {
        const attribute = await this.prisma.attribute.findUnique({
          where: { id: filter.attributeId },
        });
        if (!attribute) {
          return {
            success: false,
            message: `Thuộc tính ID ${filter.attributeId} không tồn tại`
          };
        }

        const value = await this.prisma.attributeValue.findUnique({
          where: { id: filter.valueId },
        });
        if (!value) {
          return {
            success: false,
            message: `Giá trị ID ${filter.valueId} không tồn tại`
          };
        }
        if (value.attributeId !== filter.attributeId) {
          return {
            success: false,
            message: `Giá trị không thuộc thuộc tính`
          };
        }

        attributeDetails.push({
          attributeId: filter.attributeId,
          valueId: filter.valueId,
          attributeName: attribute.name,
          valueName: value.value
        });
      }

      // Tạo điều kiện AND cho từng attribute
      const andConditions: any[] = [];
      
      filters.forEach(filter => {
        andConditions.push({
          productAttributes: {  // Sửa từ 'attributes' thành 'productAttributes'
            some: {
              attributeId: filter.attributeId
            }
          }
        });
      });

      const whereCondition: any = {
        categoryId: categoryId,
        AND: andConditions
      };

      // Loại trừ sản phẩm hiện tại
      if (excludeProductId) {
        whereCondition.id = {
          not: excludeProductId
        };
      }

      // Đếm số sản phẩm
      const count = await this.prisma.product.count({
        where: whereCondition
      });

      // Lấy danh sách sản phẩm
      const products = await this.prisma.product.findMany({
        where: whereCondition,
        take: 10,
        include: {
          category: true,
          brand: true,
          // Lấy tất cả attributes của sản phẩm
          attributes: {  
            include: {
              attribute: {
                include: {
                  values: true
                }
              }
            }
          }
        },
        orderBy: {
          createdAt: 'desc'
        }
      });

      return {
        success: true,
        message: `Tìm thấy ${count} sản phẩm có ${filters.length} thuộc tính và cùng danh mục`,
        data: {
          count: count,
          products: products,
          attributes: attributeDetails,
          category: {
            id: category.id,
            name: category.name
          }
        }
      };

    } catch (error) {
      return {
        success: false,
        message: 'Lỗi khi tìm sản phẩm',
        error: error.message
      };
    }
  }

  /**
   * Hàm chính - có thể xử lý 1 hoặc nhiều thuộc tính
   * Chỉ trả về số lượng, không lấy danh sách sản phẩm
   */
async findSimilarProducts(
  filters: Array<{attributeId: number, valueId: number}>,
  categoryId: number,
  excludeProductId?: number
) {
  // Nếu không có filters
  if (!filters || filters.length === 0) {
    return {
      success: false,
      message: 'Vui lòng chọn ít nhất một thuộc tính'
    };
  }

  try {
    // Kiểm tra category
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      return {
        success: false,
        message: 'Danh mục không tồn tại'
      };
    }

    // Tạo điều kiện AND cho từng attribute
    const andConditions: any[] = [];
    const attributeDetails: Array<{
      attributeId: number;
      valueId: number;
      attributeName: string;
      valueName: string;
    }> = [];
    
    for (const filter of filters) {
      const attribute = await this.prisma.attribute.findUnique({
        where: { id: filter.attributeId },
      });
      if (!attribute) {
        return {
          success: false,
          message: `Thuộc tính ID ${filter.attributeId} không tồn tại`
        };
      }

      const value = await this.prisma.attributeValue.findUnique({
        where: { id: filter.valueId },
      });
      if (!value) {
        return {
          success: false,
          message: `Giá trị ID ${filter.valueId} không tồn tại`
        };
      }
      if (value.attributeId !== filter.attributeId) {
        return {
          success: false,
          message: `Giá trị không thuộc thuộc tính`
        };
      }

      attributeDetails.push({
        attributeId: filter.attributeId,
        valueId: filter.valueId,
        attributeName: attribute.name,
        valueName: value.value
      });

      // SỬA: 'productAttributes' → 'attributes'
      andConditions.push({
        attributes: {  // <-- SỬA Ở ĐÂY
          some: {
            attributeId: filter.attributeId
          }
        }
      });
    }

    const whereCondition: any = {
      categoryId: categoryId,
      AND: andConditions
    };

    // Loại trừ sản phẩm hiện tại
    if (excludeProductId) {
      whereCondition.id = {
        not: excludeProductId
      };
    }

    // Chỉ đếm số lượng (không lấy danh sách sản phẩm)
    const count = await this.prisma.product.count({
      where: whereCondition
    });

    return {
      success: true,
      message: `Tìm thấy ${count} sản phẩm có ${filters.length} thuộc tính và cùng danh mục`,
      data: {
        count: count,
        attributes: attributeDetails,
        category: {
          id: category.id,
          name: category.name
        }
      }
    };

  } catch (error) {
    return {
      success: false,
      message: 'Lỗi khi tìm sản phẩm tương tự',
      error: error.message
    };
  }
}
}