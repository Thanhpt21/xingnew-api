import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Put,
  Query,
  ParseIntPipe,
  UseGuards,
  Req,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
  Res,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ProductService } from './product.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/common/guards/permissions.guard';
import { Permissions } from 'src/common/decorators/permissions.decorator';
import type { Response } from 'express';

@Controller('products')

export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Post()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('create_products')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'thumb', maxCount: 1 },
      { name: 'images', maxCount: 10 },
    ]),
  )
  async createProduct(
    @Body() dto: CreateProductDto,
    @UploadedFiles() files: { thumb?: Express.Multer.File[], images?: Express.Multer.File[] },
    @Req() req: any,
  ) {
    const userId = req.user?.id;
    const thumb = files.thumb?.[0];
    const images = files.images || [];
    return this.productService.create(dto, userId, thumb, images);
  }

  @Get('export/excel')
  async export(@Res() res: Response) {
    const result = await this.productService.exportProducts();
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=${result.data.fileName}`);
    res.send(result.data.buffer);
  }

  @Get()
  async getProducts(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('search') search: string = '',
    @Query('brandId') brandId?: string,
    @Query('categoryId') categoryId?: string,
    @Query('sortBy') sortBy: string = 'createdAt_desc',
    @Query('isFeatured') isFeatured?: string,
    @Query('hasPromotion') hasPromotion?: string,
    @Query() query?: any // Thêm query để lấy tất cả query parameters
  ) {
    const brandIdNumber = brandId ? Number(brandId) : undefined;
    const categoryIdNumber = categoryId ? Number(categoryId) : undefined;
    
    // Lấy tất cả query params để xử lý attr_*
    const queryParams: Record<string, any> = {};
    
    // Lọc chỉ lấy các param bắt đầu bằng "attr_"
    if (query) {
      Object.keys(query).forEach(key => {
        if (key.startsWith('attr_')) {
          queryParams[key] = query[key];
        }
      });
    }

    return this.productService.getProducts(
      +page,
      +limit,
      search,
      brandIdNumber,
      categoryIdNumber,
      sortBy,
      isFeatured === 'true',
      hasPromotion === 'true',
      Object.keys(queryParams).length > 0 ? queryParams : undefined
    );
  }
 
  @Get('promoted')
  async getPromotedProducts(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('search') search: string = '',
    @Query('brandId') brandId?: string,
    @Query('categoryId') categoryId?: string,
  ) {
    const brandIdNumber = brandId ? Number(brandId) : undefined;
    const categoryIdNumber = categoryId ? Number(categoryId) : undefined;
    return this.productService.getPromotedProductsWithSearch(+page, +limit, search, brandIdNumber, categoryIdNumber);
  }

   
 @Get('non-promoted')
  async getNonPromotedProducts(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('search') search: string = '',
    @Query('brandId') brandId?: string,
    @Query('categoryId') categoryId?: string,
  ) {
    const brandIdNumber = brandId ? Number(brandId) : undefined;
    const categoryIdNumber = categoryId ? Number(categoryId) : undefined;
    return this.productService.getNonPromotedProductsWithSearch(+page, +limit, search, brandIdNumber, categoryIdNumber);
  }


  @Get('slug/:slug')
  async getProductBySlug(@Param('slug') slug: string) {
    return this.productService.getProductBySlug(slug);
  }

  @Get('all/list')
  async getAllProducts(
    @Query('search') search: string = '', // Tham số tìm kiếm (mặc định là rỗng)
  ) {
    return this.productService.getAllProductsWithSearch(search);
  }






    @Get(':id')
  @Permissions('get_a_products')
  async getProductById(@Param('id', ParseIntPipe) id: number) {
    return this.productService.getProductById(id);
  }


  @Put(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('update_products')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'thumb', maxCount: 1 },
      { name: 'images', maxCount: 10 },
    ]),
  )
  async updateProduct(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductDto,
     @UploadedFiles() files: { thumb?: Express.Multer.File[], images?: Express.Multer.File[] },
  ) {
    const thumb = files.thumb?.[0];
    const images = files.images || [];
    return this.productService.updateProduct(id, dto, thumb, images);
  }






  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('delete_products')
  async deleteProduct(@Param('id', ParseIntPipe) id: number) {
    return this.productService.deleteProduct(id);
  }

    




}
