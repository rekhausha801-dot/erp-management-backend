import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WorkOrderStatus } from '@prisma/client';
import { CompanyId } from '../../../common/decorators/company-id.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../../common/dto/pagination.dto';
import {
  AssignWorkOrderDto,
  CreateWorkOrderDto,
  RejectWorkOrderDto,
  RequestReworkDto,
  SubmitWorkCompletionDto,
  UpdateWorkProgressDto,
  WorkOrdersService,
} from './work-orders.service';

@ApiTags('Services - Work Orders')
@ApiBearerAuth()
@Controller('services/work-orders')
export class WorkOrdersController {
  constructor(private readonly workOrdersService: WorkOrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Create a work order' })
  create(@CompanyId() companyId: string, @Body() dto: CreateWorkOrderDto) {
    return this.workOrdersService.create(companyId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List work orders' })
  findAll(@CompanyId() companyId: string, @Query() query: PaginationDto) {
    return this.workOrdersService.findAll(companyId, query);
  }

  @Get('employee/my-assigned')
  @ApiOperation({ summary: 'Get logged-in employee assigned work orders' })
  findMyAssignedServices(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.workOrdersService.findMyAssignedServices(companyId, userId);
  }

  @Get('admin/completions/pending')
  @ApiOperation({ summary: 'Get pending work completion verification requests' })
  getPendingCompletions(@CompanyId() companyId: string) {
    return this.workOrdersService.getPendingCompletions(companyId);
  }

  @Get('admin/employee-task-overview')
  @ApiOperation({ summary: 'Get employee-wise task tracking overview for Admin' })
  getEmployeeTaskOverview(@CompanyId() companyId: string) {
    return this.workOrdersService.getEmployeeTaskOverview(companyId);
  }

  @Get('admin/employee/:employeeId/tasks')
  @ApiOperation({ summary: 'Get all work orders assigned to a specific employee' })
  getEmployeeTasks(
    @CompanyId() companyId: string,
    @Param('employeeId') employeeId: string,
  ) {
    return this.workOrdersService.getEmployeeTasks(companyId, employeeId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get work order by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.workOrdersService.findOne(companyId, id);
  }

  @Post(':id/assign')
  @ApiOperation({ summary: 'Assign work order to an employee' })
  assignWork(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: AssignWorkOrderDto,
  ) {
    return this.workOrdersService.assignWork(companyId, id, dto, userId);
  }

  @Post(':id/accept')
  @ApiOperation({ summary: 'Employee accepts assigned work order' })
  acceptWork(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.workOrdersService.acceptWork(companyId, id, userId);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Employee rejects assigned work order' })
  rejectWork(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: RejectWorkOrderDto,
  ) {
    return this.workOrdersService.rejectWork(companyId, id, userId, dto);
  }

  @Post(':id/start')
  @ApiOperation({ summary: 'Employee starts accepted work order' })
  startWork(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.workOrdersService.startWork(companyId, id, userId);
  }

  @Post(':id/progress')
  @ApiOperation({ summary: 'Employee updates work order progress' })
  updateProgress(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateWorkProgressDto,
  ) {
    return this.workOrdersService.updateProgress(companyId, id, userId, dto);
  }

  @Post(':id/submit-completion')
  @ApiOperation({ summary: 'Employee submits 100% completed work for verification' })
  submitCompletion(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: SubmitWorkCompletionDto,
  ) {
    return this.workOrdersService.submitCompletion(companyId, id, userId, dto);
  }

  @Post('completions/:id/approve')
  @ApiOperation({ summary: 'Admin approves work completion' })
  approveCompletion(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.workOrdersService.approveCompletion(companyId, id, userId);
  }

  @Post('completions/:id/request-rework')
  @ApiOperation({ summary: 'Admin requests rework on work completion' })
  requestRework(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: RequestReworkDto,
  ) {
    return this.workOrdersService.requestRework(companyId, id, userId, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update work order status' })
  updateStatus(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body('status') status: WorkOrderStatus,
  ) {
    return this.workOrdersService.updateStatus(companyId, id, status);
  }
}
