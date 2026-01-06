import { Controller, Post, Body, Res, HttpStatus, HttpCode, UseGuards, Req, Get } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import type { Response } from 'express';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/forgot-password.dto';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { AuthGuard } from '@nestjs/passport';
import { PrismaService } from 'prisma/prisma.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService, 
    private readonly prisma: PrismaService
  ) {}

  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return await this.authService.register(dto);
  }

@Post('login')
async login(
  @Body() dto: LoginDto,
  @Res({ passthrough: true }) res: Response
) {
  const { user, access_token, roles, permissions } = await this.authService.login(dto);

  // Set HTTP-only cookie cho token
  res.cookie('access_token', access_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
    sameSite: 'lax',
    path: '/',
  });

  // Set user ID cookie
  res.cookie('userId', user.id.toString(), {
    httpOnly: true, // Bảo mật hơn
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 24 * 7,
    sameSite: 'lax',
    path: '/',
  });

  // Set user info in cookie (for frontend)
  res.cookie('user_info', JSON.stringify({
    id: user.id,
    name: user.name,
    email: user.email,
    avatar: user.avatar || null,
    // KHÔNG đặt roles ở đây vì sẽ lấy từ API
  }), {
    httpOnly: false, // Frontend có thể đọc
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 24 * 7,
    sameSite: 'lax',
    path: '/',
  });

  return { 
    success: true, 
    message: 'Đăng nhập thành công',
    data: {
      user, 
      roles,
      permissions,
      access_token 
    }
  };
}

@Post('logout')
@HttpCode(HttpStatus.OK)
async logout(@Res({ passthrough: true }) res: Response) {
  // Clear tất cả auth-related cookies
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
  };

  res.clearCookie('access_token', cookieOptions);
  res.clearCookie('userId', cookieOptions);
  
  // Clear non-httpOnly cookies
  res.clearCookie('user_info', {
    ...cookieOptions,
    httpOnly: false,
  });

  return { 
    success: true, 
    message: 'Đăng xuất thành công' 
  };
}

@Get('roles')
@UseGuards(JwtAuthGuard)
async getUserRoles(@CurrentUser() user: any) {
  const userRoles = await this.prisma.userRole.findMany({
    where: { userId: user.id },
    include: {
      role: {
        include: {
          rolePermissions: {
            include: {
              permission: true,
            },
          },
        },
      },
    },
  });

  const roles = userRoles.map(ur => ({
    id: ur.role.id,
    name: ur.role.name,
    description: ur.role.description,
    permissions: ur.role.rolePermissions.map(rp => rp.permission.name),
  }));

  return {
    success: true,
    message: 'Lấy danh sách roles thành công',
    data: roles,
  };
}

  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  async changePassword(@Req() req, @Body() dto: ChangePasswordDto) {
    const userId = req.user.id;
    return this.authService.changePassword(userId, dto);
  }

  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

 @Get('current')
@UseGuards(JwtAuthGuard)
async getCurrentUser(@CurrentUser() user: any) {
  const userWithDetails = await this.prisma.user.findUnique({
    where: { id: user.id },
    include: {
      userRoles: {
        include: {
          role: {
            include: {
              rolePermissions: {
                include: {
                  permission: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!userWithDetails) {
    return {
      success: false,
      message: 'Người dùng không tồn tại',
    };
  }

  // Extract roles và permissions
  const roles = userWithDetails.userRoles.map(ur => ur.role.name);
  const permissions = userWithDetails.userRoles.flatMap(ur => 
    ur.role.rolePermissions.map(rp => rp.permission.name)
  );

  // Loại bỏ sensitive information
  const { password, resetToken, resetTokenExpiry, userRoles, ...safeUserData } = userWithDetails;

  return {
    success: true,
    message: 'Lấy thông tin người dùng thành công',
    data: {
      ...safeUserData,
      roles,
      permissions,
    },
  };
}

  @Get('google')
  @UseGuards(AuthGuard('google'))
  async googleAuth() {
    return { message: 'Redirecting to Google...' };
  }

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleAuthRedirect(@Req() req, @Res({ passthrough: true }) res: Response) {
    const { user, access_token, roles } = req.user;

    // Set cookies
    res.cookie('access_token', access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    // Set user info cookie
    res.cookie('user_info', JSON.stringify({
      id: user.id,
      name: user.name,
      email: user.email,
      roles,
      avatar: user.avatar,
    }), {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    return {
      success: true,
      message: 'Đăng nhập Google thành công',
      user,
      roles,
      access_token,
    };
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  async getProfile(@CurrentUser() user: any) {
    const userProfile = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        gender: true,
        avatar: true,
        isActive: true,
        type_account: true,
        tag: true,
        createdAt: true,
        updatedAt: true,
        userRoles: {
          include: {
            role: {
              select: {
                id: true,
                name: true,
                description: true,
              },
            },
          },
        },
        shippingAddresses: {
          where: { is_default: true },
          take: 1,
        },
        _count: {
          select: {
            orders: true,
            chatConversations: true,
            blogs: true,
            ProductReview: true,
            // ✅ Loại bỏ 'carts' vì Cart là one-to-one relationship (Cart?)
          },
        },
      },
    });

    if (!userProfile) {
      return {
        success: false,
        message: 'Không tìm thấy thông tin người dùng',
      };
    }

    const roles = userProfile.userRoles.map(ur => ur.role.name);

    return {
      success: true,
      message: 'Lấy thông tin profile thành công',
      data: {
        ...userProfile,
        roles,
      },
    };
  }

  @Post('refresh')
  @UseGuards(JwtAuthGuard)
  async refreshToken(@CurrentUser() user: any, @Res({ passthrough: true }) res: Response) {
    // Generate new token
    const userFromDb = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!userFromDb) {
      return {
        success: false,
        message: 'Người dùng không tồn tại',
      };
    }

    // Extract roles và permissions
    const roles = userFromDb.userRoles.map(ur => ur.role.name);
    const permissions = userFromDb.userRoles.flatMap(ur => 
      ur.role.rolePermissions.map(rp => rp.permission.name)
    );

    // ✅ Gọi method public từ AuthService để tạo token mới
    const result = await this.authService.login({
      email: userFromDb.email,
      password: '', // Không cần password vì đã authenticated
    } as any);

    // Hoặc nếu có method public generateToken, dùng nó
    // const newToken = await this.authService.generateToken(user.id, user.email, roles);

    // Set new cookie
    res.cookie('access_token', result.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 24 * 7,
      sameSite: 'lax',
      path: '/',
    });

    return {
      success: true,
      message: 'Refresh token thành công',
      data: {
        access_token: result.access_token,
        expires_in: 3600, // 1 hour
        roles,
        permissions,
      },
    };
  }
}