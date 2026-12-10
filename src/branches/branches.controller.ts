import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { BranchesService } from './branches.service';

@ApiTags('Branches')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Post()
  @Roles('ADMIN' as any)
  @ApiOperation({ summary: 'Create a new branch for the company' })
  create(@CompanyId() companyId: string, @Body() dto: { code: string; name: string; address?: string; phone?: string; email?: string }) {
    return this.branchesService.create(companyId, dto);
  }

  @Get('summary')
  @ApiOperation({ summary: 'Get branch summary counts for the company' })
  getSummary(@CompanyId() companyId: string) {
    return this.branchesService.getSummary(companyId);
  }

  @Get()
  @ApiOperation({ summary: 'List all branches for the company' })
  findAll(@CompanyId() companyId: string) {
    return this.branchesService.findAll(companyId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get branch details by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.branchesService.findOne(companyId, id);
  }

  @Patch(':id')
  @Roles('ADMIN' as any)
  @ApiOperation({ summary: 'Update branch details or active status' })
  update(@CompanyId() companyId: string, @Param('id') id: string, @Body() dto: { name?: string; address?: string; phone?: string; email?: string; isActive?: boolean }) {
    return this.branchesService.update(companyId, id, dto);
  }

  @Patch(':id/status')
  @Roles('ADMIN' as any)
  @ApiOperation({ summary: 'Activate or deactivate a branch' })
  updateStatus(@CompanyId() companyId: string, @Param('id') id: string, @Body() body: { isActive: boolean }) {
    return this.branchesService.update(companyId, id, { isActive: body.isActive });
  }
}
