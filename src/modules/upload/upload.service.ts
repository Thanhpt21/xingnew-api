// upload.service.ts
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { BadRequestException } from '@nestjs/common';

@Injectable()
export class UploadService {
  constructor(private configService: ConfigService) {
    // Cấu hình Cloudinary
    cloudinary.config({
      cloud_name: this.configService.get<string>('CLOUDINARY_CLOUD_NAME'),
      api_key: this.configService.get<string>('CLOUDINARY_API_KEY'),
      api_secret: this.configService.get<string>('CLOUDINARY_API_SECRET'),
    });
  }

  async uploadLocalImage(file: Express.Multer.File): Promise<string> {
    try {
      return await new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: 'xing-ecommerce', // Folder trong Cloudinary
            resource_type: 'auto',
          },
          (error, result) => {
            if (error) {
              reject(new BadRequestException('Không thể tải lên ảnh: ' + error.message));
            } else if (result) {
              resolve(result.secure_url);
            } else {
              reject(new BadRequestException('Không nhận được response từ Cloudinary'));
            }
          },
        );

        // Ghi file buffer vào upload stream
        uploadStream.end(file.buffer);
      });
    } catch (error) {
      throw new BadRequestException('Không thể tải lên ảnh: ' + error.message);
    }
  }

  // Hàm xóa file từ Cloudinary
async deleteLocalImage(imageUrl: string): Promise<void> {
  if (!imageUrl || !imageUrl.includes('cloudinary.com')) {
    return;
  }

  try {
    // Extract public_id từ URL
    const urlParts = imageUrl.split('/');
    const uploadIndex = urlParts.indexOf('upload');
    
    if (uploadIndex === -1 || uploadIndex >= urlParts.length - 1) {
      return;
    }

    // Lấy phần sau 'upload'
    let publicId = urlParts.slice(uploadIndex + 1).join('/');
    
    // Loại bỏ version (v\d+/)
    publicId = publicId.replace(/^v\d+\//, '');
    
    // Loại bỏ extension
    publicId = publicId.replace(/\.[^/.]+$/, '');
    
    if (!publicId) return;

    // Xóa từ Cloudinary
    await cloudinary.uploader.destroy(publicId, { invalidate: true });
    
  } catch (error) {
    // Silent fail - không làm gián đoạn flow chính
    console.error('Cloudinary delete error:', error.message);
  }
}
}
