import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CustomerContactsService } from './customer-contacts.service';
import {
  CreateCustomerContactDto,
  QueryCustomerContactDto,
  UpdateCustomerContactDto,
} from './dto/customer-contact.dto';

@ApiTags('Customer Contacts')
@ApiBearerAuth()
@Controller('customer-contacts')
export class CustomerContactsController {
  constructor(private readonly contactsService: CustomerContactsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get customer contacts dashboard counts' })
  getDashboard(@CompanyId() companyId: string) {
    return this.contactsService.getDashboard(companyId);
  }

  @Get('customer/:customerId')
  @ApiOperation({ summary: 'Get all contact persons for a customer' })
  findByCustomer(
    @CompanyId() companyId: string,
    @Param('customerId') customerId: string,
  ) {
    return this.contactsService.findByCustomer(companyId, customerId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a customer contact person' })
  create(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateCustomerContactDto,
  ) {
    return this.contactsService.create(companyId, userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List customer contact persons' })
  findAll(@CompanyId() companyId: string, @Query() query: QueryCustomerContactDto) {
    return this.contactsService.findAll(companyId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get contact person by ID' })
  findOne(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.contactsService.findOne(companyId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update contact person' })
  update(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerContactDto,
  ) {
    return this.contactsService.update(companyId, id, userId, dto);
  }

  @Patch(':id/set-primary')
  @ApiOperation({ summary: 'Set contact person as primary for customer' })
  setPrimary(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
  ) {
    return this.contactsService.setPrimary(companyId, id, userId);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update contact person status' })
  updateStatus(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body('status') status: string,
  ) {
    return this.contactsService.updateStatus(companyId, id, userId, status);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete contact person' })
  remove(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.contactsService.remove(companyId, id);
  }
}
