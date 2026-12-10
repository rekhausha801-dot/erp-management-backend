import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { DesignationsService } from './designations.service';
import { CreateDesignationDto } from './dto/create-designation.dto';
import { UpdateDesignationDto } from './dto/update-designation.dto';
import { FilterDesignationDto } from './dto/filter-designation.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CompanyId } from '../../common/decorators/company-id.decorator';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Designations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('designations')
export class DesignationsController {
  constructor(private readonly designationsService: DesignationsService) {}

  private resolveCompanyId(companyId: string, req: any): string {
    return (
      companyId ||
      req.headers?.['x-company-id'] ||
      req.user?.companyId ||
      'cmwxii4eo000013qel8pw4p43'
    );
  }

  @Public()
  @Get('summary')
  @ApiOperation({ summary: 'Get designation KPI summary cards data' })
  @ApiResponse({ status: 200, description: 'KPI summary statistics' })
  getSummary(@CompanyId() companyId: string, @Req() req: any) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.designationsService.getSummary(cid);
  }

  @Public()
  @Post()
  @ApiOperation({ summary: 'Create a new designation' })
  @ApiResponse({ status: 201, description: 'Designation created successfully' })
  @ApiResponse({ status: 400, description: 'Validation failed or invalid foreign keys' })
  @ApiResponse({ status: 409, description: 'Duplicate designation in department/branch' })
  create(
    @CompanyId() companyId: string,
    @Req() req: any,
    @Body() createDesignationDto: CreateDesignationDto,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.designationsService.create(cid, createDesignationDto);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Get all designations with pagination and multi-dimensional filters' })
  @ApiResponse({ status: 200, description: 'List of designations with total count' })
  findAll(
    @CompanyId() companyId: string,
    @Req() req: any,
    @Query() query: FilterDesignationDto,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.designationsService.findAll(cid, query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get designation details with assigned employees' })
  @ApiParam({ name: 'id', description: 'Designation ID' })
  @ApiResponse({ status: 200, description: 'Designation details with employees list' })
  @ApiResponse({ status: 404, description: 'Designation not found' })
  findOne(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Req() req: any,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.designationsService.findOne(id, cid);
  }

  @Public()
  @Patch(':id')
  @ApiOperation({ summary: 'Update an existing designation' })
  @ApiParam({ name: 'id', description: 'Designation ID' })
  @ApiResponse({ status: 200, description: 'Designation updated successfully' })
  @ApiResponse({ status: 404, description: 'Designation not found' })
  @ApiResponse({ status: 409, description: 'Duplicate designation name' })
  update(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Req() req: any,
    @Body() updateDesignationDto: UpdateDesignationDto,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.designationsService.update(id, cid, updateDesignationDto);
  }

  @Public()
  @Patch(':id/status')
  @ApiOperation({ summary: 'Activate or deactivate a designation' })
  @ApiParam({ name: 'id', description: 'Designation ID' })
  @ApiResponse({ status: 200, description: 'Status updated successfully' })
  updateStatus(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Req() req: any,
    @Body() updateStatusDto: UpdateStatusDto,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.designationsService.updateStatus(id, cid, updateStatusDto.status);
  }

  @Public()
  @Delete(':id')
  @ApiOperation({ summary: 'Delete or deactivate a designation' })
  @ApiParam({ name: 'id', description: 'Designation ID' })
  @ApiResponse({ status: 200, description: 'Designation deleted successfully' })
  @ApiResponse({ status: 400, description: 'Cannot delete designation with assigned employees' })
  @ApiResponse({ status: 404, description: 'Designation not found' })
  remove(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Req() req: any,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.designationsService.remove(id, cid);
  }
}
