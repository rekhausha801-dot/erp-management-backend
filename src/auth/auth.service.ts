import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../common/services/mail.service';
import { LoginDto } from './dto/login.dto';
import { EmployeeLoginDto } from './dto/employee-login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { AuthTokens, JwtPayload, LoginResponse } from './interfaces/auth.interface';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
  ) {}

  async getAvailableRoles(roleFilter?: string) {
    const users = await this.prisma.user.findMany({
      where: { isActive: true },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        companies: {
          where: { isActive: true },
          select: { role: true, companyId: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const mapped = users.map((u) => ({
      id: u.id,
      name: `${u.firstName} ${u.lastName}`.trim(),
      email: u.email,
      role: u.companies[0]?.role || 'EMPLOYEE',
    }));

    if (roleFilter?.trim()) {
      const allowedRoles = ['SUPER_ADMIN', 'ADMIN', 'HR', 'ACCOUNTANT', 'SUPERVISOR', 'STORE_MANAGER', 'EMPLOYEE'];
      const target = roleFilter.trim().toUpperCase();
      if (!allowedRoles.includes(target)) {
        throw new BadRequestException('Invalid role');
      }
      return mapped.filter((u) => u.role.toUpperCase() === target);
    }
    return mapped;
  }

  async getMe(userId: string, companyId: string, role: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, firstName: true, lastName: true, isActive: true },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const roleModules: Record<string, string[]> = {
      SUPER_ADMIN: ['super-admin', 'business-overview', 'companies', 'users', 'sales', 'purchase', 'inventory', 'finance', 'hr', 'reports', 'settings'],
      ADMIN: ['dashboard', 'business-overview', 'customers', 'sales', 'crm', 'enquiry', 'quotation', 'orders', 'products', 'inventory', 'purchase', 'finance', 'hr', 'reports', 'settings'],
      SALES_MANAGER: ['sales', 'crm', 'customers', 'invoices', 'payments', 'reports'],
      SALES_EXECUTIVE: ['crm', 'customers', 'invoices', 'proforma', 'tasks'],
      PURCHASE_MANAGER: ['purchase', 'suppliers', 'requisitions', 'orders', 'grn', 'ledger', 'payments', 'returns', 'reports'],
      PURCHASE_EXECUTIVE: ['purchase', 'suppliers', 'requisitions', 'orders', 'grn', 'ledger'],
      INVENTORY_MANAGER: ['inventory', 'products', 'stock', 'reports'],
      STORE_KEEPER: ['inventory', 'stock', 'grn'],
      ACCOUNTANT: ['finance', 'payments', 'receivable', 'payable', 'banking', 'accounting', 'gst', 'reports'],
      HR_MANAGER: ['hr', 'employees', 'attendance', 'shifts', 'payroll', 'recruitment', 'expenses', 'performance', 'tasks', 'reports'],
      HR_EXECUTIVE: ['hr', 'employees', 'attendance', 'recruitment', 'tasks'],
      EMPLOYEE: ['employee-dashboard', 'profile', 'attendance', 'payslips', 'leave', 'expenses', 'tasks', 'performance', 'documents'],
      // Legacy aliases
      HR: ['hr', 'employees', 'attendance', 'leave', 'payroll'],
      SUPERVISOR: ['sales', 'crm', 'enquiry', 'quotation', 'orders', 'customers', 'reports'],
      STORE_MANAGER: ['products', 'inventory', 'purchase', 'suppliers', 'stock'],
    };
    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role,
        companyId,
      },
      allowedModules: roleModules[String(role).toUpperCase()] || [],
    };
  }

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);

    const result = await this.prisma.$transaction(async (tx) => {
      let companyId = dto.companyId;
      let assignedRole: Role = (dto.role as Role) ?? Role.EMPLOYEE;

      if (!companyId && dto.companyName) {
        const existingComp = await tx.company.findFirst({
          where: { name: dto.companyName },
        });
        if (existingComp) {
          companyId = existingComp.id;
        } else {
          const company = await tx.company.create({
            data: {
              name: dto.companyName,
              email: dto.email,
            },
          });
          companyId = company.id;
          if (!dto.role) {
            assignedRole = Role.ADMIN;
          }
        }
      }

      if (!companyId) {
        throw new BadRequestException(
          'Either companyId or companyName must be provided',
        );
      }

      const company = await tx.company.findUnique({ where: { id: companyId } });
      if (!company) {
        throw new NotFoundException('Company not found');
      }

      const user = await tx.user.create({
        data: {
          email: dto.email,
          password: hashedPassword,
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone,
        },
      });

      await tx.userCompany.create({
        data: {
          userId: user.id,
          companyId,
          role: assignedRole,
        },
      });

      return { user, companyId, role: assignedRole };
    });

    const tokens = await this.generateTokens({
      sub: result.user.id,
      email: result.user.email,
      companyId: result.companyId,
      role: result.role,
    });

    await this.saveRefreshToken(result.user.id, tokens.refreshToken);

    return {
      user: {
        id: result.user.id,
        email: result.user.email,
        firstName: result.user.firstName,
        lastName: result.user.lastName,
        companyId: result.companyId,
        role: result.role,
      },
      tokens,
    };
  }

  async superAdminStatus() {
    const count = await this.prisma.userCompany.count({ where: { role: 'SUPER_ADMIN' } });
    return { exists: count > 0 };
  }

  async registerSuperAdmin(dto: { fullName: string; email: string; phone?: string; password: string }) {
    const existingSuperAdmin = await this.prisma.userCompany.count({ where: { role: 'SUPER_ADMIN' } });
    if (existingSuperAdmin > 0) {
      throw new ConflictException('Super Admin account already exists. Registration is disabled.');
    }
    const existingEmail = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (existingEmail) {
      throw new ConflictException('Email is already registered.');
    }
    const parts = (dto.fullName || 'Super Admin').trim().split(/\s+/);
    const firstName = parts[0] || 'Super';
    const lastName = parts.slice(1).join(' ') || 'Admin';
    const hashedPassword = await bcrypt.hash(dto.password, 12);

    await this.prisma.user.create({
      data: {
        email: dto.email.trim().toLowerCase(),
        password: hashedPassword,
        firstName,
        lastName,
        phone: dto.phone,
        isActive: true,
      },
    });
    return { message: 'Super Admin account created successfully.' };
  }

  async demoLogin(email: string, role?: string): Promise<LoginResponse> {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Demo login is disabled in production');
    }
    const user = await this.prisma.user.findUnique({
      where: { email: email?.trim() },
      include: {
        companies: {
          where: { isActive: true },
          include: { company: true },
        },
      },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const activeCompanies = user.companies.filter((uc) => uc.company.isActive);
    if (activeCompanies.length === 0) {
      throw new ForbiddenException('User does not belong to any active company');
    }
    const selected = activeCompanies[0];
    if (role?.trim() && String(selected.role).toUpperCase() !== role.trim().toUpperCase()) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const tokens = await this.generateTokens({
      sub: user.id,
      email: user.email,
      companyId: selected.companyId,
      role: selected.role,
    });
    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: selected.role,
        companyId: selected.companyId,
      },
      tokens,
    };
  }

  async login(dto: LoginDto): Promise<LoginResponse> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: {
        companies: {
          where: { isActive: true },
          include: { company: true },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.password);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const activeCompanies = user.companies.filter((uc) => uc.company.isActive);
    if (activeCompanies.length === 0) {
      throw new ForbiddenException('User does not belong to any active company');
    }

    if (!dto.companyId && activeCompanies.length > 1) {
      return {
        requiresCompanySelection: true,
        companies: activeCompanies.map((uc) => ({
          companyId: uc.companyId,
          companyName: uc.company.name,
          role: uc.role,
        })),
      };
    }

    const selected = dto.companyId
      ? activeCompanies.find((uc) => uc.companyId === dto.companyId)
      : activeCompanies[0];

    if (!selected) {
      throw new ForbiddenException('You do not have access to the selected company');
    }

    if (dto.role?.trim() && String(selected.role).toUpperCase() !== dto.role.trim().toUpperCase()) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const tokens = await this.generateTokens({
      sub: user.id,
      email: user.email,
      companyId: selected.companyId,
      role: selected.role,
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        refreshToken: await bcrypt.hash(tokens.refreshToken, 10),
      },
    });

    return {
      requiresCompanySelection: false,
      user: {
        id: user.id,
        email: user.email,
        loginId: user.loginId,
        firstName: user.firstName,
        lastName: user.lastName,
        companyId: selected.companyId,
        role: selected.role,
        mustChangePassword: user.mustChangePassword,
      },
      tokens,
    };
  }

  /**
   * Dedicated Employee Login with Employee ID / Login ID or Email
   */
  async employeeLogin(dto: EmployeeLoginDto) {
    const search = dto.loginId.trim();

    // Look up by loginId, email, or employeeCode
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { loginId: search },
          { email: { equals: search, mode: 'insensitive' } },
          { employee: { employeeCode: search } },
        ],
      },
      include: {
        employee: true,
        companies: {
          where: { isActive: true },
          include: { company: true },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid Login ID or Password');
    }

    if (user.employee && !user.employee.isActive) {
      throw new UnauthorizedException('Employee account is inactive. Please contact your administrator.');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.password);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid Login ID or Password');
    }

    const activeCompanies = user.companies.filter((uc) => uc.company.isActive);
    const selected = dto.companyId
      ? activeCompanies.find((uc) => uc.companyId === dto.companyId)
      : activeCompanies[0];

    const companyId = selected?.companyId || user.employee?.companyId;
    const role = selected?.role || Role.EMPLOYEE;

    const tokens = await this.generateTokens({
      sub: user.id,
      email: user.email,
      companyId,
      role,
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        refreshToken: await bcrypt.hash(tokens.refreshToken, 10),
      },
    });

    return {
      mustChangePassword: user.mustChangePassword,
      user: {
        id: user.id,
        email: user.email,
        loginId: user.loginId || user.employee?.employeeCode,
        firstName: user.firstName,
        lastName: user.lastName,
        employeeId: user.employee?.id,
        employeeCode: user.employee?.employeeCode,
        companyId,
        role,
        mustChangePassword: user.mustChangePassword,
      },
      tokens,
    };
  }

  /**
   * Mandatory password change on first login or user self-service change password
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User account not found');
    }

    const isMatch = await bcrypt.compare(dto.currentPassword, user.password);
    if (!isMatch) {
      throw new BadRequestException('Current temporary password does not match');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from the temporary password');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 12);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        mustChangePassword: false,
        refreshToken: null,
      },
    });

    return {
      success: true,
      message: 'Password changed successfully. You can now access your ERP workspace.',
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const input = dto.email.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: input, mode: 'insensitive' } },
          { loginId: input },
          { employee: { employeeCode: input } },
        ],
      },
      include: { employee: true },
    });

    // Do not reveal whether an email exists for security
    if (!user || !user.isActive) {
      return {
        message: 'If the account exists, a secure password reset link has been sent to the registered email.',
      };
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 mins

    // Invalidate previous tokens
    await this.prisma.passwordResetToken.deleteMany({
      where: { userId: user.id },
    });

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await this.mailService.sendPasswordResetLink({
      to: user.email,
      employeeName: `${user.firstName} ${user.lastName}`.trim(),
      resetToken: rawToken,
    });

    return {
      message: 'If the account exists, a secure password reset link has been sent to the registered email.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = crypto.createHash('sha256').update(dto.token).digest('hex');

    const resetRecord = await this.prisma.passwordResetToken.findFirst({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    if (!resetRecord || !resetRecord.user) {
      throw new BadRequestException('Password reset link is invalid or has expired.');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 12);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: resetRecord.userId },
        data: {
          password: hashedPassword,
          mustChangePassword: false,
          refreshToken: null,
        },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return { message: 'Password reset successful. You may now log in with your new password.' };
  }

  async logout(userId: string) {
    if (userId) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { refreshToken: null },
      });
    }
    return { message: 'Logged out successfully' };
  }

  async refreshToken(dto: RefreshTokenDto) {
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(dto.refreshToken, {
        secret: this.configService.get<string>('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user || !user.isActive || !user.refreshToken) {
      throw new UnauthorizedException('Access denied');
    }

    const matches = await bcrypt.compare(dto.refreshToken, user.refreshToken);
    if (!matches) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const targetCompanyId = dto.companyId ?? payload.companyId;
    let role = payload.role;

    if (targetCompanyId) {
      const membership = await this.prisma.userCompany.findUnique({
        where: {
          userId_companyId: {
            userId: user.id,
            companyId: targetCompanyId,
          },
        },
      });

      if (!membership || !membership.isActive) {
        throw new ForbiddenException('No access to requested company');
      }
      role = membership.role;
    }

    const tokens = await this.generateTokens({
      sub: user.id,
      email: user.email,
      companyId: targetCompanyId,
      role,
    });

    await this.saveRefreshToken(user.id, tokens.refreshToken);
    return tokens;
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        employee: {
          include: { department: true, designation: true },
        },
        companies: {
          include: { company: true },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const { password, refreshToken, ...safeUser } = user;
    return safeUser;
  }

  private async generateTokens(payload: JwtPayload): Promise<AuthTokens> {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.get<string>('jwt.secret'),
        expiresIn: this.configService.get<string>('jwt.expiresIn') ?? '1d',
      }),
      this.jwtService.signAsync(payload, {
        secret: this.configService.get<string>('jwt.refreshSecret'),
        expiresIn: this.configService.get<string>('jwt.refreshExpiresIn') ?? '7d',
      }),
    ]);

    return { accessToken, refreshToken };
  }

  private async saveRefreshToken(userId: string, refreshToken: string) {
    const hashed = await bcrypt.hash(refreshToken, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshToken: hashed },
    });
  }
}
