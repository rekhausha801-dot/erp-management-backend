import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PackageGuard } from './package.guard';

describe('PackageGuard', () => {
  const reflector = new Reflector();
  const guard = new PackageGuard(reflector);

  const mockCtx = (pkg: string) =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => ({ user: { package: pkg } }) }),
    } as any);

  it('allows COMPLETE package to access SALES and SERVICE', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue('SALES');
    expect(guard.canActivate(mockCtx('COMPLETE'))).toBe(true);
  });

  it('blocks SALES package from accessing SERVICE module', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue('SERVICE');
    expect(() => guard.canActivate(mockCtx('SALES'))).toThrow(ForbiddenException);
  });
});
