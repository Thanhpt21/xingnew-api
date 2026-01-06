import { DeliveryMethod, Order, OrderItem, OrderStatus, Payment, PaymentMethod, PaymentStatus, ShippingAddress } from '@prisma/client';

// Định nghĩa kiểu User partial chỉ với các trường cần thiết
export type UserBasicInfo = {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  gender?: string | null;
  avatar?: string | null;
  isActive: boolean;
  type_account: string;
  createdAt: Date;
  updatedAt: Date;
};

export class UserBasicDto {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  gender?: string | null;
  avatar?: string | null;
  isActive: boolean;
  type_account: string;

  constructor(user: UserBasicInfo) {
    this.id = user.id;
    this.name = user.name;
    this.email = user.email;
    this.phone = user.phone;
    this.gender = user.gender;
    this.avatar = user.avatar;
    this.isActive = user.isActive;
    this.type_account = user.type_account;
  }
}

export class PaymentMethodBasicDto {
  id: number;
  code: string;
  name: string;

  constructor(method: PaymentMethod) {
    this.id = method.id;
    this.code = method.code;
    this.name = method.name;
  }
}

export class ShippingAddressBasicDto {
  id: number;
  name: string;
  phone: string;
  address: string;
  note?: string | null;
  province_id: number;
  province: string;
  district_id: number;
  district: string;
  ward_id: number;
  ward: string;
  province_name?: string | null;
  district_name?: string | null;
  ward_name?: string | null;
  is_default: boolean;
  createdAt: Date;
  updatedAt: Date;
  userId?: number | null;

  constructor(address: ShippingAddress) {
    this.id = address.id;
    this.name = address.name;
    this.phone = address.phone;
    this.address = address.address;
    this.note = address.note;
    this.province_id = address.province_id;
    this.province = address.province;
    this.district_id = address.district_id;
    this.district = address.district;
    this.ward_id = address.ward_id;
    this.ward = address.ward;
    this.province_name = address.province_name;
    this.district_name = address.district_name;
    this.ward_name = address.ward_name;
    this.is_default = address.is_default;
    this.createdAt = address.createdAt;
    this.updatedAt = address.updatedAt;
    this.userId = address.userId;
  }
}

export class OrderResponseDto {
  id: number;
  userId: number;
  paymentMethodId?: number | null;
  shippingAddressId?: number | null;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  shippingFee: number;
  deliveryMethod: DeliveryMethod;
  createdAt: Date;
  updatedAt: Date;
  
  // Relations
  items?: OrderItem[];
  payments?: Payment[];
  user?: UserBasicDto;
  paymentMethod?: PaymentMethodBasicDto;
  shippingAddress?: ShippingAddressBasicDto;

  constructor(
    order: Order & {
      items?: OrderItem[];
      payments?: Payment[];
      user?: UserBasicInfo;  // Thay đổi từ User thành UserBasicInfo
      paymentMethod?: PaymentMethod;
      shippingAddress?: ShippingAddress;
    },
  ) {
    this.id = order.id;
    this.userId = order.userId;
    this.paymentMethodId = order.paymentMethodId;
    this.shippingAddressId = order.shippingAddressId;
    this.totalAmount = order.totalAmount;
    this.status = order.status;
    this.paymentStatus = order.paymentStatus;
    this.shippingFee = order.shippingFee;
    this.deliveryMethod = order.deliveryMethod;
    this.createdAt = order.createdAt;
    this.updatedAt = order.updatedAt;
    this.items = order.items || [];
    this.payments = order.payments || [];

    if (order.user) {
      this.user = new UserBasicDto(order.user);
    }

    if (order.paymentMethod) {
      this.paymentMethod = new PaymentMethodBasicDto(order.paymentMethod);
    }

    if (order.shippingAddress) {
      this.shippingAddress = new ShippingAddressBasicDto(order.shippingAddress);
    }
  }
}