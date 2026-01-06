import { Injectable, UnauthorizedException, BadRequestException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { UserResponseDto } from 'src/modules/users/dto/user-response.dto';
import { PrismaService } from 'prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/forgot-password.dto';
import * as jwt from 'jsonwebtoken';
import * as nodemailer from 'nodemailer';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  // Đăng ký
  async register(dto: RegisterDto) {
    // Kiểm tra email đã tồn tại
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existingUser) {
      throw new BadRequestException('Email đã được sử dụng');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        password: hashedPassword,
      },
    });


    const token = await this.signToken(user.id, user.email, []);

    return {
      user: new UserResponseDto(user),
      access_token: token,
    };
  }

  async login(dto: LoginDto) {
  const user = await this.prisma.user.findUnique({
    where: { email: dto.email },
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

  if (!user) {
    throw new BadRequestException('Email hoặc mật khẩu không đúng');
  }
  const roles = user.userRoles.map(ur => ur.role.name);
  const permissions = user.userRoles.flatMap(ur => 
    ur.role.rolePermissions.map(rp => rp.permission.name)
  );

  // Tạo token
  const payload = { 
    sub: user.id, 
    email: user.email,
    roles,
    permissions 
  };
  
  const access_token = await this.jwtService.signAsync(payload);

  // Loại bỏ sensitive info
  const { password, resetToken, resetTokenExpiry, userRoles: _, ...safeUser } = user;

  return {
    user: safeUser,
    access_token,
    roles,
    permissions,
  };
}

  private async signToken(userId: number, email: string, roles: string[]) {
    const payload = { 
      sub: userId, 
      email, 
      roles 
    };
    return this.jwtService.signAsync(payload);
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ 
      where: { id: userId } 
    });
    
    if (!user) {
      throw new NotFoundException('Người dùng không tồn tại');
    }

    if (!user.password) {
      throw new BadRequestException('Người dùng này không có mật khẩu để thay đổi');
    }

    const isMatch = await bcrypt.compare(dto.currentPassword, user.password);
    if (!isMatch) {
      throw new BadRequestException('Mật khẩu hiện tại không chính xác');
    }

    const hashed = await bcrypt.hash(dto.newPassword, 10);
    
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashed },
    });

    return { message: 'Đổi mật khẩu thành công' };
  }

  // Gửi mail reset password
  private async sendResetEmail(email: string, token: string) {
    // Kiểm tra biến môi trường
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS || !process.env.EMAIL_FROM) {
      console.warn('Email configuration missing, skipping email send');
      return;
    }

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    const resetLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${token}`;

    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: email,
      subject: 'Yêu cầu đặt lại mật khẩu',
      html: `
        <h2>Xin chào!</h2>
        <p>Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản của mình.</p>
        <p>Vui lòng nhấn vào liên kết bên dưới để đặt lại mật khẩu (hết hạn sau 15 phút):</p>
        <a href="${resetLink}" style="color: #1e88e5;">Đặt lại mật khẩu</a>
        <p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>
      `,
    });
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng với email này');
    }

    if (!user.password) {
      throw new BadRequestException('Tài khoản này không sử dụng mật khẩu để đăng nhập');
    }

    // Tạo token reset (hết hạn sau 15 phút)
    const secret = process.env.JWT_SECRET || 'default-secret-key-change-in-production';
    const token = jwt.sign({ email: user.email }, secret, {
      expiresIn: '15m',
    });

    // Lưu token vào DB
    await this.prisma.user.update({
      where: { email: user.email },
      data: {
        resetToken: token,
        resetTokenExpiry: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    await this.sendResetEmail(user.email, token);
    
    return {
      message: 'Email đặt lại mật khẩu đã được gửi',
    };
  }

  // RESET PASSWORD
  async resetPassword(dto: ResetPasswordDto) {
    let payload: any;
    const secret = process.env.JWT_SECRET || 'default-secret-key-change-in-production';
    
    try {
      payload = jwt.verify(dto.token, secret);
    } catch (error) {
      throw new BadRequestException('Token không hợp lệ hoặc đã hết hạn');
    }

    const user = await this.prisma.user.findUnique({
      where: { email: payload.email },
    });

    if (!user || user.resetToken !== dto.token) {
      throw new BadRequestException('Token không hợp lệ hoặc đã được sử dụng');
    }

    // Kiểm tra token hết hạn
    if (user.resetTokenExpiry && user.resetTokenExpiry < new Date()) {
      throw new BadRequestException('Token đã hết hạn');
    }

    const hashed = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { email: user.email },
      data: {
        password: hashed,
        resetToken: null,
        resetTokenExpiry: null,
      },
    });

    return { message: 'Đặt lại mật khẩu thành công' };
  }

  // Hàm dùng cho OAuth2 (Google / Facebook)
  async validateOAuthUser(oauthUser: any) {
    const { email, name, photo, provider } = oauthUser;

    // Kiểm tra user có tồn tại chưa
    let user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        userRoles: {
          include: {
            role: true,
          },
        },
      },
    });

    // Nếu chưa có thì tạo mới
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          name: name || email.split('@')[0],
          avatar: photo,
          isActive: true,
          type_account: provider, // 'google' hoặc 'facebook'
        },
        include: {
          userRoles: {
            include: {
              role: true,
            },
          },
        },
      });
    }

    // Lấy danh sách roles
    const roles = user.userRoles.map(ur => ur.role.name);
    
    // Trả về JWT accessToken
    const payload = { 
      sub: user.id, 
      email: user.email, 
      roles 
    };
    const access_token = await this.jwtService.signAsync(payload);

    return { 
      user: new UserResponseDto(user), 
      roles,
      access_token 
    };
  }

  // Validate JWT token và lấy thông tin user
  async validateUser(payload: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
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

    if (!user) {
      return null;
    }

    const roles = user.userRoles.map(ur => ur.role.name);
    const permissions = user.userRoles.flatMap(ur => 
      ur.role.rolePermissions.map(rp => rp.permission.name)
    );

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      roles,
      permissions,
    };
  }
}