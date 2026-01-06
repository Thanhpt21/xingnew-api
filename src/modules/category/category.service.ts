import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { CategoryResponseDto } from './dto/category-response.dto';
import { slugify } from 'src/utils/slugify';
import { UploadService } from '../upload/upload.service';
import { BreadcrumbItemDto, BreadcrumbResponseDto } from './dto/breadcrumb.dto';

interface BreadcrumbItem {
  id: number;
  name: string;
  slug: string;
  level?: number; // Optional: thêm level nếu cần
}

@Injectable()
export class CategoryService {
  constructor(
    private prisma: PrismaService,
    private readonly uploadService: UploadService,
  ) {}

  async create(dto: CreateCategoryDto, thumb?: Express.Multer.File) {
    const slug = dto.slug ?? slugify(dto.name);

    // Kiểm tra slug tồn tại (toàn hệ thống)
    const existing = await this.prisma.category.findUnique({
      where: { slug },
    });
    if (existing) {
      return { 
        success: false, 
        message: 'Category slug đã tồn tại trong hệ thống' 
      };
    }

    // Kiểm tra parentId nếu có
    let parentId: number | null = null;
    if (dto.parentId !== undefined && dto.parentId !== null) {
      const parsedParentId = Number(dto.parentId);
      
      if (isNaN(parsedParentId)) {
        return { 
          success: false, 
          message: 'ParentId phải là số nguyên hợp lệ' 
        };
      }

      const parentCategory = await this.prisma.category.findUnique({
        where: { id: parsedParentId },
      });
      if (!parentCategory) {
        return { 
          success: false, 
          message: 'Parent category không tồn tại' 
        };
      }
      
      // Kiểm tra nếu parent đã có 3 cấp (không cho tạo cấp 4)
      const parentLevel = await this.getCategoryLevel(parsedParentId);
      if (parentLevel >= 3) {
        return { 
          success: false, 
          message: 'Không thể tạo danh mục cấp 4, tối đa 3 cấp' 
        };
      }
      
      parentId = parsedParentId;
    }

    // Xử lý upload ảnh nếu có
    let thumbUrl: string | null = null;
    if (thumb) {
      thumbUrl = await this.uploadService.uploadLocalImage(thumb);
    }

    const category = await this.prisma.category.create({
      data: {
        name: dto.name,
        slug,
        description: dto.description ?? null,
        thumb: thumbUrl,
        position: dto.position !== undefined ? Number(dto.position) : 0,
        status: dto.status ?? 'ACTIVE',
        parentId: parentId,
        seoTitle: dto.seoTitle ?? null,
        seoDescription: dto.seoDescription ?? null,
        seoKeywords: dto.seoKeywords ?? null,
      },
    });

    return {
      success: true,
      message: 'Tạo category thành công',
      data: new CategoryResponseDto(category),
    };
  }

  async getCategories(page = 1, limit = 10, search = '', parentId?: number) {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Filter theo parentId nếu có
    if (parentId !== undefined) {
      where.parentId = parentId === 0 ? null : parentId;
    }

    const [categories, total] = await this.prisma.$transaction([
      this.prisma.category.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { position: 'asc' },
        include: {
          parent: {
            select: {
              id: true,
              name: true,
              slug: true,
            }
          },
          _count: {
            select: {
              products: true,
              children: true,
            },
          },
        },
      }),
      this.prisma.category.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách category thành công',
      data: {
        data: categories.map(c => new CategoryResponseDto(c)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getAll(search = '', parentId?: number) {
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Filter theo parentId nếu có
    if (parentId !== undefined) {
      where.parentId = parentId === 0 ? null : parentId;
    }

    const categories = await this.prisma.category.findMany({
      where,
      orderBy: { position: 'asc' },
      include: {
        parent: {
          select: {
            id: true,
            name: true,
          }
        },
        _count: {
          select: {
            products: true,
            children: true,
          },
        },
      },
    });

    return {
      success: true,
      message: 'Lấy danh sách category thành công',
      data: categories.map(c => new CategoryResponseDto(c)),
    };
  }

  async getById(id: number) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        parent: {
          include: {
            parent: {
              select: {
                id: true,
                name: true,
                slug: true,
              }
            }
          }
        },
        _count: {
          select: {
            products: true,
            children: true,
          },
        },
        children: {
          orderBy: { position: 'asc' },
          include: {
            _count: {
              select: {
                products: true,
                children: true,
              },
            },
          },
        },
      },
    });

    if (!category) {
      return { 
        success: false, 
        message: 'Category không tồn tại' 
      };
    }

    return { 
      success: true, 
      message: 'Lấy category thành công',
      data: {
        ...new CategoryResponseDto(category),
        level: await this.getCategoryLevel(id),
      }
    };
  }

  async update(id: number, dto: UpdateCategoryDto, thumb?: Express.Multer.File) {
    const category = await this.prisma.category.findUnique({
      where: { id },
    });

    if (!category) {
      return { 
        success: false, 
        message: 'Category không tồn tại' 
      };
    }

    // Kiểm tra slug nếu được cập nhật
    if (dto.slug && dto.slug !== category.slug) {
      const existingSlug = await this.prisma.category.findUnique({
        where: { slug: dto.slug },
      });
      if (existingSlug && existingSlug.id !== id) {
        return { 
          success: false, 
          message: 'Category slug đã tồn tại trong hệ thống' 
        };
      }
    }

    // Kiểm tra parentId nếu được cập nhật
    let newParentId: number | null = category.parentId;
    
    if (dto.parentId !== undefined) {
      // Xử lý giá trị null (set về root)
      if (dto.parentId === null) {
        newParentId = null;
      } 
      // Nếu có parentId mới
      else if (dto.parentId !== null) {
        const parsedParentId = Number(dto.parentId);
        
        if (isNaN(parsedParentId)) {
          return { 
            success: false, 
            message: 'ParentId phải là số nguyên hợp lệ' 
          };
        }

        // Không cho phép set parent là chính nó
        if (parsedParentId === id) {
          return { 
            success: false, 
            message: 'Không thể set parent là chính category này' 
          };
        }

        // Kiểm tra parent tồn tại
        const parentCategory = await this.prisma.category.findUnique({
          where: { id: parsedParentId },
        });
        if (!parentCategory) {
          return { 
            success: false, 
            message: 'Parent category không tồn tại' 
          };
        }

        // Kiểm tra circular reference
        let currentParentId: number | null = parentCategory.parentId;
        while (currentParentId !== null) {
          if (currentParentId === id) {
            return { 
              success: false, 
              message: 'Không thể tạo circular reference trong category hierarchy' 
            };
          }
          const parent = await this.prisma.category.findUnique({
            where: { id: currentParentId },
            select: { parentId: true },
          });
          currentParentId = parent?.parentId ?? null;
        }

        // Kiểm tra nếu parent đã có 3 cấp
        const parentLevel = await this.getCategoryLevel(parsedParentId);
        if (parentLevel >= 3) {
          return { 
            success: false, 
            message: 'Không thể set parent đã có 3 cấp, tối đa 3 cấp' 
          };
        }

        newParentId = parsedParentId;
      }
    }

    // Xử lý upload ảnh mới nếu có
    let thumbUrl = category.thumb;
    if (thumb) {
      // Xóa ảnh cũ nếu có
      if (category.thumb) {
        await this.uploadService.deleteLocalImage(category.thumb);
      }
      thumbUrl = await this.uploadService.uploadLocalImage(thumb);
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        name: dto.name ?? category.name,
        slug: dto.slug ?? category.slug,
        description: dto.description ?? category.description,
        thumb: thumbUrl,
        position: dto.position !== undefined ? Number(dto.position) : category.position,
        status: dto.status ?? category.status,
        parentId: newParentId,
        seoTitle: dto.seoTitle ?? category.seoTitle,
        seoDescription: dto.seoDescription ?? category.seoDescription,
        seoKeywords: dto.seoKeywords ?? category.seoKeywords,
      },
    });

    return {
      success: true,
      message: 'Cập nhật category thành công',
      data: new CategoryResponseDto(updated),
    };
  }

async delete(id: number) {
  const category = await this.prisma.category.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          products: true,
          children: true,
        },
      },
    },
  });

  if (!category) {
    throw new NotFoundException('Category không tồn tại');
  }

  // Kiểm tra xem category có sản phẩm không
  if (category._count.products > 0) {
    throw new BadRequestException('Không thể xóa category đang có sản phẩm');
  }

  // Kiểm tra xem category có children không
  if (category._count.children > 0) {
    throw new BadRequestException('Không thể xóa category đang có category con');
  }

  // Xóa ảnh nếu có
  if (category.thumb) {
    await this.uploadService.deleteLocalImage(category.thumb);
  }

  await this.prisma.category.delete({ where: { id } });

  return { 
    success: true, 
    message: 'Xóa category thành công' 
  };
}

async getCategoryTree() {
  const categories = await this.prisma.category.findMany({
    where: { parentId: null },
    orderBy: { position: 'asc' },
    include: {
      children: {
        orderBy: { position: 'asc' },
        include: {
          children: {
            orderBy: { position: 'asc' },
          },
        },
      },
    },
  });

  // Thêm counts và level
  const categoriesWithDetails = await Promise.all(
    categories.map(async (category) => {
      const productCount = await this.prisma.product.count({
        where: { categoryId: category.id },
      });
      
      const childrenCount = await this.prisma.category.count({
        where: { parentId: category.id },
      });

      // Process children recursively
      const processChildren = async (children: any[]) => {
        return await Promise.all(
          children.map(async (child) => {
            const childProductCount = await this.prisma.product.count({
              where: { categoryId: child.id },
            });
            
            const grandChildrenCount = await this.prisma.category.count({
              where: { parentId: child.id },
            });

            // Process grandchildren
            const grandchildrenWithDetails: any[] = []; // Explicitly type as any[]
            if (child.children && child.children.length > 0) {
              const grandchildrenPromises = child.children.map(async (grandchild) => {
                const grandchildProductCount = await this.prisma.product.count({
                  where: { categoryId: grandchild.id },
                });
                
                return {
                  ...grandchild,
                  _count: {
                    products: grandchildProductCount,
                    children: 0,
                  },
                  level: 3,
                };
              });
              
              // Await all grandchildren promises
              const grandchildrenResults = await Promise.all(grandchildrenPromises);
              grandchildrenWithDetails.push(...grandchildrenResults);
            }

            return {
              ...child,
              _count: {
                products: childProductCount,
                children: grandChildrenCount,
              },
              level: 2,
              children: grandchildrenWithDetails,
            };
          })
        );
      };

      const childrenWithDetails = await processChildren(category.children || []);

      return {
        ...category,
        _count: {
          products: productCount,
          children: childrenCount,
        },
        level: 1,
        children: childrenWithDetails,
      };
    })
  );

  return {
    success: true,
    message: 'Lấy category tree thành công',
    data: categoriesWithDetails,
  };
}

  async getNestedTree(levels: number = 3) {
    const buildInclude = (currentLevel: number): any => {
      if (currentLevel >= levels) {
        return true;
      }

      return {
        include: {
          children: {
            orderBy: { position: 'asc' },
            ...buildInclude(currentLevel + 1),
          },
        },
      };
    };

    const categories = await this.prisma.category.findMany({
      where: { parentId: null },
      orderBy: { position: 'asc' },
      include: buildInclude(1),
    });

    // Add counts to tree
    const addCounts = async (category: any, currentLevel: number = 1): Promise<any> => {
      const [productCount, childrenCount] = await Promise.all([
        this.prisma.product.count({
          where: { categoryId: category.id },
        }),
        this.prisma.category.count({
          where: { parentId: category.id },
        }),
      ]);

      const categoryWithCount = {
        ...category,
        _count: {
          products: productCount,
          children: childrenCount,
        },
        level: currentLevel,
      };

      if (category.children && category.children.length > 0 && currentLevel < levels) {
        categoryWithCount.children = await Promise.all(
          category.children.map((child: any) => addCounts(child, currentLevel + 1))
        );
      }

      return categoryWithCount;
    };

    const categoriesWithCounts = await Promise.all(
      categories.map(category => addCounts(category, 1))
    );

    return {
      success: true,
      message: `Lấy category tree ${levels} cấp thành công`,
      data: categoriesWithCounts,
    };
  }

  async getChildren(parentId: number) {
    const children = await this.prisma.category.findMany({
      where: { parentId },
      orderBy: { position: 'asc' },
      include: {
        _count: {
          select: {
            products: true,
            children: true,
          },
        },
      },
    });

    // Get level for each child
    const childrenWithLevel = await Promise.all(
      children.map(async (child) => {
        const level = await this.getCategoryLevel(child.id);
        return {
          ...new CategoryResponseDto(child),
          _count: child._count,
          level,
        };
      })
    );

    return {
      success: true,
      message: 'Lấy danh sách category con thành công',
      data: childrenWithLevel,
    };
  }

  async getWithChildren(id: number, depth: number = 2) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        parent: {
          select: {
            id: true,
            name: true,
            slug: true,
          }
        }
      },
    });

    if (!category) {
      return { 
        success: false, 
        message: 'Category không tồn tại' 
      };
    }

    // Build include based on depth
    const buildInclude = (currentDepth: number): any => {
      if (currentDepth <= 1) {
        return true;
      }

      return {
        include: {
          children: {
            orderBy: { position: 'asc' },
            ...buildInclude(currentDepth - 1),
          },
        },
      };
    };

    const categoryWithChildren = await this.prisma.category.findUnique({
      where: { id },
      include: buildInclude(depth),
    });

    // Add counts and level
    const addDetails = async (cat: any, currentLevel: number = 1): Promise<any> => {
      const [productCount, childrenCount] = await Promise.all([
        this.prisma.product.count({
          where: { categoryId: cat.id },
        }),
        this.prisma.category.count({
          where: { parentId: cat.id },
        }),
      ]);

      const catWithDetails = {
        ...cat,
        _count: {
          products: productCount,
          children: childrenCount,
        },
        level: currentLevel,
      };

      if (cat.children && cat.children.length > 0 && currentLevel < depth) {
        catWithDetails.children = await Promise.all(
          cat.children.map((child: any) => addDetails(child, currentLevel + 1))
        );
      }

      return catWithDetails;
    };

    const categoryWithDetails = await addDetails(categoryWithChildren, 1);

    return {
      success: true,
      message: `Lấy category với children (depth=${depth}) thành công`,
      data: categoryWithDetails,
    };
  }

  async getLevel1CategoriesWithTopProductsOptimized(limit: number = 5) {
    // Query tất cả trong một lần
    const categoriesWithProducts = await this.prisma.category.findMany({
      where: {
        parentId: null,
        status: 'ACTIVE',
      },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        thumb: true,
        description: true,
        children: {
          where: { status: 'ACTIVE' },
          select: {
            id: true,
            children: {
              where: { status: 'ACTIVE' },
              select: {
                id: true,
                name: true,
                slug: true,
                products: {
                  where: {
                    status: 'ACTIVE',
                    isPublished: true,
                  },
                  take: limit,
                  orderBy: [
                    { isFeatured: 'desc' },
                    { numberSold: 'desc' },
                    { createdAt: 'desc' },
                  ],
                  select: {
                    id: true,
                    name: true,
                    slug: true,
                    thumb: true,
                    basePrice: true,
                    description: true,
                    totalRatings: true,
                    totalReviews: true,
                    numberSold: true,
                    status: true,
                    isFeatured: true,
                    stock: true
                  },
                },
                _count: {
                  select: {
                    products: {
                      where: {
                        status: 'ACTIVE',
                        isPublished: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    // Xử lý và định dạng dữ liệu
    const result = categoriesWithProducts.map(category => {
      // Lấy tất cả danh mục cấp 3 và sản phẩm của chúng
      const allLevel3Categories: any[] = [];
      const allProducts: any[] = [];
      
      category.children.forEach(level2 => {
        level2.children.forEach(level3 => {
          allLevel3Categories.push({
            id: level3.id,
            name: level3.name,
            slug: level3.slug,
            productCount: level3._count.products,
          });
          
          // Lấy sản phẩm từ danh mục cấp 3
          level3.products.forEach(product => {
            allProducts.push({
              ...product,
              categoryId: level3.id,
              categoryName: level3.name,
              categorySlug: level3.slug,
            });
          });
        });
      });

      // Sắp xếp sản phẩm và lấy top (limit)
      const sortedProducts = allProducts.sort((a, b) => {
        // Ưu tiên isFeatured
        if (a.isFeatured && !b.isFeatured) return -1;
        if (!a.isFeatured && b.isFeatured) return 1;
        
        // Sau đó ưu tiên số lượng bán
        if (a.numberSold > b.numberSold) return -1;
        if (a.numberSold < b.numberSold) return 1;
        
        // Cuối cùng là ngày tạo mới nhất
        return 0;
      });

      const topProducts = sortedProducts.slice(0, limit);

      return {
        id: category.id,
        name: category.name,
        slug: category.slug,
        thumb: category.thumb,
        description: category.description,
        level: 1,
        level3Categories: allLevel3Categories,
        level3CategoriesCount: allLevel3Categories.length,
        topProducts,
      };
    });

    // Lọc ra những danh mục cấp 1 có ít nhất 1 danh mục cấp 3
    const filteredResult = result.filter(item => item.level3CategoriesCount > 0);

    return {
      success: true,
      message: 'Lấy danh mục cấp 1 với sản phẩm từ danh mục cấp 3 thành công',
      data: filteredResult,
    };
  }

  // Helper method để lấy level của category
  private async getCategoryLevel(categoryId: number): Promise<number> {
    let level = 1;
    let currentId = categoryId;
    
    while (true) {
      const category = await this.prisma.category.findUnique({
        where: { id: currentId },
        select: { parentId: true },
      });
      
      if (!category || category.parentId === null) {
        break;
      }
      
      level++;
      currentId = category.parentId;
      
      // Safety break để tránh infinite loop
      if (level > 10) {
        break;
      }
    }
    
    return level;
  }

async getBreadcrumbs(id: number): Promise<BreadcrumbResponseDto> {
  const breadcrumbs: BreadcrumbItemDto[] = [];
  let currentId = id;
  
  while (currentId) {
    const category = await this.prisma.category.findUnique({
      where: { id: currentId },
      select: {
        id: true,
        name: true,
        slug: true,
        parentId: true,
      },
    });

    if (!category) break;

    breadcrumbs.unshift({
      id: category.id,
      name: category.name,
      slug: category.slug,
    });

    if (!category.parentId) break;
    currentId = category.parentId;
  }

  return {
    success: true,
    message: 'Lấy breadcrumb thành công',
    data: breadcrumbs,
  };
}
  // Method để kiểm tra xem category có thể có children không (dựa trên level)
  async canHaveChildren(categoryId: number): Promise<boolean> {
    const level = await this.getCategoryLevel(categoryId);
    return level < 3; // Chỉ level 1 và 2 có thể có children
  }
}