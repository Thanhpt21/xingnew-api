// upload.controller.ts
import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Delete,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UploadService } from './upload.service';

@Controller('upload')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post('image')
  @UseInterceptors(FileInterceptor('file'))
  async uploadImage(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    try {
      const url = await this.uploadService.uploadLocalImage(file);
      return {
        success: true,
        url,
        message: 'Image uploaded successfully',
      };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Delete('image')
  async deleteImage(@Query('url') url: string) {
    if (!url) {
      throw new BadRequestException('URL is required');
    }

    await this.uploadService.deleteLocalImage(url);

    return {
      success: true,
      message: 'Image deleted successfully',
    };
  }

}
