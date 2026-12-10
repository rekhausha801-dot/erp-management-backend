import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export type ErpPackageType = 'COMPLETE' | 'SALES' | 'SERVICE';
export const REQUIRE_PACKAGE_KEY = 'require_package';
export const RequirePackage = (pkg: ErpPackageType) => SetMetadata(REQUIRE_PACKAGE_KEY, pkg);

@Injectable()
export class PackageGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<ErpPackageType>(REQUIRE_PACKAGE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required === 'COMPLETE') return true;

    const request = context.switchToHttp().getRequest();
    const companyPkg: ErpPackageType = request.user?.package || request.companyPackage || 'COMPLETE';
    if (companyPkg === 'COMPLETE' || companyPkg === required) {
      return true;
    }
    throw new ForbiddenException(`Module requires ${required} ERP package (current: ${companyPkg})`);
  }
}
