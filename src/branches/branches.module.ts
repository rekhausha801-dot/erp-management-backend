import { Module } from '@nestjs/common';
<<<<<<< HEAD
import { BranchesService } from './branches.service';
import { BranchesController } from './branches.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
=======
import { BranchesController } from './branches.controller';
import { BranchesService } from './branches.service';

@Module({
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
  controllers: [BranchesController],
  providers: [BranchesService],
  exports: [BranchesService],
})
export class BranchesModule {}
<<<<<<< HEAD

=======
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
