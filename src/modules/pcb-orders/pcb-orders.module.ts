import { Module } from '@nestjs/common';
import { PcbOrdersController } from './pcb-orders.controller';
import { PcbOrdersService } from './pcb-orders.service';
import { PrismaModule } from 'prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [PcbOrdersController],
  providers: [PcbOrdersService],
  exports: [PcbOrdersService],
})
export class PcbOrdersModule {}