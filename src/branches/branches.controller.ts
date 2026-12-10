import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BranchesService } from './branches.service';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  CreateBranchDto,
  UpdateBranchDto,
  UpdateBranchStatusDto,
} from './dto/branch.dto';

@ApiTags('Branches')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Get branch summary counts for the company' })
  getSummary(@CompanyId() companyId: string) {
    return this.branchesService.getSummary(companyId);
  }

  @Get()
  @ApiOperation({ summary: 'List company branches with filters and pagination' })
  findAll(
    @CompanyId() companyId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('location') location?: string,
  ) {
    return this.branchesService.findAll(companyId, {
      page,
      limit,
      search,
      status,
      location,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get branch details by ID' })
  findOne(@Param('id') id: string, @CompanyId() companyId: string) {
    return this.branchesService.findOne(id, companyId);
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Create a branch for the company' })
  create(
    @CompanyId() companyId: string,
    @Body() createBranchDto: CreateBranchDto,
  ) {
    return this.branchesService.create(companyId, createBranchDto);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Update branch details' })
  update(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Body() updateBranchDto: UpdateBranchDto,
  ) {
    return this.branchesService.update(id, companyId, updateBranchDto);
  }

  @Patch(':id/status')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Activate or deactivate a branch' })
  updateStatus(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Body() dto: UpdateBranchStatusDto,
  ) {
    return this.branchesService.updateStatus(id, companyId, dto.isActive);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Soft-delete a branch' })
  remove(@Param('id') id: string, @CompanyId() companyId: string) {
    return this.branchesService.remove(id, companyId);
  }
}
