<<<<<<< HEAD
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  Req,
} from '@nestjs/common';
import { BranchesService } from './branches.service';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { Public } from '../common/decorators/public.decorator';

=======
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
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

<<<<<<< HEAD
  private resolveCompanyId(companyId: string, req: any): string {
    return companyId || req.headers?.['x-company-id'] || 'cmwxii4eo000013qel8pw4p43';
  }

  @Public()
  @Get('summary')
  getSummary(@CompanyId() companyId: string, @Req() req: any) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.branchesService.getSummary(cid);
  }

  @Public()
  @Get()
  findAll(
    @CompanyId() companyId: string,
    @Req() req: any,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('location') location?: string,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.branchesService.findAll(cid, {
      page,
      limit,
      search,
      status,
      location,
    });
  }

  @Public()
  @Get(':id')
  findOne(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Req() req: any,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.branchesService.findOne(id, cid);
  }

  @Public()
  @Post()
  create(
    @CompanyId() companyId: string,
    @Req() req: any,
    @Body() createBranchDto: CreateBranchDto,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.branchesService.create(cid, createBranchDto);
  }

  @Public()
  @Patch(':id')
  update(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Req() req: any,
    @Body() updateBranchDto: UpdateBranchDto,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.branchesService.update(id, cid, updateBranchDto);
  }

  @Public()
  @Delete(':id')
  remove(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Req() req: any,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.branchesService.remove(id, cid);
=======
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
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
  }
}
