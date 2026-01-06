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
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Req,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PcbOrdersService } from './pcb-orders.service';
import { CreatePcbOrderDto } from './dto/create-pcb-order.dto';
import { UpdatePcbOrderDto } from './dto/update-pcb-order.dto';
import { PcbOrderQueryDto } from './dto/pcb-order-query.dto';
import { PcbOrderStatus, PcbPaymentStatus } from '@prisma/client';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { PermissionsGuard } from 'src/common/guards/permissions.guard';

const storage = diskStorage({
  destination: './public/uploads/pcb-orders',
  filename: (req, file, callback) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = extname(file.originalname);
    callback(null, `gerber-${uniqueSuffix}${ext}`);
  },
});

@Controller('pcb-orders')
export class PcbOrdersController {
  constructor(private readonly pcbOrdersService: PcbOrdersService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('gerberFile', {
      storage,
      limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
      fileFilter: (req, file, callback) => {
        const allowedTypes = [
          'application/zip',
          'application/x-zip-compressed',
          'application/x-rar-compressed',
          'application/rar',
          'application/x-rar',
        ];
        const allowedExtensions = ['.zip', '.rar'];
        const ext = extname(file.originalname).toLowerCase();

        if (allowedTypes.includes(file.mimetype) || allowedExtensions.includes(ext)) {
          callback(null, true);
        } else {
          callback(new BadRequestException('Chỉ chấp nhận file ZIP hoặc RAR'), false);
        }
      },
    }),
  )
  async create(
    @Body() dto: CreatePcbOrderDto,
    @UploadedFile() gerberFile?: Express.Multer.File,
  ) {
    return this.pcbOrdersService.create(dto, gerberFile);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  async getAll(@Query() query: PcbOrderQueryDto) {
    return this.pcbOrdersService.findAll(query);
  }

  @Get('user/:userId')
  async getUserOrders(
    @Param('userId') userId: string,
    @Query() query: PcbOrderQueryDto,
  ) {
    return this.pcbOrdersService.getUserOrders(parseInt(userId), query);
  }

  @Get('statistics/dashboard')
  @UseGuards(JwtAuthGuard)
  async getDashboardStats() {
    return this.pcbOrdersService.getDashboardStats();
  }

  @Get('statistics/status')
  @UseGuards(JwtAuthGuard)
  async getStatusStatistics() {
    return this.pcbOrdersService.getStatusStatistics();
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getOne(@Param('id', ParseIntPipe) id: number) {
    return this.pcbOrdersService.findOne(id);
  }

  @Get('order-id/:pcbOrderId')
  @UseGuards(JwtAuthGuard)
  async getByPcbOrderId(@Param('pcbOrderId') pcbOrderId: string) {
    return this.pcbOrdersService.findByPcbOrderId(pcbOrderId);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePcbOrderDto,
  ) {
    return this.pcbOrdersService.update(id, dto);
  }


  @Put(':id/status')
  @UseGuards(JwtAuthGuard)
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body('status') status: PcbOrderStatus,
    @Body('notes') notes?: string,
  ) {
    return this.pcbOrdersService.updateStatus(id, status, notes);
  }

  @Put(':id/payment-status')
  @UseGuards(JwtAuthGuard)
  async updatePaymentStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body('paymentStatus') paymentStatus: PcbPaymentStatus,
  ) {
    return this.pcbOrdersService.updatePaymentStatus(id, paymentStatus);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async delete(@Param('id', ParseIntPipe) id: number) {
    return this.pcbOrdersService.remove(id);
  }


}