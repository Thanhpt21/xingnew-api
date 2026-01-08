import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductResponseDto } from './dto/product-response.dto';
import { Prisma } from '@prisma/client';
import { UploadService } from '../upload/upload.service';
import { ValidationHelper } from 'src/core/helpers/validation.helper';
import * as XLSX from 'xlsx';

@Injectable()
export class ProductService {
  constructor(
    protected prisma: PrismaService,
    private readonly uploadService: UploadService,
  ) {}

  async create(dto: CreateProductDto, userId: number, thumb?: Express.Multer.File, images?: Express.Multer.File[]) {
    // Kiểm tra trùng tên hoặc slug
    const existing = await this.prisma.product.findFirst({
      where: { 
        OR: [{ name: dto.name }, { slug: dto.slug }]
      },
    });
    
    if (existing) {
      return { 
        success: false, 
        message: `${existing.name === dto.name ? 'Tên' : 'Slug'} sản phẩm đã tồn tại` 
      };
    }

    // Upload images
    let thumbUrl: string | null = null;
    let imagesUrls: string[] = [];

    try {
      if (thumb) {
        thumbUrl = await this.uploadService.uploadLocalImage(thumb);
      }
      if (images?.length) {
        imagesUrls = await Promise.all(
          images.map(file => this.uploadService.uploadLocalImage(file))
        );
      }
    } catch (error) {
      return { 
        success: false, 
        message: 'Upload hình ảnh thất bại',
        error: error.message 
      };
    }

    // Create product
    const product = await this.prisma.product.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        description: dto.description || null,
        basePrice: ValidationHelper.parseNumber(dto.basePrice) ?? 0,
        thumb: thumbUrl,
        images: imagesUrls.length ? imagesUrls : Prisma.JsonNull,
        status: dto.status || 'ACTIVE',
        isPublished: ValidationHelper.parseBoolean(dto.isPublished), 
        isFeatured: ValidationHelper.parseBoolean(dto.isFeatured),   
        categoryId: ValidationHelper.parseInt(dto.categoryId),
        brandId: ValidationHelper.parseInt(dto.brandId),
        seoTitle: dto.seoTitle || null,
        seoDescription: dto.seoDescription || null,
        seoKeywords: dto.seoKeywords || null,
        weight: ValidationHelper.parseNumber(dto.weight),
        length: ValidationHelper.parseNumber(dto.length),
        width: ValidationHelper.parseNumber(dto.width),
        height: ValidationHelper.parseNumber(dto.height),
        stock: ValidationHelper.parseInt(dto.stock) ?? 0,
        createdById: userId,
      },
    });

    return {
      success: true,
      message: 'Tạo sản phẩm thành công',
      data: new ProductResponseDto(product),
    };
  }

  async getProductBySlug(slug: string) {
    const now = new Date();

    const product = await this.prisma.product.findFirst({
      where: {
        slug,
      },
      include: {
        attributes: {
          include: { attribute: true },
        },
        promotionProducts: {
          include: {
            promotion: true,
            giftProduct: true,
          },
        },
        category: true,
        brand: true,
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          }
        }
      },
    });

    if (!product) {
      return { success: false, message: 'Sản phẩm không tồn tại' };
    }

    // Lọc promotion hợp lệ: chỉ ACTIVE và trong khoảng thời gian
    const validPromotions = product.promotionProducts.filter((pp) => {
      const promo = pp.promotion;
      return (
        promo.status === 'ACTIVE' &&
        promo.startTime <= now &&
        promo.endTime >= now
      );
    });

    return {
      success: true,
      message: 'Lấy sản phẩm và khuyến mãi thành công',
      data: {
        ...new ProductResponseDto(product),
        promotionProducts: validPromotions,
      },
    };
  }

  async getAllProductsWithSearch(search: string = '') {
    try {
      const where: any = {};

      // Tìm kiếm sản phẩm theo tên hoặc slug
      if (search) {
        where.OR = [
          { name: { contains: search, mode: 'insensitive' } },
          { slug: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ];
      }

      // Lấy tất cả sản phẩm
      const products = await this.prisma.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: { 
          attributes: { include: { attribute: true } },
          category: true,
          brand: true,
        },
      });

      return {
        success: true,
        message: 'Lấy danh sách sản phẩm thành công',
        data: products.map((p) => new ProductResponseDto(p)),
      };
    } catch (error) {
      return { 
        success: false, 
        message: 'Lỗi khi truy vấn dữ liệu', 
        error: error.message 
      };
    }
  }

  async getPromotedProductsWithSearch(
    page = 1,
    limit = 10,
    search = '',
    brandId?: number,
    categoryId?: number,
    sortBy = 'createdAt_desc'
  ) {
    const skip = (page - 1) * limit;

    // Điều kiện lọc cơ bản: sản phẩm có khuyến mãi
    const where: Prisma.ProductWhereInput = {
      promotionProducts: {
        some: {
          promotion: {
            status: { in: ['ACTIVE', 'SCHEDULED'] },
            startTime: { lte: new Date() },
            endTime: { gte: new Date() },
          },
        },
      },
    };

    // Điều kiện tìm kiếm
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Lọc theo brandId
    if (brandId) {
      where.brandId = brandId;
    }

    // Lọc theo categoryId
    if (categoryId) {
      where.categoryId = categoryId;
    }

    // Xử lý sắp xếp
    let orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: 'desc' };
    switch (sortBy) {
      case 'price_asc':
        orderBy = { basePrice: 'asc' };
        break;
      case 'price_desc':
        orderBy = { basePrice: 'desc' };
        break;
      case 'createdAt_asc':
        orderBy = { createdAt: 'asc' };
        break;
      default:
        orderBy = { createdAt: 'desc' };
        break;
    }

    // Truy vấn sản phẩm và đếm tổng
    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          promotionProducts: {
            where: {
              promotion: {
                status: 'ACTIVE',
                startTime: { lte: new Date() },
                endTime: { gte: new Date() },
              },
            },
            include: {
              promotion: {
                select: {
                  id: true,
                  name: true,
                  isFlashSale: true
                },
              },
            },
          },
          attributes: { include: { attribute: true } },
          category: true,
          brand: true,
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách sản phẩm có khuyến mãi thành công',
      data: {
        data: products.map((p) => new ProductResponseDto(p)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getNonPromotedProductsWithSearch(
    page = 1,
    limit = 10,
    search = '',
    brandId?: number,
    categoryId?: number,
    sortBy = 'createdAt_desc'
  ) {
    const skip = (page - 1) * limit;

    // Điều kiện lọc: sản phẩm không có khuyến mãi
    const where: Prisma.ProductWhereInput = {
      promotionProducts: {
        none: {},
      },
    };

    // Điều kiện tìm kiếm
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Lọc theo brandId
    if (brandId) {
      where.brandId = brandId;
    }

    // Lọc theo categoryId
    if (categoryId) {
      where.categoryId = categoryId;
    }

    // Xử lý sắp xếp
    let orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: 'desc' };
    switch (sortBy) {
      case 'price_asc':
        orderBy = { basePrice: 'asc' };
        break;
      case 'price_desc':
        orderBy = { basePrice: 'desc' };
        break;
      case 'createdAt_asc':
        orderBy = { createdAt: 'asc' };
        break;
      default:
        orderBy = { createdAt: 'desc' };
        break;
    }

    // Truy vấn
    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: { 
          attributes: { include: { attribute: true } },
          category: true,
          brand: true,
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách sản phẩm không có khuyến mãi thành công',
      data: {
        data: products.map((p) => new ProductResponseDto(p)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

async getProducts(
  page = 1,
  limit = 10,
  search = '',
  brandId?: number,
  categoryId?: number,
  sortBy = 'createdAt_desc',
  isFeatured?: boolean,
  hasPromotion?: boolean,
  queryParams?: Record<string, any> // Thêm queryParams để xử lý attr_*
) {
  const skip = (page - 1) * limit;

  const where: Prisma.ProductWhereInput = {};

  // Tìm kiếm
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { slug: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ];
  }

  // Lọc theo brandId
  if (brandId) {
    where.brandId = brandId;
  }

  // Lọc theo categoryId
  if (categoryId) {
    where.categoryId = categoryId;
  }

  // Lọc theo featured
  if (isFeatured === true) {
    where.isFeatured = true;
  }

  // Lọc theo khuyến mãi
  if (hasPromotion === true) {
    where.promotionProducts = {
      some: {
        promotion: {
          status: { in: ['ACTIVE', 'SCHEDULED'] },
          startTime: { lte: new Date() },
          endTime: { gte: new Date() },
        },
      },
    };
  }

  // Xử lý attribute filters từ query params (attr_1, attr_2, ...)
  if (queryParams) {
    const attributeConditions: Prisma.ProductWhereInput[] = [];
    
    // Tìm tất cả các key bắt đầu bằng "attr_"
    for (const [key, value] of Object.entries(queryParams)) {
      if (key.startsWith('attr_')) {
        const attributeId = parseInt(key.replace('attr_', ''));
        
        if (!isNaN(attributeId)) {
          const valueIds = Array.isArray(value) 
            ? value.map(v => parseInt(v.toString()))
            : [parseInt(value.toString())];
          
          // Lọc ra các valueId hợp lệ
          const validValueIds = valueIds.filter(id => !isNaN(id));
          
          if (validValueIds.length > 0) {
            // Tạo điều kiện cho attribute này
            attributeConditions.push({
              attributes: {
                some: {
                  attributeId: attributeId,
                  attribute: {
                    values: {
                      some: {
                        id: {
                          in: validValueIds
                        }
                      }
                    }
                  }
                }
              }
            });
          }
        }
      }
    }
    
    // Thêm tất cả attribute conditions vào where với AND
    if (attributeConditions.length > 0) {
      // Chuyển đổi where.AND thành array nếu chưa phải
      const existingAndConditions: Prisma.ProductWhereInput[] = 
        Array.isArray(where.AND) 
          ? where.AND 
          : where.AND 
            ? [where.AND] 
            : [];
      
      where.AND = [...existingAndConditions, ...attributeConditions];
    }
  }

  // Xử lý sắp xếp
  let orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: 'desc' };
  switch (sortBy) {
    case 'price_asc':
      orderBy = { basePrice: 'asc' };
      break;
    case 'price_desc':
      orderBy = { basePrice: 'desc' };
      break;
    case 'createdAt_asc':
      orderBy = { createdAt: 'asc' };
      break;
    default:
      orderBy = { createdAt: 'desc' };
      break;
  }

  // Truy vấn sản phẩm
  const [products, total] = await this.prisma.$transaction([
    this.prisma.product.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        attributes: {
          include: { 
            attribute: {
              include: {
                values: true
              }
            } 
          },
        },
        promotionProducts: {
          where: {
            promotion: {
              status: { in: ['ACTIVE', 'SCHEDULED'] },
              startTime: { lte: new Date() },
              endTime: { gte: new Date() },
            },
          },
          include: {
            promotion: {
              select: {
                id: true,
                name: true,
                isFlashSale: true,
              },
            },
            giftProduct: {
              select: {
                id: true,
                name: true,
                thumb: true,
              },
            },
          },
        },
        category: true,
        brand: true,
      },
    }),
    this.prisma.product.count({ where }),
  ]);

  // Lấy thông tin active filters để hiển thị
  const activeFilters = await this.getActiveFiltersInfo(queryParams);

  return {
    success: true,
    message: 'Lấy danh sách sản phẩm thành công',
    data: {
      data: products.map((p) => new ProductResponseDto(p)),
      total,
      page,
      pageCount: Math.ceil(total / limit),
      activeFilters,
    },
  };
}

/**
 * Helper function để lấy thông tin active filters
 */
  private async getActiveFiltersInfo(queryParams?: Record<string, any>) {
    const activeFilters: any[] = [];

    if (!queryParams) return activeFilters;

    // Xử lý attribute filters
    const attributeFilters: Array<{attributeId: number, valueId: number}> = [];
    
    for (const [key, value] of Object.entries(queryParams)) {
      if (key.startsWith('attr_')) {
        const attributeId = parseInt(key.replace('attr_', ''));
        
        if (!isNaN(attributeId)) {
          const valueIds = Array.isArray(value) 
            ? value.map(v => parseInt(v.toString()))
            : [parseInt(value.toString())];
          
          valueIds.forEach(valueId => {
            if (!isNaN(valueId)) {
              attributeFilters.push({ attributeId, valueId });
            }
          });
        }
      }
    }

    // Lấy thông tin chi tiết của các filters
    for (const filter of attributeFilters) {
      const attribute = await this.prisma.attribute.findUnique({
        where: { id: filter.attributeId },
        select: { id: true, name: true }
      });
      
      const value = await this.prisma.attributeValue.findUnique({
        where: { id: filter.valueId },
        select: { id: true, value: true }
      });
      
      if (attribute && value) {
        activeFilters.push({
          type: 'attribute',
          attributeId: attribute.id,
          attributeName: attribute.name,
          valueId: value.id,
          valueName: value.value,
          displayText: `${attribute.name}: ${value.value}`,
          removeKey: `attr_${attribute.id}`
        });
      }
    }

    return activeFilters;
  }
  async getProductById(id: number) {
    const product = await this.prisma.product.findFirst({
      where: { id },
      include: {
        attributes: { include: { attribute: true } },
        promotionProducts: {
          include: { promotion: true },
        },
        category: true,
        brand: true,
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          }
        }
      },
    });

    if (!product) {
      return { success: false, message: 'Sản phẩm không tồn tại' };
    }

    const now = new Date();

    // Lọc promotion hợp lệ
    const validPromotions = product.promotionProducts.filter((pp) => {
      const promo = pp.promotion;
      return (
        promo.status === 'ACTIVE' &&
        promo.startTime <= now &&
        promo.endTime >= now
      );
    });

    return {
      success: true,
      message: 'Lấy sản phẩm thành công',
      data: {
        ...new ProductResponseDto(product),
        promotionProducts: validPromotions,
      },
    };
  }

  async updateProduct(
    id: number,
    dto: UpdateProductDto,
    thumb?: Express.Multer.File,
    images?: Express.Multer.File[]
  ) {
    // 1. Kiểm tra sản phẩm tồn tại
    const product = await this.prisma.product.findFirst({
      where: { id },
    });

    if (!product) {
      return { success: false, message: 'Sản phẩm không tồn tại' };
    }

    // 2. Kiểm tra trùng tên/slug (nếu có thay đổi)
    if (dto.name || dto.slug) {
      const whereCondition: any = {
        id: { not: id },
      };

      if (dto.name && dto.slug) {
        whereCondition.OR = [{ name: dto.name }, { slug: dto.slug }];
      } else if (dto.name) {
        whereCondition.name = dto.name;
      } else if (dto.slug) {
        whereCondition.slug = dto.slug;
      }

      const existing = await this.prisma.product.findFirst({
        where: whereCondition,
      });

      if (existing) {
        return {
          success: false,
          message: `${existing.name === dto.name ? 'Tên' : 'Slug'} sản phẩm đã tồn tại`,
        };
      }
    }

  // 3. XỬ LÝ XÓA ẢNH CŨ TRƯỚC KHI UPLOAD ẢNH MỚI
    let thumbUrl = product.thumb;
    let imagesUrls: string[] = ValidationHelper.parseArray(product.images) || [];

    // Nếu có upload thumb mới → xóa thumb cũ trước
    if (thumb && product.thumb) {
      await this.uploadService.deleteLocalImage(product.thumb);
    }

    // Nếu có upload images mới → xóa tất cả ảnh cũ trong images trước
    if (images?.length && imagesUrls.length > 0) {
      await Promise.all(
        imagesUrls.map(url => this.uploadService.deleteLocalImage(url))
      );
    }

    // 4. Upload ảnh mới (nếu có)
    if (thumb) {
      thumbUrl = await this.uploadService.uploadLocalImage(thumb);
    }

    if (images?.length) {
      imagesUrls = await Promise.all(
        images.map((file) => this.uploadService.uploadLocalImage(file))
      );
    }

    // 4. Chuẩn bị data để update
    const updateData: Prisma.ProductUpdateInput = {
      name: dto.name ?? product.name,
      slug: dto.slug ?? product.slug,
      description: dto.description ?? product.description,
      basePrice: dto.basePrice !== undefined ? (ValidationHelper.parseNumber(dto.basePrice) ?? product.basePrice) : product.basePrice,
      thumb: thumbUrl,
      images: imagesUrls.length ? imagesUrls : Prisma.JsonNull,
      status: dto.status ?? product.status,
      isPublished: dto.isPublished !== undefined ? ValidationHelper.parseBoolean(dto.isPublished) : product.isPublished,
      isFeatured: dto.isFeatured !== undefined ? ValidationHelper.parseBoolean(dto.isFeatured) : product.isFeatured,
      seoTitle: dto.seoTitle ?? product.seoTitle,
      seoDescription: dto.seoDescription ?? product.seoDescription,
      seoKeywords: dto.seoKeywords ?? product.seoKeywords,
      weight: dto.weight !== undefined ? ValidationHelper.parseNumber(dto.weight) : product.weight,
      length: dto.length !== undefined ? ValidationHelper.parseNumber(dto.length) : product.length,
      width: dto.width !== undefined ? ValidationHelper.parseNumber(dto.width) : product.width,
      height: dto.height !== undefined ? ValidationHelper.parseNumber(dto.height) : product.height,
    };

    // Xử lý category
    if (dto.categoryId !== undefined) {
      const categoryId = ValidationHelper.parseInt(dto.categoryId);
      if (categoryId === null || categoryId === undefined) {
        // Nếu categoryId là null hoặc không hợp lệ, disconnect
        updateData.category = { disconnect: true };
      } else {
        updateData.category = { connect: { id: categoryId } };
      }
    }

    // Xử lý brand
    if (dto.brandId !== undefined) {
      const brandId = ValidationHelper.parseInt(dto.brandId);
      if (brandId === null || brandId === undefined) {
        // Nếu brandId là null hoặc không hợp lệ, disconnect
        updateData.brand = { disconnect: true };
      } else {
        updateData.brand = { connect: { id: brandId } };
      }
    }

    // Xử lý stock riêng vì có thể null
    if (dto.stock !== undefined) {
      const parsedStock = ValidationHelper.parseInt(dto.stock);
      updateData.stock = parsedStock !== null ? parsedStock : product.stock;
    }

    // 5. Cập nhật sản phẩm
    const updated = await this.prisma.product.update({
      where: { id },
      data: updateData,
      include: {
        category: true,
        brand: true,
      }
    });

    return {
      success: true,
      message: 'Cập nhật sản phẩm thành công',
      data: new ProductResponseDto(updated),
    };
  }

  async deleteProduct(id: number) {
    const product = await this.prisma.product.findFirst({
      where: { id },
      select: {
        thumb: true,
        images: true,
      },
    });

    if (!product) {
      return { success: false, message: 'Sản phẩm không tồn tại' };
    }

    // 1. Xóa tất cả ảnh trên Cloudinary (thumb + images)
    const deletePromises: Promise<void>[] = [];

    // Xóa thumb nếu có
    if (product.thumb) {
      deletePromises.push(this.uploadService.deleteLocalImage(product.thumb));
    }

    // Xóa mảng images nếu có
    const imagesUrls: string[] = ValidationHelper.parseArray(product.images) || [];
    if (imagesUrls.length > 0) {
      imagesUrls.forEach(url => {
        deletePromises.push(this.uploadService.deleteLocalImage(url));
      });
    }

    // Thực hiện xóa ảnh song song (không cần await ngay, nhưng tốt nhất nên await để đảm bảo)
    try {
      await Promise.all(deletePromises);
      console.log(`Đã xóa ${deletePromises.length} ảnh trên Cloudinary của sản phẩm ID: ${id}`);
    } catch (error) {
      console.warn('Một số ảnh có thể không xóa được trên Cloudinary:', error);
      // Không throw error để vẫn tiếp tục xóa sản phẩm trong DB
    }

    // 2. Xóa sản phẩm trong database
    await this.prisma.product.delete({ where: { id } });

    return {
      success: true,
      message: 'Xóa sản phẩm và ảnh liên quan thành công',
    };
  }
  async getAllProducts() {
    try {
      const products = await this.prisma.product.findMany({
        include: {
          attributes: {
            include: { attribute: true },
          },
          category: true,
          brand: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      return {
        success: true,
        message: 'Lấy tất cả sản phẩm thành công',
        data: products.map(p => new ProductResponseDto(p)),
      };
    } catch (error) {
      return {
        success: false,
        message: 'Lỗi khi lấy danh sách sản phẩm',
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async exportProducts() {
    try {
      // Lấy tất cả sản phẩm từ database
      const products = await this.prisma.product.findMany({
        include: {
          category: {
            select: {
              name: true,
            },
          },
          brand: {
            select: {
              name: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      // Format data để export
      const exportData = products.map(product => ({
        'Tên sản phẩm': product.name,
        'Slug': product.slug,
        'Mô tả': product.description || '',
        'Giá': product.basePrice,
        'Cân nặng (kg)': product.weight || '',
        'Chiều dài (cm)': product.length || '',
        'Chiều rộng (cm)': product.width || '',
        'Chiều cao (cm)': product.height || '',
        'Danh mục': product.category?.name || '',
        'Thương hiệu': product.brand?.name || '',
        'Trạng thái': product.status,
        'Hiển thị': product.isPublished ? 'Có' : 'Không',
        'Nổi bật': product.isFeatured ? 'Có' : 'Không',
        'Tồn kho': product.stock || 0,
        'Ngày tạo': this.formatDate(product.createdAt),
        'Ngày cập nhật': this.formatDate(product.updatedAt)
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Products');
      
      // Auto-size columns
      const colWidths = [
        { wch: 30 }, // Tên sản phẩm
        { wch: 20 }, // Slug
        { wch: 40 }, // Mô tả
        { wch: 15 }, // Giá
        { wch: 15 }, // Cân nặng
        { wch: 15 }, // Chiều dài
        { wch: 15 }, // Chiều rộng
        { wch: 15 }, // Chiều cao
        { wch: 20 }, // Danh mục
        { wch: 20 }, // Thương hiệu
        { wch: 12 }, // Trạng thái
        { wch: 12 }, // Hiển thị
        { wch: 12 }, // Nổi bật
        { wch: 10 }, // Tồn kho
        { wch: 15 }, // Ngày tạo
        { wch: 15 }, // Ngày cập nhật
      ];
      worksheet['!cols'] = colWidths;
      
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
      
      return {
        success: true,
        message: 'Export danh sách sản phẩm thành công',
        data: {
          buffer: buffer,
          fileName: `products_export_${new Date().toISOString().split('T')[0]}.xlsx`
        }
      };
    } catch (error) {
      throw new BadRequestException('Lỗi khi export danh sách sản phẩm: ' + error.message);
    }
  }

  // Helper function formatDate
  private formatDate(date: Date): string {
    if (!date) return '';
    return date.toISOString().split('T')[0]; // Format: YYYY-MM-DD
  }
}