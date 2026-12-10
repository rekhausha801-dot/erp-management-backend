import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/interfaces/api-response.interface';
import {
  CreateProductDepartmentMappingDto,
  CreateProductDto,
  CreateProductVariantDto,
} from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@ApiTags('Products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  private getCompanyId(user?: AuthenticatedUser, headerCompanyId?: string): string {
    return user?.companyId || headerCompanyId || 'comp-001';
  }

  @Get('departments')
  @ApiOperation({ summary: 'List registered departments with head names' })
  getDepartments(
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.getDepartments(this.getCompanyId(user, headerCompanyId));
  }

  @Get('brands')
  @ApiOperation({ summary: 'List company brands' })
  getBrands(
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.getBrands(this.getCompanyId(user, headerCompanyId));
  }

  @Post('brands')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.STORE_MANAGER)
  @ApiOperation({ summary: 'Create a new brand' })
  createBrand(
    @Body() body: { name: string; code?: string },
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.createBrand(this.getCompanyId(user, headerCompanyId), body.name, body.code);
  }

  @Get('categories')
  @ApiOperation({ summary: 'List company categories and subcategories' })
  getCategories(
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.getCategories(this.getCompanyId(user, headerCompanyId));
  }

  @Get('barcode/:barcode')
  @ApiOperation({ summary: 'Lookup product or variant by barcode' })
  findByBarcode(
    @Param('barcode') barcode: string,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.findByBarcode(this.getCompanyId(user, headerCompanyId), barcode);
  }

  @Get('department/:departmentId')
  @ApiOperation({ summary: 'Get active products visible to a specific department' })
  getByDepartment(
    @Param('departmentId') departmentId: string,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.getProductsByDepartment(this.getCompanyId(user, headerCompanyId), departmentId);
  }

  @Get()
  @ApiOperation({ summary: 'List products with search, filters, and pagination' })
  findAll(
    @Query('search') search?: string,
    @Query('brandId') brandId?: string,
    @Query('categoryId') categoryId?: string,
    @Query('departmentId') departmentId?: string,
    @Query('status') status?: string,
    @Query('productType') productType?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.findAll(this.getCompanyId(user, headerCompanyId), {
      search,
      brandId,
      categoryId,
      departmentId,
      status,
      productType,
      page,
      limit,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get product details by ID' })
  findOne(
    @Param('id') id: string,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.findOne(this.getCompanyId(user, headerCompanyId), id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.STORE_MANAGER)
  @ApiOperation({ summary: 'Create a new product with variants and department mappings' })
  create(
    @Body() dto: CreateProductDto,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.create(this.getCompanyId(user, headerCompanyId), dto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.STORE_MANAGER)
  @ApiOperation({ summary: 'Update product details' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.update(this.getCompanyId(user, headerCompanyId), id, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Deactivate a product' })
  remove(
    @Param('id') id: string,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.remove(this.getCompanyId(user, headerCompanyId), id);
  }

  @Post(':id/departments')
  @ApiOperation({ summary: 'Add or update department mapping for a product' })
  addDepartmentMapping(
    @Param('id') id: string,
    @Body() dto: CreateProductDepartmentMappingDto,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.addDepartmentMapping(this.getCompanyId(user, headerCompanyId), id, dto);
  }

  @Delete(':id/departments/:mappingId')
  @ApiOperation({ summary: 'Remove department mapping' })
  removeDepartmentMapping(
    @Param('id') id: string,
    @Param('mappingId') mappingId: string,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.removeDepartmentMapping(this.getCompanyId(user, headerCompanyId), id, mappingId);
  }

  @Post(':id/variants')
  @ApiOperation({ summary: 'Add a variant to a product' })
  addVariant(
    @Param('id') id: string,
    @Body() dto: CreateProductVariantDto,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.addVariant(this.getCompanyId(user, headerCompanyId), id, dto);
  }

  @Delete(':id/variants/:variantId')
  @ApiOperation({ summary: 'Remove a product variant' })
  removeVariant(
    @Param('id') id: string,
    @Param('variantId') variantId: string,
    @CurrentUser() user?: AuthenticatedUser,
    @Headers('x-company-id') headerCompanyId?: string,
  ) {
    return this.productsService.removeVariant(this.getCompanyId(user, headerCompanyId), id, variantId);
  }
}
