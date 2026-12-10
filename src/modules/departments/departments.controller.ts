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
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { QueryDepartmentDto } from './dto/query-department.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CompanyId } from '../../common/decorators/company-id.decorator';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Departments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  private resolveCompanyId(companyId: string, req: any): string {
    return (
      companyId ||
      req.headers?.['x-company-id'] ||
      req.user?.companyId ||
      'cmwxii4eo000013qel8pw4p43'
    );
  }

  @Public()
  @Post()
  @ApiOperation({ summary: 'Create a new department' })
  @ApiResponse({ status: 201, description: 'Department successfully created' })
  @ApiResponse({ status: 400, description: 'Invalid input or relation error' })
  @ApiResponse({ status: 409, description: 'Duplicate department name' })
  create(
    @CompanyId() companyId: string,
    @Req() req: any,
    @Body() createDepartmentDto: CreateDepartmentDto,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.departmentsService.create(cid, createDepartmentDto);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Get all departments with pagination and filters' })
  @ApiResponse({ status: 200, description: 'List of departments with total count' })
  findAll(
    @CompanyId() companyId: string,
    @Req() req: any,
    @Query() query: QueryDepartmentDto,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.departmentsService.findAll(cid, query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get department details by ID' })
  @ApiParam({ name: 'id', description: 'Department ID' })
  @ApiResponse({ status: 200, description: 'Department details with employee list' })
  @ApiResponse({ status: 404, description: 'Department not found' })
  findOne(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Req() req: any,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.departmentsService.findOne(id, cid);
  }

  @Public()
  @Patch(':id')
  @ApiOperation({ summary: 'Update an existing department' })
  @ApiParam({ name: 'id', description: 'Department ID' })
  @ApiResponse({ status: 200, description: 'Department updated successfully' })
  @ApiResponse({ status: 404, description: 'Department not found' })
  @ApiResponse({ status: 409, description: 'Duplicate department name' })
  update(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Req() req: any,
    @Body() updateDepartmentDto: UpdateDepartmentDto,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.departmentsService.update(id, cid, updateDepartmentDto);
  }

  @Public()
  @Delete(':id')
  @ApiOperation({ summary: 'Soft delete a department' })
  @ApiParam({ name: 'id', description: 'Department ID' })
  @ApiResponse({ status: 200, description: 'Department deleted successfully' })
  @ApiResponse({ status: 400, description: 'Cannot delete department with active employees' })
  @ApiResponse({ status: 404, description: 'Department not found' })
  remove(
    @Param('id') id: string,
    @CompanyId() companyId: string,
    @Req() req: any,
  ) {
    const cid = this.resolveCompanyId(companyId, req);
    return this.departmentsService.remove(id, cid);
  }
}
