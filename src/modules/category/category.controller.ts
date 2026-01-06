import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
  UseGuards,
  UploadedFile,
  UseInterceptors,
  DefaultValuePipe,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { CategoryService } from './category.service'
import { CreateCategoryDto } from './dto/create-category.dto'
import { UpdateCategoryDto } from './dto/update-category.dto'
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard'
import { PermissionsGuard } from 'src/common/guards/permissions.guard'
import { Permissions } from 'src/common/decorators/permissions.decorator'

@Controller('categories')

export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @Permissions('create_categories')
  @UseInterceptors(FileInterceptor('thumb'))
  async create(
    @Body() dto: CreateCategoryDto,
    @UploadedFile() thumb?: Express.Multer.File,
  ) {
    return this.categoryService.create(dto, thumb)
  }

  @Get()
  @Permissions('read_categories')
  async getAll(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('search') search: string = '',
    @Query('parentId') parentId?: string, // Thêm query param parentId
  ) {
    // Chuyển đổi parentId sang number nếu có
    const parentIdNum = parentId ? parseInt(parentId, 10) : undefined;
    return this.categoryService.getCategories(page, limit, search, parentIdNum)
  }

  

  @Get('all/list')
  @Permissions('read_all_categories')
  async search(
    @Query('search') search: string = '',
    @Query('parentId') parentId?: string, // Thêm query param parentId
  ) {
    // Chuyển đổi parentId sang number nếu có
    const parentIdNum = parentId ? parseInt(parentId, 10) : undefined;
    return this.categoryService.getAll(search, parentIdNum)
  }

   @Get('tree')
  @Permissions('read_categories')
  async getTree() {
    return this.categoryService.getCategoryTree()
  }

  @Get('nested')
  @Permissions('read_categories')
  async getNestedTree(
    @Query('levels') levels: number = 3, // Số cấp muốn lấy, mặc định 3 cấp
  ) {
    return this.categoryService.getNestedTree(levels)
  }

  @Get('homepage/level1-with-products')
  @Permissions('read_categories')
  async getLevel1WithProducts(
    @Query('limit', new DefaultValuePipe(5), ParseIntPipe) limit: number = 5,
  ) {
    return this.categoryService.getLevel1CategoriesWithTopProductsOptimized(limit)
  }

  @Get(':id/children')
  @Permissions('get_a_category')
  async getChildren(@Param('id', ParseIntPipe) id: number) {
    return this.categoryService.getChildren(id)
  }

  @Get(':id/with-children')
  @Permissions('get_a_category')
  async getWithChildren(
    @Param('id', ParseIntPipe) id: number,
    @Query('depth') depth: number = 2, // Độ sâu mặc định 2 (lấy đến cháu)
  ) {
    return this.categoryService.getWithChildren(id, depth)
  }

  @Get(':id')
  @Permissions('get_a_category')
  async getById(@Param('id', ParseIntPipe) id: number) {
    return this.categoryService.getById(id)
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('update_categories')
  @UseInterceptors(FileInterceptor('thumb'))
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCategoryDto,
    @UploadedFile() thumb?: Express.Multer.File,
  ) {
    return this.categoryService.update(id, dto, thumb)
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('delete_categories')
  async delete(@Param('id', ParseIntPipe) id: number) {
    return this.categoryService.delete(id)
  }

  @Get(':id/breadcrumbs')
  @Permissions('get_a_category')
  async getBreadcrumbs(@Param('id', ParseIntPipe) id: number) {
    return this.categoryService.getBreadcrumbs(id);
  }

  // Thêm endpoint để check có thể tạo children
  @Get(':id/can-have-children')
  @Permissions('get_a_category')
  async canHaveChildren(@Param('id', ParseIntPipe) id: number) {
    const canHave = await this.categoryService.canHaveChildren(id);
    return {
      success: true,
      message: canHave ? 'Có thể tạo danh mục con' : 'Không thể tạo danh mục con (đã đạt tối đa 3 cấp)',
      data: { canHaveChildren: canHave }
    };
  }
}
