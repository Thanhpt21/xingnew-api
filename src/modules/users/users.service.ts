import { Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from 'prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { Prisma } from '@prisma/client';
import { UploadService } from '../upload/upload.service';

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private uploadService: UploadService,
  ) {}

  async createUser(createUserDto: CreateUserDto, file?: Express.Multer.File) {
    // Kiểm tra email đã tồn tại
    const existingUser = await this.prisma.user.findUnique({
      where: { email: createUserDto.email },
    });
    if (existingUser) {
      throw new NotFoundException('Email đã được sử dụng');
    }

    // Mã hóa password trước khi lưu
    const hashedPassword = createUserDto.password
      ? await bcrypt.hash(createUserDto.password, 10)
      : null;

    // Upload file nếu có
    let avatar: string | null = null;
    if (file) {
      avatar = await this.uploadService.uploadLocalImage(file);
    }

    const userData = {
      name: createUserDto.name,
      email: createUserDto.email,
      password: hashedPassword,
      phone: createUserDto.phone,
      gender: createUserDto.gender,
      type_account: createUserDto.type_account || 'normal',
      avatar,
      isActive: createUserDto.isActive ?? true,
    };

    // Tạo người dùng trong cơ sở dữ liệu
    const user = await this.prisma.user.create({
      data: userData,
    });


    return {
      success: true,
      message: 'Tạo người dùng thành công',
      data: new UserResponseDto(user),
    };
  }

  async getUsers(page = 1, limit = 10, search = '', roleId?: number) {
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};

    // Thêm tìm kiếm
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Filter theo role nếu có
    if (roleId) {
      where.userRoles = {
        some: {
          roleId: roleId,
        },
      };
    }

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          userRoles: {
            include: {
              role: true,
            },
          },
          chatConversations: {
            select: { id: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          orders: {
            select: {
              id: true,
              totalAmount: true,
              status: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    // Lấy thống kê
    const userIds = users.map((user) => user.id);

    const [messageCounts, orderCounts] = await Promise.all([
      this.prisma.chatMessage.groupBy({
        by: ['conversationId'],
        where: {
          conversation: {
            userId: { in: userIds },
          },
        },
        _count: { id: true },
      }),

      this.prisma.order.groupBy({
        by: ['userId'],
        where: {
          userId: { in: userIds },
        },
        _count: { id: true },
      }),
    ]);

    // Gộp dữ liệu
    const usersWithStats = users.map((user) => {
      const conversationId =
        user.chatConversations.length > 0
          ? user.chatConversations[0].id
          : null;

      const userMessageCount = messageCounts
        .filter((msg) =>
          user.chatConversations.some((conv) => conv.id === msg.conversationId)
        )
        .reduce((total, msg) => total + msg._count.id, 0);

      const userOrderCount =
        orderCounts.find((order) => order.userId === user.id)?._count.id || 0;

      const totalOrderValue = user.orders.reduce((total, order) => {
        return total + order.totalAmount;
      }, 0);

      const userRoles = user.userRoles.map((ur) => ur.role);

      return {
        ...user,
        conversationId,
        stats: {
          totalMessages: userMessageCount,
          totalOrders: userOrderCount,
          totalOrderValue,
          recentOrdersCount: user.orders.length,
          avgOrderValue:
            user.orders.length > 0
              ? Math.round(totalOrderValue / user.orders.length)
              : 0,
        },
        recentOrders: user.orders.map((order) => ({
          id: order.id,
          totalAmount: order.totalAmount,
          status: order.status,
          createdAt: order.createdAt,
        })),
        roles: userRoles,
        hasRole: user.userRoles.length > 0,
      };
    });

    return {
      success: true,
      message: 'Lấy danh sách người dùng thành công',
      data: {
        data: usersWithStats,
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getAllUsers(search = '', roleId?: number) {
    const where: Prisma.UserWhereInput = {};

    // Thêm tìm kiếm
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Filter theo role nếu có
    if (roleId) {
      where.userRoles = {
        some: {
          roleId: roleId,
        },
      };
    }

    const users = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        userRoles: {
          include: {
            role: true,
          },
        },
      },
    });

    return {
      success: true,
      message: 'Lấy tất cả người dùng thành công',
      data: users.map((user) => new UserResponseDto(user)),
    };
  }

  async getUserById(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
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
        shippingAddresses: true,
        orders: {
          take: 10,
          orderBy: { createdAt: 'desc' },
        },
        chatConversations: {
          take: 5,
          orderBy: { updatedAt: 'desc' },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    return {
      success: true,
      message: 'Lấy thông tin người dùng thành công',
      data: new UserResponseDto(user),
    };
  }

  async updateUser(id: number, updateUserDto: UpdateUserDto, file?: Express.Multer.File) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const data: any = {};

    // Cập nhật thông tin cơ bản
    if (updateUserDto.name !== undefined) data.name = updateUserDto.name;
    if (updateUserDto.email !== undefined) data.email = updateUserDto.email;
    if (updateUserDto.phone !== undefined) data.phone = updateUserDto.phone;
    if (updateUserDto.gender !== undefined) data.gender = updateUserDto.gender;
    if (updateUserDto.isActive !== undefined) data.isActive = updateUserDto.isActive;

    // Cập nhật password nếu có
    if (updateUserDto.password) {
      data.password = await bcrypt.hash(updateUserDto.password, 10);
    }

    // Cập nhật avatar
    if (file) {
      if (user.avatar) {
        await this.uploadService.deleteLocalImage(user.avatar);
      }
      const imageUrl = await this.uploadService.uploadLocalImage(file);
      data.avatar = imageUrl;
    }

    const updatedUser = await this.prisma.user.update({
      where: { id },
      data,
    });



    return {
      success: true,
      message: 'Cập nhật người dùng thành công',
      data: new UserResponseDto(updatedUser),
    };
  }

  async deleteUser(id: number) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    // Xóa avatar nếu có
    if (user.avatar) {
      await this.uploadService.deleteLocalImage(user.avatar);
    }

    // Xóa user (cascade sẽ xóa các relations)
    await this.prisma.user.delete({ where: { id } });

    return {
      success: true,
      message: 'Xóa người dùng thành công',
      data: null,
    };
  }

  async toggleUserChat(userId: number, enabled: boolean) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: { isActive: enabled },
    });

    return {
      success: true,
      message: `Đã ${enabled ? 'kích hoạt' : 'vô hiệu hóa'} người dùng ${user.name}`,
      data: new UserResponseDto(updatedUser),
    };
  }

  async getUserChatStatus(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    return {
      success: true,
      message: 'Lấy trạng thái người dùng thành công',
      data: user,
    };
  }

  async updateUserTag(userId: number, tag: string | null) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: { tag: tag as any },
    });

    return {
      success: true,
      message: tag
        ? `Đã gán tag "${tag}" cho người dùng`
        : 'Đã xóa tag của người dùng',
      data: new UserResponseDto(updatedUser),
    };
  }

  async getUserStats() {
    const [
      totalUsers,
      activeUsers,
      usersWithOrders,
      usersWithChats,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.user.count({
        where: {
          orders: {
            some: {},
          },
        },
      }),
      this.prisma.user.count({
        where: {
          chatConversations: {
            some: {},
          },
        },
      }),
    ]);

    return {
      success: true,
      message: 'Lấy thống kê người dùng thành công',
      data: {
        totalUsers,
        activeUsers,
        inactiveUsers: totalUsers - activeUsers,
        usersWithOrders,
        usersWithChats,
      },
    };
  }

  async searchUsers(keyword: string, limit = 20) {
    const users = await this.prisma.user.findMany({
      where: {
        OR: [
          { name: { contains: keyword, mode: 'insensitive' } },
          { email: { contains: keyword, mode: 'insensitive' } },
          { phone: { contains: keyword, mode: 'insensitive' } },
        ],
      },
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        userRoles: {
          include: {
            role: true,
          },
        },
      },
    });

    return {
      success: true,
      message: 'Tìm kiếm người dùng thành công',
      data: users.map((user) => new UserResponseDto(user)),
    };
  }

  async getUsersByRole(roleName: string) {
    const users = await this.prisma.user.findMany({
      where: {
        userRoles: {
          some: {
            role: {
              name: roleName,
            },
          },
        },
      },
      include: {
        userRoles: {
          include: {
            role: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return {
      success: true,
      message: `Lấy danh sách người dùng với role ${roleName} thành công`,
      data: users.map((user) => new UserResponseDto(user)),
    };
  }
}