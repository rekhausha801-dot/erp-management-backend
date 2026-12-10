import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CompanyId } from '../common/decorators/company-id.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  ConfirmImportDto,
  CreateImportExportJobDto,
  ExportDataDto,
  PreviewImportDto,
  QueryImportExportDto,
  UpdateImportExportJobDto,
} from './dto/import-export.dto';
import { ImportExportService, SUPPORTED_IMPORT_EXPORT_MODULES } from './import-export.service';

@ApiTags('Import / Export')
@ApiBearerAuth()
@Controller('import-export')
export class ImportExportController {
  constructor(private readonly importExportService: ImportExportService) {}

  @Get('dashboard-summary')
  @ApiOperation({ summary: 'Get Import/Export dashboard summary' })
  getDashboardSummary(@CompanyId() companyId: string) {
    return this.importExportService.getDashboardSummary(companyId);
  }

  @Get('modules')
  @ApiOperation({ summary: 'Get supported import/export modules' })
  getModules() {
    return SUPPORTED_IMPORT_EXPORT_MODULES;
  }

  @Get('operations')
  @ApiOperation({ summary: 'List import/export operations' })
  listOperations(
    @CompanyId() companyId: string,
    @Query() query: QueryImportExportDto,
  ) {
    return this.importExportService.listOperations(companyId, query);
  }

  @Get('operations/:id')
  @ApiOperation({ summary: 'Get import/export operation details' })
  getOperation(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.importExportService.getOperation(companyId, id);
  }

  @Get('operations/:id/errors')
  @ApiOperation({ summary: 'Get import/export operation errors' })
  getOperationErrors(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.importExportService.getOperationErrors(companyId, id);
  }

  @Post('import/upload')
  @ApiOperation({ summary: 'Upload and parse import file' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async uploadFile(@UploadedFile() file: any) {
    if (!file) throw new BadRequestException('File is required.');
    const records = this.importExportService.parseUploadedFile(file.originalname, file.buffer);
    return {
      fileName: file.originalname,
      totalRecords: records.length,
      records,
    };
  }

  @Post('import/preview')
  @ApiOperation({ summary: 'Preview and validate import records' })
  previewImport(@CompanyId() companyId: string, @Body() dto: PreviewImportDto) {
    return this.importExportService.previewImport(companyId, dto);
  }

  @Post('import/confirm')
  @ApiOperation({ summary: 'Confirm and execute import' })
  confirmImport(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: ConfirmImportDto,
  ) {
    return this.importExportService.confirmImport(companyId, userId, dto);
  }

  @Post('export')
  @ApiOperation({ summary: 'Export ERP data in CSV, XLSX, PDF, or JSON' })
  async exportData(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') userRole: string,
    @Body() dto: ExportDataDto,
    @Res() res: Response,
  ) {
    const result = await this.importExportService.exportData(companyId, userId, userRole, dto);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    res.send(result.buffer);
  }

  @Get('jobs')
  @ApiOperation({ summary: 'List import/export jobs' })
  listJobs(@CompanyId() companyId: string) {
    return this.importExportService.listJobs(companyId);
  }

  @Post('jobs')
  @ApiOperation({ summary: 'Create import/export job' })
  createJob(
    @CompanyId() companyId: string,
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateImportExportJobDto,
  ) {
    return this.importExportService.createJob(companyId, userId, dto);
  }

  @Patch('jobs/:id')
  @ApiOperation({ summary: 'Update import/export job' })
  updateJob(
    @CompanyId() companyId: string,
    @Param('id') id: string,
    @Body() dto: UpdateImportExportJobDto,
  ) {
    return this.importExportService.updateJob(companyId, id, dto);
  }

  @Delete('jobs/:id')
  @ApiOperation({ summary: 'Delete import/export job' })
  deleteJob(@CompanyId() companyId: string, @Param('id') id: string) {
    return this.importExportService.deleteJob(companyId, id);
  }
}
