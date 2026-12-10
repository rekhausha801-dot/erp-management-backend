import { Module } from '@nestjs/common';
import { PrismaModule } from '../../../prisma/prisma.module';
import { WarrantyClaimsController } from './warranty-claims.controller';
import { WarrantyClaimsService } from './warranty-claims.service';

@Module({
  imports: [PrismaModule],
  controllers: [WarrantyClaimsController],
  providers: [WarrantyClaimsService],
  exports: [WarrantyClaimsService],
})
export class WarrantyClaimsModule {}
