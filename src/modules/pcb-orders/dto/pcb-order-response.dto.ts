import { PcbOrder, PcbOrderStatus, PcbPaymentStatus, User } from '@prisma/client';

export class PcbOrderResponseDto {
  id: number;
  pcbOrderId: string;
  pcbOrderType: string;
  orderDate: Date;
  
  // Thông tin user
  userId?: number;
  user?: {
    id: number;
    name: string;
    email: string;
    phone?: string;
    avatar?: string;
  };
  
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  fastDelivery: boolean;
  fastDeliveryFee: number;
  finalTotal: number;
  boardWidth: number;
  boardHeight: number;
  totalArea: number;
  gerberFileName?: string;
  gerberFileSize?: number;
  gerberFileType?: string;
  gerberFileUrl?: string;
  pcbDetails?: any;
  assemblyDetails?: any;
  stencilDetails?: any;
  notes?: string;
  status: PcbOrderStatus;
  paymentStatus: PcbPaymentStatus;
  estimatedCompleteDate?: Date;
  actualCompleteDate?: Date;
  createdAt: Date;
  updatedAt: Date;

  // Static method để xử lý null user từ Prisma
  static fromPrisma(pcbOrder: PcbOrder & { user?: User | null }): PcbOrderResponseDto {
    return new PcbOrderResponseDto({
      ...pcbOrder,
      user: pcbOrder.user ?? undefined, // Chuyển null thành undefined
    });
  }

  constructor(pcbOrder: PcbOrder & { user?: User }) {
    this.id = pcbOrder.id;
    this.pcbOrderId = pcbOrder.pcbOrderId;
    this.pcbOrderType = pcbOrder.pcbOrderType;
    this.orderDate = pcbOrder.orderDate;
    
    // User info
    this.userId = pcbOrder.userId ?? undefined;
    if (pcbOrder.user) {
      this.user = {
        id: pcbOrder.user.id,
        name: pcbOrder.user.name,
        email: pcbOrder.user.email,
        phone: pcbOrder.user.phone ?? undefined,
        avatar: pcbOrder.user.avatar ?? undefined,
      };
    }
    
    this.quantity = pcbOrder.quantity;
    this.unitPrice = pcbOrder.unitPrice;
    this.totalPrice = pcbOrder.totalPrice;
    this.fastDelivery = pcbOrder.fastDelivery;
    this.fastDeliveryFee = pcbOrder.fastDeliveryFee;
    this.finalTotal = pcbOrder.finalTotal;
    this.boardWidth = pcbOrder.boardWidth;
    this.boardHeight = pcbOrder.boardHeight;
    this.totalArea = pcbOrder.totalArea;
    this.gerberFileName = pcbOrder.gerberFileName ?? undefined;
    this.gerberFileSize = pcbOrder.gerberFileSize ?? undefined;
    this.gerberFileType = pcbOrder.gerberFileType ?? undefined;
    this.gerberFileUrl = pcbOrder.gerberFileUrl ?? undefined;
    this.pcbDetails = pcbOrder.pcbDetails ?? undefined;
    this.assemblyDetails = pcbOrder.assemblyDetails ?? undefined;
    this.stencilDetails = pcbOrder.stencilDetails ?? undefined;
    this.notes = pcbOrder.notes ?? undefined;
    this.status = pcbOrder.status;
    this.paymentStatus = pcbOrder.paymentStatus;
    this.estimatedCompleteDate = pcbOrder.estimatedCompleteDate ?? undefined;
    this.actualCompleteDate = pcbOrder.actualCompleteDate ?? undefined;
    this.createdAt = pcbOrder.createdAt;
    this.updatedAt = pcbOrder.updatedAt;
  }
}