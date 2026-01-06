import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CreatePcbOrderDto } from './dto/create-pcb-order.dto';
import { PcbOrderQueryDto } from './dto/pcb-order-query.dto';
import { PcbOrderResponseDto } from './dto/pcb-order-response.dto';
import { PcbOrderStatus, PcbPaymentStatus, Prisma } from '@prisma/client';
import { UpdatePcbOrderDto } from './dto/update-pcb-order.dto';

@Injectable()
export class PcbOrdersService {
  constructor(private prisma: PrismaService) {}

async create(dto: CreatePcbOrderDto, gerberFile?: Express.Multer.File) {
  // Convert userId từ string sang number
  const userId = parseInt(dto.userId.toString());
  
  if (isNaN(userId)) {
    throw new BadRequestException(`UserId không hợp lệ: ${dto.userId}`);
  }
  
  // ✅ CONVERT TẤT CẢ SỐ TỪ STRING SANG NUMBER
  const quantity = parseInt(dto.quantity.toString());
  const unitPrice = parseInt(dto.unitPrice.toString());
  const totalPrice = parseInt(dto.totalPrice.toString());
  const fastDeliveryFee = parseInt(dto.fastDeliveryFee.toString());
  const finalTotal = parseInt(dto.finalTotal.toString());
  const boardWidth = parseFloat(dto.boardWidth.toString());
  const boardHeight = parseFloat(dto.boardHeight.toString());
  const totalArea = parseFloat(dto.totalArea.toString());
  
  // Validate các số
  if (isNaN(quantity) || quantity <= 0) {
    throw new BadRequestException(`Số lượng không hợp lệ: ${dto.quantity}`);
  }
  if (isNaN(unitPrice) || unitPrice < 0) {
    throw new BadRequestException(`Đơn giá không hợp lệ: ${dto.unitPrice}`);
  }
  
  // 1. TỰ ĐỘNG TẠO pcbOrderId THEO LOẠI
  const prefix = this.getOrderIdPrefix(dto.pcbOrderType);
  const timestamp = Date.now();
  const randomStr = Math.random().toString(36).substr(2, 6).toUpperCase();
  const pcbOrderId = `${prefix}${timestamp}-${randomStr}`;
  
  // 2. Kiểm tra duplicate (đảm bảo tính duy nhất)
  const existing = await this.prisma.pcbOrder.findUnique({
    where: { pcbOrderId },
  });

  if (existing) {
    throw new BadRequestException(`Đơn hàng với mã ${pcbOrderId} đã tồn tại`);
  }

  // 3. Kiểm tra user tồn tại
  const user = await this.prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new BadRequestException(`Không tìm thấy user với ID ${userId}`);
  }

  // 4. Chuẩn bị data với các số đã convert
  const data: Prisma.PcbOrderCreateInput = {
    pcbOrderId: pcbOrderId,
    pcbOrderType: dto.pcbOrderType,
    orderDate: new Date(),
    
    // Liên kết với User
    user: {
      connect: { id: userId },
    },
    
    // Thông tin giá - DÙNG SỐ ĐÃ CONVERT
    quantity: quantity,
    unitPrice: unitPrice,
    totalPrice: totalPrice,
    fastDelivery: dto.fastDelivery === true,
    fastDeliveryFee: fastDeliveryFee,
    finalTotal: finalTotal,
    
    // Thông tin kích thước - DÙNG SỐ ĐÃ CONVERT
    boardWidth: boardWidth,
    boardHeight: boardHeight,
    totalArea: totalArea,
    
    // Thông tin file
    gerberFileName: gerberFile?.originalname || dto.gerberFileName,
    gerberFileSize: gerberFile?.size || dto.gerberFileSize,
    gerberFileType: gerberFile?.mimetype || dto.gerberFileType,
    gerberFileUrl: gerberFile ? `/uploads/pcb-orders/${gerberFile.filename}` : null,
    
    // Ghi chú
    notes: dto.notes || null,
    
    // Trạng thái
    status: dto.status || PcbOrderStatus.NEW,
    paymentStatus: dto.paymentStatus || PcbPaymentStatus.PENDING,
  };

  // 5. Thêm details JSON tương ứng
  if (dto.pcbOrderType === 'pcb' && dto.pcbDetails) {
    // Parse pcbDetails từ string nếu cần
    const pcbDetails = typeof dto.pcbDetails === 'string' 
      ? JSON.parse(dto.pcbDetails)
      : dto.pcbDetails;
    data.pcbDetails = pcbDetails as Prisma.InputJsonValue;
  } else if (dto.pcbOrderType === 'assembly' && dto.assemblyDetails) {
    const assemblyDetails = typeof dto.assemblyDetails === 'string'
      ? JSON.parse(dto.assemblyDetails)
      : dto.assemblyDetails;
    data.assemblyDetails = assemblyDetails as Prisma.InputJsonValue;
  } else if (dto.pcbOrderType === 'stencil' && dto.stencilDetails) {
    const stencilDetails = typeof dto.stencilDetails === 'string'
      ? JSON.parse(dto.stencilDetails)
      : dto.stencilDetails;
    data.stencilDetails = stencilDetails as Prisma.InputJsonValue;
  }

  // 6. Lưu vào database với include user
  const pcbOrder = await this.prisma.pcbOrder.create({
    data,
    include: {
      user: true,
    },
  });

  return {
    success: true,
    message: 'Tạo đơn hàng PCB thành công',
    data: PcbOrderResponseDto.fromPrisma(pcbOrder),
  };
}

private getOrderIdPrefix(pcbOrderType: string): string {
  switch (pcbOrderType) {
    case 'pcb':
      return 'PCB-';
    case 'assembly':
      return 'ASSY-';
    case 'stencil':
      return 'STL-';
    default:
      return 'ORD-';
  }
}

  async findAll(query: PcbOrderQueryDto) {
    const {
      page = 1,
      limit = 10,
      search,
      status,
      paymentStatus,
      pcbOrderType,
      startDate,
      endDate,
      userId,
      userEmail,
    } = query;

    const skip = (page - 1) * limit;

    // Build where clause
    const where: Prisma.PcbOrderWhereInput = {};

    if (status) where.status = status;
    if (paymentStatus) where.paymentStatus = paymentStatus;
    if (pcbOrderType) where.pcbOrderType = pcbOrderType;
    
    // Filter theo user
    if (userId) {
      where.userId = userId;
    }
    
    if (userEmail) {
      where.user = {
        email: { contains: userEmail, mode: 'insensitive' },
      };
    }

    // Date filter
    if (startDate || endDate) {
      where.orderDate = {};
      if (startDate) where.orderDate.gte = new Date(startDate);
      if (endDate) where.orderDate.lte = new Date(endDate);
    }

    // Search
    if (search) {
      where.OR = [
        { pcbOrderId: { contains: search, mode: 'insensitive' } },
        {
          user: {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          },
        },
      ];
    }

    // Query với include user
    const [orders, total] = await Promise.all([
      this.prisma.pcbOrder.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          user: true,
        },
      }),
      this.prisma.pcbOrder.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách đơn hàng PCB thành công',
      data: {
        data: orders.map(order => PcbOrderResponseDto.fromPrisma(order)), // Sửa: dùng static method
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    const pcbOrder = await this.prisma.pcbOrder.findUnique({
      where: { id },
      include: {
        user: true,
      },
    });

    if (!pcbOrder) {
      throw new NotFoundException(`Không tìm thấy đơn hàng PCB với ID ${id}`);
    }

    return {
      success: true,
      message: 'Lấy thông tin đơn hàng PCB thành công',
      data: PcbOrderResponseDto.fromPrisma(pcbOrder), // Sửa: dùng static method
    };
  }

  async findByPcbOrderId(pcbOrderId: string) {
    const pcbOrder = await this.prisma.pcbOrder.findUnique({
      where: { pcbOrderId },
      include: {
        user: true,
      },
    });

    if (!pcbOrder) {
      throw new NotFoundException(`Không tìm thấy đơn hàng PCB với mã ${pcbOrderId}`);
    }

    return {
      success: true,
      message: 'Lấy thông tin đơn hàng PCB thành công',
      data: PcbOrderResponseDto.fromPrisma(pcbOrder), // Sửa: dùng static method
    };
  }

  async findByUserEmail(email: string, query: PcbOrderQueryDto) {
    const { page = 1, limit = 10 } = query;
    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      this.prisma.pcbOrder.findMany({
        where: {
          user: {
            email: email,
          },
        },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: true,
        },
      }),
      this.prisma.pcbOrder.count({
        where: {
          user: {
            email: email,
          },
        },
      }),
    ]);

    return {
      success: true,
      message: `Lấy danh sách đơn hàng của user ${email} thành công`,
      data: {
        data: orders.map(order => PcbOrderResponseDto.fromPrisma(order)), // Sửa: dùng static method
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findByUserId(userId: number, query: PcbOrderQueryDto) {
    const { page = 1, limit = 10 } = query;
    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      this.prisma.pcbOrder.findMany({
        where: { userId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: true,
        },
      }),
      this.prisma.pcbOrder.count({ where: { userId } }),
    ]);

    return {
      success: true,
      message: `Lấy danh sách đơn hàng của user ID ${userId} thành công`,
      data: {
        data: orders.map(order => PcbOrderResponseDto.fromPrisma(order)), // Sửa: dùng static method
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async updateStatus(id: number, status: PcbOrderStatus, notes?: string) {
    const existing = await this.prisma.pcbOrder.findUnique({ where: { id } });

    if (!existing) {
      throw new NotFoundException(`Không tìm thấy đơn hàng PCB với ID ${id}`);
    }

    const updateData: Prisma.PcbOrderUpdateInput = { status };
    if (notes) {
      const timestamp = new Date().toISOString();
      const newNotes = existing.notes 
        ? `${existing.notes}\n[${timestamp}] ${notes}`
        : `[${timestamp}] ${notes}`;
      updateData.notes = newNotes;
    }

    const updated = await this.prisma.pcbOrder.update({
      where: { id },
      data: updateData,
      include: {
        user: true,
      },
    });

    return {
      success: true,
      message: `Cập nhật trạng thái đơn hàng thành ${status}`,
      data: PcbOrderResponseDto.fromPrisma(updated), // Sửa: dùng static method
    };
  }

  async updatePaymentStatus(id: number, paymentStatus: PcbPaymentStatus) {
    const existing = await this.prisma.pcbOrder.findUnique({ where: { id } });

    if (!existing) {
      throw new NotFoundException(`Không tìm thấy đơn hàng PCB với ID ${id}`);
    }

    const updated = await this.prisma.pcbOrder.update({
      where: { id },
      data: { paymentStatus },
      include: {
        user: true,
      },
    });

    return {
      success: true,
      message: `Cập nhật trạng thái thanh toán thành ${paymentStatus}`,
      data: PcbOrderResponseDto.fromPrisma(updated), // Sửa: dùng static method
    };
  }

  async remove(id: number) {
    const existing = await this.prisma.pcbOrder.findUnique({ where: { id } });

    if (!existing) {
      throw new NotFoundException(`Không tìm thấy đơn hàng PCB với ID ${id}`);
    }

    // Chỉ cho phép xóa đơn hàng ở trạng thái NEW hoặc CANCELLED
    if (existing.status !== PcbOrderStatus.NEW && existing.status !== PcbOrderStatus.CANCELLED) {
      throw new BadRequestException('Chỉ có thể xóa đơn hàng ở trạng thái NEW hoặc CANCELLED');
    }

    await this.prisma.pcbOrder.delete({ where: { id } });

    return {
      success: true,
      message: 'Xóa đơn hàng PCB thành công',
    };
  }

  async getDashboardStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);

    const [
      totalOrders,
      todayOrders,
      thisMonthOrders,
      pendingOrders,
      inProductionOrders,
      completedOrders,
      totalRevenue,
      todayRevenue,
      thisMonthRevenue,
    ] = await Promise.all([
      this.prisma.pcbOrder.count(),
      this.prisma.pcbOrder.count({ where: { createdAt: { gte: today, lt: tomorrow } } }),
      this.prisma.pcbOrder.count({ where: { createdAt: { gte: thisMonth, lt: nextMonth } } }),
      this.prisma.pcbOrder.count({ where: { status: PcbOrderStatus.NEW } }),
      this.prisma.pcbOrder.count({ where: { status: PcbOrderStatus.IN_PRODUCTION } }),
      this.prisma.pcbOrder.count({ where: { status: PcbOrderStatus.COMPLETED } }),
      this.prisma.pcbOrder.aggregate({
        where: { status: PcbOrderStatus.COMPLETED },
        _sum: { finalTotal: true },
      }),
      this.prisma.pcbOrder.aggregate({
        where: { status: PcbOrderStatus.COMPLETED, createdAt: { gte: today, lt: tomorrow } },
        _sum: { finalTotal: true },
      }),
      this.prisma.pcbOrder.aggregate({
        where: { status: PcbOrderStatus.COMPLETED, createdAt: { gte: thisMonth, lt: nextMonth } },
        _sum: { finalTotal: true },
      }),
    ]);

    return {
      success: true,
      message: 'Lấy thống kê dashboard thành công',
      data: {
        orders: {
          total: totalOrders,
          today: todayOrders,
          thisMonth: thisMonthOrders,
          pending: pendingOrders,
          inProduction: inProductionOrders,
          completed: completedOrders,
        },
        revenue: {
          total: totalRevenue._sum.finalTotal || 0,
          today: todayRevenue._sum.finalTotal || 0,
          thisMonth: thisMonthRevenue._sum.finalTotal || 0,
        },
        summary: {
          averageOrderValue: totalOrders > 0 ? (totalRevenue._sum.finalTotal || 0) / totalOrders : 0,
          completionRate: totalOrders > 0 ? (completedOrders / totalOrders) * 100 : 0,
        },
      },
    };
  }

  async getStatusStatistics() {
    const [byStatus, byPaymentStatus, byType] = await Promise.all([
      this.prisma.pcbOrder.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      this.prisma.pcbOrder.groupBy({
        by: ['paymentStatus'],
        _count: { id: true },
      }),
      this.prisma.pcbOrder.groupBy({
        by: ['pcbOrderType'],
        _count: { id: true },
      }),
    ]);

    return {
      success: true,
      message: 'Thống kê trạng thái thành công',
      data: {
        byStatus,
        byPaymentStatus,
        byType,
      },
    };
  }


  async getUserOrders(userId: number, query: PcbOrderQueryDto) {
    // Kiểm tra user tồn tại
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`Không tìm thấy user với ID ${userId}`);
    }

    const {
      page = 1,
      limit = 10,
      search,
      status,
      paymentStatus,
      pcbOrderType,
      startDate,
      endDate,
    } = query;

    const skip = (page - 1) * limit;

    // Build where clause
    const where: Prisma.PcbOrderWhereInput = {
      userId: userId, // Luôn filter theo userId
    };

    if (status) where.status = status;
    if (paymentStatus) where.paymentStatus = paymentStatus;
    if (pcbOrderType) where.pcbOrderType = pcbOrderType;

    // Date filter
    if (startDate || endDate) {
      where.orderDate = {};
      if (startDate) where.orderDate.gte = new Date(startDate);
      if (endDate) where.orderDate.lte = new Date(endDate);
    }

    // Search trong đơn hàng của user
    if (search) {
      where.OR = [
        { pcbOrderId: { contains: search, mode: 'insensitive' } },
        { notes: { contains: search, mode: 'insensitive' } },
        {
          user: {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          },
        },
      ];
    }

    // Query với include user
    const [orders, total] = await Promise.all([
      this.prisma.pcbOrder.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          user: true,
        },
      }),
      this.prisma.pcbOrder.count({ where }),
    ]);

    // Tính tổng số tiền đã chi tiêu
    const totalSpentResult = await this.prisma.pcbOrder.aggregate({
      where: {
        userId: userId,
        status: PcbOrderStatus.COMPLETED,
      },
      _sum: {
        finalTotal: true,
      },
    });

    const totalSpent = totalSpentResult._sum.finalTotal || 0;

    // Tính số đơn hàng theo trạng thái
    const statusCounts = await this.prisma.pcbOrder.groupBy({
      by: ['status'],
      where: { userId: userId },
      _count: { id: true },
    });

    // Chuyển đổi statusCounts thành object dễ đọc
    const statusStatistics = statusCounts.reduce((acc, item) => {
      acc[item.status] = item._count.id;
      return acc;
    }, {} as Record<string, number>);

    return {
      success: true,
      message: `Lấy danh sách đơn hàng của user ${user.name || user.email} thành công`,
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          avatar: user.avatar,
        },
        orders: orders.map(order => PcbOrderResponseDto.fromPrisma(order)),
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
        statistics: {
          totalOrders: total,
          totalSpent: totalSpent,
          statusCounts: statusStatistics,
          averageOrderValue: total > 0 ? totalSpent / total : 0,
        },
      },
    };
  }
async update(id: number, dto: UpdatePcbOrderDto) {
  // 1. Kiểm tra order tồn tại
  const existingOrder = await this.prisma.pcbOrder.findUnique({
    where: { id },
    include: { user: true },
  });

  if (!existingOrder) {
    throw new NotFoundException(`Không tìm thấy đơn hàng PCB với ID ${id}`);
  }

  // 2. Kiểm tra trạng thái (chỉ cho phép cập nhật báo giá cho đơn NEW/QUOTATION_SENT)
  const allowedStatusesForQuotation: PcbOrderStatus[] = [PcbOrderStatus.NEW, PcbOrderStatus.QUOTATION_SENT];
  const isUpdatingQuotation = dto.unitPrice !== undefined || 
                             dto.fastDelivery !== undefined || 
                             dto.fastDeliveryFee !== undefined;

  // Ép kiểu existingOrder.status sang PcbOrderStatus
  const currentStatus = existingOrder.status as PcbOrderStatus;
  
  if (isUpdatingQuotation && !allowedStatusesForQuotation.includes(currentStatus)) {
    throw new BadRequestException(
      `Không thể cập nhật báo giá cho đơn hàng ở trạng thái ${currentStatus}. ` +
      `Chỉ cho phép cập nhật khi đơn hàng ở trạng thái NEW hoặc QUOTATION_SENT.`
    );
  }

  // 3. Chuẩn bị data update
  const updateData: Prisma.PcbOrderUpdateInput = {};
  let quotationNote = '';

  // 4. Xử lý cập nhật thông tin báo giá
  if (dto.unitPrice !== undefined) {
    if (dto.unitPrice <= 0) {
      throw new BadRequestException('Đơn giá phải lớn hơn 0');
    }
    
    updateData.unitPrice = dto.unitPrice;
    
    // Tính toán lại totalPrice và finalTotal
    const quantity = dto.quantity ?? existingOrder.quantity;
    const newTotalPrice = quantity * dto.unitPrice;
    const fastDelivery = dto.fastDelivery ?? existingOrder.fastDelivery;
    const fastDeliveryFee = dto.fastDeliveryFee ?? existingOrder.fastDeliveryFee;
    const newFinalTotal = newTotalPrice + (fastDelivery ? fastDeliveryFee : 0);
    
    updateData.totalPrice = newTotalPrice;
    updateData.finalTotal = newFinalTotal;
    updateData.quantity = quantity;
    
    // Tạo ghi chú báo giá
    const timestamp = new Date().toLocaleString('vi-VN');
    quotationNote += `\n[BÁO GIÁ - ${timestamp}]\n` +
                    `- Số lượng: ${quantity}\n` +
                    `- Đơn giá: ${dto.unitPrice.toLocaleString('vi-VN')} VND\n` +
                    `- Tổng tiền: ${newTotalPrice.toLocaleString('vi-VN')} VND\n`;
  }

  // 5. Cập nhật thông tin giao hàng nhanh
  if (dto.fastDelivery !== undefined) {
    updateData.fastDelivery = dto.fastDelivery;
    
    // Nếu có unitPrice thì đã tính finalTotal ở trên, nếu không thì tính lại
    if (dto.unitPrice === undefined && dto.fastDeliveryFee === undefined) {
      const currentTotal = existingOrder.totalPrice;
      const currentFastDeliveryFee = existingOrder.fastDeliveryFee;
      const newFinalTotal = dto.fastDelivery ? 
        currentTotal + currentFastDeliveryFee : currentTotal;
      updateData.finalTotal = newFinalTotal;
    }
    
    quotationNote += `- Giao hàng nhanh: ${dto.fastDelivery ? 'Có' : 'Không'}\n`;
  }

  if (dto.fastDeliveryFee !== undefined) {
    if (dto.fastDeliveryFee < 0) {
      throw new BadRequestException('Phí giao hàng nhanh không được âm');
    }
    updateData.fastDeliveryFee = dto.fastDeliveryFee;
    
    // Tính lại finalTotal nếu chưa tính
    if (dto.unitPrice === undefined) {
      const isFastDelivery = dto.fastDelivery ?? existingOrder.fastDelivery;
      const newFinalTotal = isFastDelivery ? 
        existingOrder.totalPrice + dto.fastDeliveryFee : existingOrder.totalPrice;
      updateData.finalTotal = newFinalTotal;
    }
    
    quotationNote += `- Phí giao hàng nhanh: ${dto.fastDeliveryFee.toLocaleString('vi-VN')} VND\n`;
  }

  // 6. Cập nhật các trường khác
  if (dto.quantity !== undefined) {
    if (dto.quantity <= 0) {
      throw new BadRequestException('Số lượng phải lớn hơn 0');
    }
    updateData.quantity = dto.quantity;
    
    // Nếu có unitPrice thì đã tính ở trên, nếu không thì tính lại
    if (dto.unitPrice === undefined) {
      const newTotalPrice = dto.quantity * existingOrder.unitPrice;
      const isFastDelivery = dto.fastDelivery ?? existingOrder.fastDelivery;
      const fastDeliveryFee = dto.fastDeliveryFee ?? existingOrder.fastDeliveryFee;
      const newFinalTotal = newTotalPrice + (isFastDelivery ? fastDeliveryFee : 0);
      
      updateData.totalPrice = newTotalPrice;
      updateData.finalTotal = newFinalTotal;
    }
    
    quotationNote += `- Số lượng mới: ${dto.quantity}\n`;
  }

  // 7. Cập nhật các thông tin kỹ thuật
  if (dto.boardWidth !== undefined) updateData.boardWidth = dto.boardWidth;
  if (dto.boardHeight !== undefined) updateData.boardHeight = dto.boardHeight;
  if (dto.totalArea !== undefined) updateData.totalArea = dto.totalArea;

  // 8. Cập nhật details
  if (dto.pcbDetails !== undefined) updateData.pcbDetails = dto.pcbDetails;
  if (dto.assemblyDetails !== undefined) updateData.assemblyDetails = dto.assemblyDetails;
  if (dto.stencilDetails !== undefined) updateData.stencilDetails = dto.stencilDetails;

  // 9. Cập nhật file
  if (dto.gerberFileUrl !== undefined) updateData.gerberFileUrl = dto.gerberFileUrl;

  // 10. Cập nhật trạng thái và ngày tháng
  if (dto.status !== undefined) {
    // Nếu cập nhật báo giá thì tự động chuyển sang QUOTATION_SENT
    if (isUpdatingQuotation && currentStatus === PcbOrderStatus.NEW) {
      updateData.status = PcbOrderStatus.QUOTATION_SENT;
    } else {
      updateData.status = dto.status;
    }
  } else if (isUpdatingQuotation && currentStatus === PcbOrderStatus.NEW) {
    updateData.status = PcbOrderStatus.QUOTATION_SENT;
  }

  if (dto.paymentStatus !== undefined) updateData.paymentStatus = dto.paymentStatus;
  if (dto.estimatedCompleteDate !== undefined) {
    updateData.estimatedCompleteDate = new Date(dto.estimatedCompleteDate);
  }
  if (dto.actualCompleteDate !== undefined) {
    updateData.actualCompleteDate = new Date(dto.actualCompleteDate);
  }

  // 11. Cập nhật ghi chú
  if (dto.notes !== undefined) {
    updateData.notes = dto.notes;
  } else if (quotationNote) {
    // Thêm ghi chú báo giá vào notes hiện tại
    const currentNotes = existingOrder.notes || '';
    updateData.notes = currentNotes + quotationNote;
  }

  // 12. Cập nhật vào database
  const updatedOrder = await this.prisma.pcbOrder.update({
    where: { id },
    data: updateData,
    include: { user: true },
  });

  // 13. Tính toán lại các giá trị nếu cần (đảm bảo tính nhất quán)
  const recalculatedOrder = await this.recalculateOrderValues(updatedOrder.id);

  return {
    success: true,
    message: 'Cập nhật đơn hàng PCB thành công',
    data: PcbOrderResponseDto.fromPrisma(recalculatedOrder),
  };
}

// Hàm hỗ trợ: Tính toán lại các giá trị để đảm bảo nhất quán
private async recalculateOrderValues(orderId: number) {
  const order = await this.prisma.pcbOrder.findUnique({
    where: { id: orderId },
  });

  if (!order) {
    throw new NotFoundException(`Không tìm thấy đơn hàng với ID ${orderId}`);
  }

  // Tính toán lại totalPrice và finalTotal
  const totalPrice = order.quantity * order.unitPrice;
  const finalTotal = totalPrice + (order.fastDelivery ? order.fastDeliveryFee : 0);

  // Chỉ cập nhật nếu có sự khác biệt
  if (totalPrice !== order.totalPrice || finalTotal !== order.finalTotal) {
    return await this.prisma.pcbOrder.update({
      where: { id: orderId },
      data: {
        totalPrice: totalPrice,
        finalTotal: finalTotal,
      },
      include: { user: true },
    });
  }

  return order;
}

}