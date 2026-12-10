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

@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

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
  }
}
