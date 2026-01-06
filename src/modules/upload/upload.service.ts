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
    if (!imageUrl) {
      return;
    }

    try {
      // Trích xuất public_id từ URL Cloudinary
      // URL format: https://res.cloudinary.com/{cloud_name}/image/upload/{public_id}
      const urlParts = imageUrl.split('/');
      const uploadIndex = urlParts.indexOf('upload');

      if (uploadIndex === -1 || uploadIndex === urlParts.length - 1) {
        console.warn('⚠️ Không thể xác định public_id từ URL:', imageUrl);
        return;
      }

      // Lấy phần còn lại của URL sau 'upload/' và loại bỏ extension
      const remainingPath = urlParts.slice(uploadIndex + 1).join('/');
      const publicId = remainingPath.replace(/\.[^.]*$/, ''); // Loại bỏ extension

      if (!publicId) {
        console.warn('⚠️ public_id trống');
        return;
      }

      const result = await cloudinary.uploader.destroy(publicId);

      if (result.result === 'ok') {
        console.log('✅ Xóa file thành công:', publicId);
      } else {
        console.warn('⚠️ Không thể xóa file (có thể đã xóa):', publicId);
      }
    } catch (error) {
      console.error('❌ Lỗi khi xóa ảnh:', error.message);
      // Không throw để không làm gián đoạn việc update
    }
  }
}
