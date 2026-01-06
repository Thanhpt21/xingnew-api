import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from 'prisma/prisma.module';

// Auth & User modules
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RoleModule } from './modules/role/roles.module';
import { PermissionsModule } from './modules/permission/permissions.module';
import { RolePermissionsModule } from './modules/role-permission/role-permissions.module';

// Product modules
import { ProductModule } from './modules/products/product.module';
import { ProductVariantModule } from './modules/product-variants/product-variant.module';
import { ProductAttributesModule } from './modules/product-attributes/product-attributes.module';
import { ProductReviewModule } from './modules/product-review/product-review.module';
import { AttributeModule } from './modules/attributes/attribute.module';
import { AttributeValuesModule } from './modules/attribute-values/attribute-values.module';


// Category & Brand modules
import { CategoryModule } from './modules/category/category.module';
import { BrandModule } from './modules/brand/brand.module';

// Order & Payment modules
import { OrderModule } from './modules/orders/orders.module';
import { PaymentMethodsModule } from './modules/payment-method/payment-methods.module';
import { PaymentsModule } from './modules/payment/payments.module';
import { CartModule } from './modules/cart/cart.module';
import { ShippingAddressModule } from './modules/shipping-address/shipping-address.module';

// Promotion modules
import { PromotionModule } from './modules/promotion/promotion.module';
import { PromotionProductModule } from './modules/promotion-product/promotion-product.module';

// Content modules
import { BlogModule } from './modules/blog/blog.module';
import { ContactModule } from './modules/contact/contact.module';

// Integration & Utility modules
import { GhtkModule } from './modules/ghtk/ghtk.module';
import { ChatModule } from './modules/chat/chat.module';
import { RedisModule } from './core/redis/redis.module';
import { ConfigsModule } from './modules/config/config.module';
import { PcbOrdersModule } from './modules/pcb-orders/pcb-orders.module';
import { UserRoleModule } from './modules/user-role/user-role.module';

@Module({
  imports: [
    // Global config
    ConfigModule.forRoot({
      envFilePath: process.env.NODE_ENV === 'production' ? '.env.prod' : '.env',
      isGlobal: true,
    }),

    // Core modules
    PrismaModule,
    RedisModule,

    // Auth & User
    AuthModule,
    UsersModule,
    RoleModule,
    PermissionsModule,
    RolePermissionsModule,
    UserRoleModule,

    // Products
    ProductModule,
    ProductVariantModule,
    ProductAttributesModule,
    ProductReviewModule,
    AttributeModule,
    AttributeValuesModule,

    // Categories & Brands
    CategoryModule,
    BrandModule,

    // Orders & Payments
    OrderModule,
    PaymentMethodsModule,
    PaymentsModule,
    CartModule,
    ShippingAddressModule,
    PcbOrdersModule,

    // Promotions
    PromotionModule,
    PromotionProductModule,

    // Content
    BlogModule,
    ContactModule,

    // Integrations & Utilities
    GhtkModule,
    ChatModule,
    ConfigsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Uncomment if you need audit logging
    // {
    //   provide: APP_INTERCEPTOR,
    //   useClass: AuditLogInterceptor,
    // },
  ],
})
export class AppModule {}