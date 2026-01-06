import { Injectable } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { ContactResponseDto } from './dto/contact-response.dto';
import { ContactStatus } from '@prisma/client'; // ✅ Import the enum

@Injectable()
export class ContactService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async create(dto: CreateContactDto) {
    const contact = await this.prisma.contact.create({
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        message: dto.message,
        status: (dto.status || 'PENDING') as ContactStatus, // ✅ Type assertion
      },
    });

    return {
      success: true,
      message: 'Tạo contact thành công',
      data: new ContactResponseDto(contact),
    };
  }

  async getContacts(page = 1, limit = 10, search = '', status?: string) {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { message: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (status) {
      where.status = status as ContactStatus; // ✅ Type assertion
    }

    const [contacts, total] = await this.prisma.$transaction([
      this.prisma.contact.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.contact.count({ where }),
    ]);

    return {
      success: true,
      message: 'Lấy danh sách contact thành công',
      data: {
        data: contacts.map((c) => new ContactResponseDto(c)),
        total,
        page,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  async getAll(search = '', status?: string) {
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { message: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (status) {
      where.status = status as ContactStatus; // ✅ Type assertion
    }

    const contacts = await this.prisma.contact.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    return {
      success: true,
      message: 'Lấy danh sách contact thành công',
      data: contacts.map((c) => new ContactResponseDto(c)),
    };
  }

  async getById(id: number) {
    const contact = await this.prisma.contact.findUnique({ 
      where: { id } 
    });
    
    if (!contact) {
      return { 
        success: false, 
        message: 'Contact không tồn tại' 
      };
    }

    return {
      success: true,
      message: 'Lấy contact thành công',
      data: new ContactResponseDto(contact),
    };
  }

  async update(id: number, dto: UpdateContactDto) {
    const contact = await this.prisma.contact.findUnique({ 
      where: { id } 
    });
    
    if (!contact) {
      return { 
        success: false, 
        message: 'Contact không tồn tại' 
      };
    }

    const updated = await this.prisma.contact.update({
      where: { id },
      data: {
        name: dto.name ?? contact.name,
        email: dto.email ?? contact.email,
        phone: dto.phone ?? contact.phone,
        message: dto.message ?? contact.message,
        status: (dto.status ?? contact.status) as ContactStatus, // ✅ Type assertion
      },
    });

    return {
      success: true,
      message: 'Cập nhật contact thành công',
      data: new ContactResponseDto(updated),
    };
  }

  async delete(id: number) {
    const contact = await this.prisma.contact.findUnique({ 
      where: { id } 
    });
    
    if (!contact) {
      return { 
        success: false, 
        message: 'Contact không tồn tại' 
      };
    }

    await this.prisma.contact.delete({ where: { id } });

    return { 
      success: true, 
      message: 'Xóa contact thành công' 
    };
  }

  async getContactStats() {
    const [
      total,
      pending,
      processing,
      completed,
      failed,
    ] = await Promise.all([
      this.prisma.contact.count(),
      this.prisma.contact.count({ where: { status: ContactStatus.PENDING } }), // ✅ Use enum
      this.prisma.contact.count({ where: { status: ContactStatus.PROCESSING } }),
      this.prisma.contact.count({ where: { status: ContactStatus.COMPLETED } }),
      this.prisma.contact.count({ where: { status: ContactStatus.FAILED } }),
    ]);

    return {
      success: true,
      message: 'Lấy thống kê contact thành công',
      data: {
        total,
        pending,
        processing,
        completed,
        failed,
      },
    };
  }

  async updateStatus(id: number, status: string) {
    const contact = await this.prisma.contact.findUnique({ 
      where: { id } 
    });
    
    if (!contact) {
      return { 
        success: false, 
        message: 'Contact không tồn tại' 
      };
    }

    // Validate status
    const validStatuses: ContactStatus[] = [
      ContactStatus.PENDING,
      ContactStatus.PROCESSING,
      ContactStatus.COMPLETED,
      ContactStatus.FAILED,
    ];
    
    if (!validStatuses.includes(status as ContactStatus)) {
      return {
        success: false,
        message: `Status không hợp lệ. Chỉ chấp nhận: ${validStatuses.join(', ')}`,
      };
    }

    const updated = await this.prisma.contact.update({
      where: { id },
      data: { status: status as ContactStatus }, // ✅ Type assertion
    });

    return {
      success: true,
      message: 'Cập nhật status contact thành công',
      data: new ContactResponseDto(updated),
    };
  }

  async getRecentContacts(limit = 5) {
    const contacts = await this.prisma.contact.findMany({
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
    });

    return {
      success: true,
      message: 'Lấy danh sách contact gần đây thành công',
      data: contacts.map((c) => new ContactResponseDto(c)),
    };
  }
}