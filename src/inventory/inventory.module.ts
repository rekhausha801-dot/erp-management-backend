import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { SparePartsController } from './spare-parts.controller';
import { SparePartsService } from './spare-parts.service';

@Module({
  controllers: [InventoryController, SparePartsController],
  providers: [InventoryService, SparePartsService],
  exports: [InventoryService, SparePartsService],
})
export class InventoryModule {}
