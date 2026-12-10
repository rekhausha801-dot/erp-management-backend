import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ServiceStatus } from '@prisma/client';
import { Public } from '../../../common/decorators/public.decorator';
import { CompanyId } from '../../../common/decorators/company-id.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { ServiceRequestsService } from './service-requests.service';

@ApiTags('Services - Requests')
@ApiBearerAuth()
@Controller('services/requests')
export class ServiceRequestsController {
  constructor(
    private readonly serviceRequestsService: ServiceRequestsService,
  ) {}

  private async resolveUserAndCompany(req: any) {
    const prisma = (this.serviceRequestsService as any).prisma;
    const user = req?.user;
    if (user?.userId && user?.companyId) {
      const exists = await prisma.company.findUnique({ where: { id: user.companyId } });
      if (exists) return { userId: user.userId, companyId: exists.id };
    }
    const headerCompanyId = req?.headers?.['x-company-id'];
    if (headerCompanyId) {
      const exists = await prisma.company.findUnique({ where: { id: headerCompanyId } });
      if (exists) return { userId: user?.userId || 'usr-default', companyId: exists.id };
    }
    const firstCompany = await prisma.company.findFirst();
    return {
      userId: user?.userId || 'usr-default',
      companyId: firstCompany?.id || 'comp-default',
    };
  }

  @Public()
  @Get('dashboard/stats')
  @ApiOperation({ summary: 'Get service requests queue dashboard statistics' })
  async getDashboardStats(@CompanyId() companyId: string, @Req() req: any) {
    const resolved = await this.resolveUserAndCompany(req);
    return this.serviceRequestsService.getDashboardStats(companyId || resolved.companyId);
  }

  @Public()
  @Post()
  @ApiOperation({ summary: 'Create a service request' })
  async create(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    return this.serviceRequestsService.create(
      companyId || resolved.companyId,
      dto,
      userId || resolved.userId,
    );
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List service requests with filters and pagination' })
  async findAll(@CompanyId() companyId: string, @Query() query: any, @Req() req: any) {
    const resolved = await this.resolveUserAndCompany(req);
    return this.serviceRequestsService.findAll(companyId || resolved.companyId, query);
  }

  @Public()
  @Get(':id/history')
  @ApiOperation({ summary: 'Get service request status change history' })
  async getHistory(@CompanyId() companyId: string, @Param('id') id: string, @Req() req: any) {
    const resolved = await this.resolveUserAndCompany(req);
    return this.serviceRequestsService.getHistory(companyId || resolved.companyId, id);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get service request by ID' })
  async findOne(@CompanyId() companyId: string, @Param('id') id: string, @Req() req: any) {
    const resolved = await this.resolveUserAndCompany(req);
    return this.serviceRequestsService.findOne(companyId || resolved.companyId, id);
  }

  @Public()
  @Patch(':id')
  @ApiOperation({ summary: 'Update service request' })
  async update(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    return this.serviceRequestsService.update(companyId || resolved.companyId, id, dto);
  }

  @Public()
  @Patch(':id/approve')
  @ApiOperation({ summary: 'Approve service request' })
  async approve(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() body: { comments?: string },
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    return this.serviceRequestsService.approve(
      companyId || resolved.companyId,
      id,
      userId || resolved.userId,
      body?.comments,
    );
  }

  @Public()
  @Patch(':id/reject')
  @ApiOperation({ summary: 'Reject service request' })
  async reject(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() body: { rejectionReason: string },
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    return this.serviceRequestsService.reject(
      companyId || resolved.companyId,
      id,
      body?.rejectionReason,
      userId || resolved.userId,
    );
  }

  @Public()
  @Patch(':id/request-info')
  @ApiOperation({ summary: 'Request more information from customer' })
  async requestMoreInfo(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() body: { message: string },
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    return this.serviceRequestsService.requestMoreInfo(
      companyId || resolved.companyId,
      id,
      body?.message,
      userId || resolved.userId,
    );
  }

  @Public()
  @Patch(':id/status')
  @ApiOperation({ summary: 'Update service request status' })
  async updateStatus(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body('status') status: ServiceStatus,
    @Req() req: any,
  ) {
    const resolved = await this.resolveUserAndCompany(req);
    return this.serviceRequestsService.updateStatus(companyId || resolved.companyId, id, status);
  }
}
