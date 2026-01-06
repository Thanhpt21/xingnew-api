import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { MergeCartDto } from './dto/merge-cart.dto';

@Injectable()
export class CartService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async getCartByUser(userId: number) {
    const now = new Date();

    const cart = await this.prisma.cart.findFirst({
      where: { 
        userId: userId,
      },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: {
                  include: {
                    promotionProducts: {
                      include: {
                        promotion: true,
                      },
                    },
                  },
                },
              },
            },
            product: {
              include: {
                promotionProducts: {
                  include: {
                    promotion: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!cart) {
      return null;
    }

    // Duyệt qua các items và lọc promotion hợp lệ
    cart.items = cart.items.map(item => {
      const product = item.variant?.product || item.product;
      
      if (product && product.promotionProducts) {
        const validPromotions = product.promotionProducts.filter(pp => {
          const promo = pp.promotion;
          return promo.status === 'ACTIVE' && promo.startTime <= now && promo.endTime >= now;
        });

        if (validPromotions.length === 0) {
          product.promotionProducts = [];
        } else {
          product.promotionProducts = validPromotions;
        }
      }

      return item;
    });

    return cart;
  }

  async addItemToCart(userId: number, dto: AddCartItemDto) {
    const { productVariantId, productId, quantity } = dto;

    // Validate: cần ít nhất một trong hai
    if (!productVariantId && !productId) {
      throw new BadRequestException('Either productVariantId or productId must be provided');
    }

    // Lấy hoặc tạo giỏ hàng
    let cart = await this.prisma.cart.findUnique({
      where: { userId: userId },
    });
    
    if (!cart) {
      cart = await this.prisma.cart.create({
        data: { userId: userId },
      });
    }

    // CASE 1: Có productVariantId
    if (productVariantId) {
      return await this.handleVariantItem(cart.id, productVariantId, quantity);
    }
    
    // CASE 2: Chỉ có productId
    if (productId) {
      return await this.handleProductItem(cart.id, productId, quantity);
    }
  }

  private async handleVariantItem(cartId: number, productVariantId: number, quantity: number) {
    // 1. Lấy thông tin variant
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: productVariantId },
      include: { product: true },
    });

    if (!variant) {
      throw new NotFoundException('Product variant not found');
    }

    // 2. Tính tồn kho khả dụng
    const availableQty = await this.calculateAvailableStock(productVariantId, null);

    // 3. Lấy item hiện tại trong cart
    const existingItem = await this.prisma.cartItem.findUnique({
      where: {
        cartId_productVariantId: {
          cartId,
          productVariantId,
        },
      },
    });

    // 4. Tính tổng số lượng yêu cầu
    const totalRequested = quantity + (existingItem?.quantity || 0);

    // 5. Kiểm tra tồn kho
    if (totalRequested > availableQty) {
      const maxAddable = Math.max(0, availableQty - (existingItem?.quantity || 0));
      throw new BadRequestException(
        `Insufficient stock. Available: ${availableQty}. You can add up to ${maxAddable} more.`
      );
    }

    // 6. Thêm hoặc cập nhật cart item
    const priceAtAdd = variant.price || variant.product.basePrice;
    const cartItem = await this.prisma.cartItem.upsert({
      where: {
        cartId_productVariantId: {
          cartId,
          productVariantId,
        },
      },
      update: {
        quantity: { increment: quantity },
      },
      create: {
        cartId,
        productVariantId,
        productId: variant.productId,
        quantity,
        priceAtAdd,
      },
    });

    return {
      success: true,
      message: 'Added product to cart successfully',
      data: cartItem,
    };
  }

  private async handleProductItem(cartId: number, productId: number, quantity: number) {
    // 1. Lấy thông tin product và variants
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { variants: true },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // 2. Nếu product có variants, yêu cầu chọn variant
    if (product.variants.length > 0) {
      throw new BadRequestException(
        `This product has variants. Please select a specific variant.`
      );
    }

    // 3. Tính tồn kho (ở product level)
    if (product.stock < quantity) {
      throw new BadRequestException(`Insufficient stock. Available: ${product.stock}`);
    }

    // 4. Lấy item hiện tại trong cart
    const existingItem = await this.prisma.cartItem.findFirst({
      where: {
        cartId,
        productId,
        productVariantId: null,
      },
    });

    // 5. Tính tổng số lượng yêu cầu
    const totalRequested = quantity + (existingItem?.quantity || 0);

    // 6. Kiểm tra tồn kho
    if (totalRequested > product.stock) {
      const maxAddable = Math.max(0, product.stock - (existingItem?.quantity || 0));
      throw new BadRequestException(
        `Insufficient stock. Available: ${product.stock}. You can add up to ${maxAddable} more.`
      );
    }

    // 7. Thêm hoặc cập nhật cart item
    const cartItem = await this.prisma.cartItem.upsert({
      where: existingItem 
        ? { id: existingItem.id }
        : { cartId_productId: { cartId, productId } },
      update: {
        quantity: { increment: quantity },
      },
      create: {
        cartId,
        productId,
        quantity,
        priceAtAdd: product.basePrice,
      },
    });

    return {
      success: true,
      message: 'Added product to cart successfully',
      data: cartItem,
    };
  }

  async updateCartItem(userId: number, itemId: number, dto: UpdateCartItemDto) {
    // 1. Lấy item và cart
    const item = await this.prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: true },
    });

    if (!item || item.cart.userId !== userId) {
      throw new NotFoundException('Item not found in your cart');
    }

    // 2. Nếu cập nhật quantity
    if (dto.quantity !== undefined && dto.quantity >= 0) {
      // Kiểm tra tồn kho
      let availableQty: number;
      
      if (item.productVariantId) {
        availableQty = await this.calculateAvailableStock(item.productVariantId, null);
      } else if (item.productId) {
        const product = await this.prisma.product.findUnique({
          where: { id: item.productId },
        });
        if (!product) {
          throw new NotFoundException('Product not found');
        }
        availableQty = product.stock;
      } else {
        throw new BadRequestException('Item has no product reference');
      }

      if (dto.quantity > availableQty) {
        throw new BadRequestException(
          `Requested quantity exceeds available stock (${availableQty})`
        );
      }
    }

    // 3. Cập nhật item
    const updatedItem = await this.prisma.cartItem.update({
      where: { id: itemId },
      data: dto,
    });

    return {
      success: true,
      message: 'Item updated successfully',
      data: updatedItem,
    };
  }

  async removeCartItem(userId: number, itemId: number) {
    const item = await this.prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: true },
    });

    if (!item || item.cart.userId !== userId) {
      throw new NotFoundException('Item not found in your cart');
    }

    await this.prisma.cartItem.delete({
      where: { id: itemId },
    });

    return { 
      success: true, 
      message: 'Item removed from cart successfully' 
    };
  }

async mergeClientCart(userId: number, dto: MergeCartDto) {
  // Tìm hoặc tạo giỏ hàng
  let cart = await this.prisma.cart.findUnique({ 
    where: { userId } 
  });

  if (!cart) {
    cart = await this.prisma.cart.create({
      data: { userId },
    });
  }

  // Xử lý từng item trong giỏ hàng client
  for (const clientItem of dto.items) {
    const { productVariantId, productId, quantity } = clientItem;

    // Validate: cần ít nhất một trong hai
    if (!productVariantId && !productId) {
      continue; // Bỏ qua item không hợp lệ
    }

    // Kiểm tra nếu cả hai đều có giá trị, ưu tiên productVariantId
    if (productVariantId) {
      await this.mergeVariantItem(cart.id, productVariantId, quantity);
    } else if (productId) {
      await this.mergeProductItem(cart.id, productId, quantity);
    }
  }

  return { 
    success: true, 
    message: 'Cart merged successfully' 
  };
}

private async mergeVariantItem(cartId: number, productVariantId: any, quantity: number) {
  try {
    // Chuyển đổi thành number và kiểm tra
    const variantId = Number(productVariantId);
    if (isNaN(variantId) || variantId <= 0) {
      console.log(`Invalid productVariantId: ${productVariantId}`);
      return;
    }

    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });

    if (!variant) {
      console.log(`Variant not found: ${variantId}`);
      return;
    }

    // Tính tồn kho khả dụng
    const availableQty = await this.calculateAvailableStock(variantId, null);

    // Lấy item hiện tại
    const existingItem = await this.prisma.cartItem.findUnique({
      where: {
        cartId_productVariantId: {
          cartId,
          productVariantId: variantId,
        },
      },
    });

    const currentQty = existingItem?.quantity || 0;
    let newQty = currentQty + quantity;

    // Điều chỉnh nếu vượt quá tồn kho
    if (newQty > availableQty) {
      const maxAddable = Math.max(0, availableQty - currentQty);
      if (maxAddable > 0) {
        newQty = currentQty + maxAddable;
      } else {
        console.log(`Insufficient stock for variant ${variantId}: available ${availableQty}, requested ${newQty}`);
        return;
      }
    }

    const priceAtAdd = variant.price || variant.product.basePrice;

    await this.prisma.cartItem.upsert({
      where: {
        cartId_productVariantId: {
          cartId,
          productVariantId: variantId,
        },
      },
      update: { 
        quantity: newQty,
        priceAtAdd: priceAtAdd, // Cập nhật giá nếu có thay đổi
      },
      create: {
        cartId,
        productVariantId: variantId,
        productId: variant.productId,
        quantity: newQty,
        priceAtAdd,
      },
    });

    console.log(`Merged variant ${variantId} with quantity ${newQty}`);
  } catch (error) {
    console.error(`Error merging variant ${productVariantId}:`, error.message);
  }
}

private async mergeProductItem(cartId: number, productId: any, quantity: number) {
  try {
    // Chuyển đổi thành number và kiểm tra
    const productIdNum = Number(productId);
    if (isNaN(productIdNum) || productIdNum <= 0) {
      console.log(`Invalid productId: ${productId}`);
      return;
    }

    const product = await this.prisma.product.findUnique({
      where: { id: productIdNum },
    });

    if (!product) {
      console.log(`Product not found: ${productIdNum}`);
      return;
    }

    // Nếu product có variants, bỏ qua
    const variantCount = await this.prisma.productVariant.count({
      where: { productId: productIdNum },
    });

    if (variantCount > 0) {
      console.log(`Product ${productIdNum} has variants, skipping merge`);
      return;
    }

    // Lấy item hiện tại
    const existingItem = await this.prisma.cartItem.findFirst({
      where: {
        cartId,
        productId: productIdNum,
        productVariantId: null,
      },
    });

    const currentQty = existingItem?.quantity || 0;
    let newQty = currentQty + quantity;

    // Kiểm tra tồn kho
    if (newQty > product.stock) {
      const maxAddable = Math.max(0, product.stock - currentQty);
      if (maxAddable > 0) {
        newQty = currentQty + maxAddable;
      } else {
        console.log(`Insufficient stock for product ${productIdNum}: available ${product.stock}, requested ${newQty}`);
        return;
      }
    }

    await this.prisma.cartItem.upsert({
      where: existingItem 
        ? { id: existingItem.id }
        : { cartId_productId: { cartId, productId: productIdNum } },
      update: { 
        quantity: newQty,
        priceAtAdd: product.basePrice, // Cập nhật giá
      },
      create: {
        cartId,
        productId: productIdNum,
        quantity: newQty,
        priceAtAdd: product.basePrice,
      },
    });

    console.log(`Merged product ${productIdNum} with quantity ${newQty}`);
  } catch (error) {
    console.error(`Error merging product ${productId}:`, error.message);
  }
}

  async clearCart(userId: number) {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
    });

    if (!cart) {
      throw new NotFoundException('Cart not found');
    }

    await this.prisma.cartItem.deleteMany({
      where: { cartId: cart.id },
    });

    return { 
      success: true, 
      message: 'Cart cleared successfully' 
    };
  }

  async getCartItemCount(userId: number) {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: { items: true },
    });

    if (!cart) {
      return 0;
    }

    return cart.items.reduce((sum, item) => sum + item.quantity, 0);
  }

  // Helper method: Tính tồn kho khả dụng cho variant
  private async calculateAvailableStock(productVariantId: number, productId: number | null): Promise<number> {
    // 1. Lấy stock của variant
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: productVariantId },
    });

    if (!variant) {
      return 0;
    }

    // 2. Tính số lượng đã đặt trong đơn hàng chưa hủy
    const reservedOrders = await this.prisma.orderItem.aggregate({
      where: {
        productVariantId,
        order: {
          status: { notIn: ['CANCELLED', 'REFUNDED'] },
        },
      },
      _sum: { quantity: true },
    });

    const reservedQty = reservedOrders._sum.quantity ?? 0;

    // 3. Tính tồn kho khả dụng
    return variant.stock - reservedQty;
  }
}