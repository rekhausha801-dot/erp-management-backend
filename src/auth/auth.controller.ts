<<<<<<< HEAD
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
=======
import { Body, Get, Controller, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../common/interfaces/api-response.interface';
import { Public } from '../common/decorators/public.decorator';
import { AuthService } from './auth.service';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { EmployeeLoginDto } from './dto/employee-login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a new user (and optionally a company)' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user profile, role, company, and allowed modules' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.userId, user.companyId, user.role);
  }

  @Public()
  @Get('roles')
  @ApiOperation({ summary: 'List active registered users and their roles for login selector' })
  getRoles(@Query('role') role?: string) {
    return this.authService.getAvailableRoles(role);
  }

  @Public()
  @Get('super-admin/status')
  @ApiOperation({ summary: 'Check if initial Super Admin account exists' })
  superAdminStatus() {
    return this.authService.superAdminStatus();
  }

  @Public()
  @Post('super-admin/register')
  @ApiOperation({ summary: 'One-time Super Admin registration' })
  registerSuperAdmin(
    @Body() dto: { fullName: string; email: string; phone?: string; password: string },
  ) {
    return this.authService.registerSuperAdmin(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email, password, and optional companyId' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
<<<<<<< HEAD
  @Post('employee/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Employee login with Login ID/Employee Code and temporary/permanent password' })
  employeeLogin(@Body() dto: EmployeeLoginDto) {
    return this.authService.employeeLogin(dto);
  }

  @Public()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change password on first mandatory login or authenticated profile' })
  changePassword(
    @CurrentUser('userId') currentUserId: string,
    @Body() dto: ChangePasswordDto,
    @Req() req: any,
  ) {
    // Support authenticated bearer token as well as token from header
    const userId = currentUserId || req.user?.id || req.user?.sub;
    return this.authService.changePassword(userId, dto);
=======
  @Post('demo-login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Development-only demo login for seeded accounts' })
  demoLogin(@Body() body: { email: string; role?: string }) {
    return this.authService.demoLogin(body.email, body.role);
>>>>>>> 0a3f15e3e42095abd7311fcc0e5a5422942c3445
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token or switch company' })
  refreshToken(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(dto);
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout and invalidate refresh token' })
  logout(@CurrentUser('userId') userId: string) {
    return this.authService.logout(userId);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset token' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password with token' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Public()
  @Get('me')
  @ApiOperation({ summary: 'Get current authenticated user and employee profile' })
  getMe(@CurrentUser('userId') currentUserId: string, @Req() req: any) {
    const userId = currentUserId || req.user?.id || req.user?.sub;
    return this.authService.getMe(userId);
  }
}
