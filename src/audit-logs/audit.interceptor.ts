import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { AuditLogStatus } from '@prisma/client';
import { Observable, tap } from 'rxjs';
import { AuditLogsService } from './audit-logs.service';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const method = (req?.method || 'GET').toUpperCase();

    // Only log mutating operations or explicit auth/login
    const url: string = req?.originalUrl || req?.url || '';
    const isLogin = url.includes('/auth/login');
    if (method === 'GET' && !isLogin) {
      return next.handle();
    }
    if (url.includes('/audit-logs')) {
      return next.handle();
    }

    const action = isLogin
      ? 'LOGIN'
      : method === 'POST'
      ? 'CREATE'
      : method === 'PATCH' || method === 'PUT'
      ? 'UPDATE'
      : method === 'DELETE'
      ? 'DELETE'
      : method;

    const segments = url.split('?')[0].split('/').filter(Boolean);
    const moduleName = segments[2] || segments[0] || 'System';
    const companyId = req?.user?.companyId || req?.headers?.['x-company-id'] || 'global';
    const userId = req?.user?.userId || req?.user?.sub;
    const userName = req?.user?.email || req?.user?.name;
    const ipAddress = req?.ip || req?.headers?.['x-forwarded-for']?.toString();
    const userAgent = req?.headers?.['user-agent'];

    return next.handle().pipe(
      tap({
        next: (data) => {
          this.auditLogsService.record({
            companyId,
            userId,
            userName,
            module: moduleName,
            action,
            description: `${action} on ${moduleName}`,
            entityId: data?.id || data?.data?.id,
            newValues: req?.body,
            ipAddress,
            userAgent,
            requestMethod: method,
            requestUrl: url,
            status: AuditLogStatus.SUCCESS,
          });
        },
        error: (err) => {
          const statusCode = err?.status || 500;
          const status =
            statusCode === 401 || statusCode === 403
              ? AuditLogStatus.BLOCKED
              : AuditLogStatus.FAILED;
          this.auditLogsService.record({
            companyId,
            userId,
            userName,
            module: moduleName,
            action: isLogin ? 'FAILED_LOGIN' : statusCode === 403 ? 'ACCESS_DENIED' : action,
            description: `${action} failed on ${moduleName}`,
            newValues: req?.body,
            ipAddress,
            userAgent,
            requestMethod: method,
            requestUrl: url,
            status,
            errorMessage: err?.message,
          });
        },
      }),
    );
  }
}
