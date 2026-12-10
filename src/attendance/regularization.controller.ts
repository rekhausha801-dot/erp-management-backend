import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AttendanceEnhancedService } from './attendance-enhanced.service';

@ApiTags('Regularization')
@ApiBearerAuth()
@Controller('regularization')
export class RegularizationController {
  constructor(private readonly service: AttendanceEnhancedService) {}

  @Get()
  @ApiOperation({ summary: 'List all regularization requests for company' })
  list(@CompanyId() companyId: string) {
    return this.service.listRegularizations(companyId);
  }

  @Get('my-requests')
  @ApiOperation({ summary: 'List current employee regularization requests' })
  myRequests(@CompanyId() companyId: string, @CurrentUser('userId') userId: string) {
    return this.service.listRegularizations(companyId, userId);
  }

  @Post()
  @ApiOperation({ summary: 'Submit a regularization request' })
  create(@CompanyId() companyId: string, @CurrentUser('userId') userId: string, @Body() dto: any) {
    return this.service.createRegularization(companyId, dto.employeeId || userId, dto);
  }

  @Patch(':id/approve')
  @ApiOperation({ summary: 'Approve a regularization request' })
  approve(@CompanyId() companyId: string, @CurrentUser('userId') userId: string, @Param('id') id: string) {
    return this.service.approveRegularization(companyId, id, userId);
  }

  @Patch(':id/reject')
  @ApiOperation({ summary: 'Reject a regularization request' })
  reject(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body('rejectionReason') rejectionReason: string,
  ) {
    return this.service.rejectRegularization(companyId, id, userId, rejectionReason);
  }
}
