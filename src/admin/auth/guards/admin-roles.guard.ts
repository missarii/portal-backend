import {
    Injectable,
    ExecutionContext,
    CanActivate,
    ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminRole } from '@prisma/client';

export const ROLES_KEY = 'roles';

/**
 * Decorator to specify required roles for an endpoint
 */
export const RequireRoles = (...roles: AdminRole[]) => {
    return (target: any, key?: string, descriptor?: PropertyDescriptor) => {
        Reflect.defineMetadata(ROLES_KEY, roles, descriptor?.value ?? target);
    };
};

/**
 * Admin Roles Guard
 * Use this guard to restrict access to specific admin roles
 * Must be used after AdminJwtAuthGuard
 */
@Injectable()
export class AdminRolesGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const requiredRoles = this.reflector.getAllAndOverride<AdminRole[]>(
            ROLES_KEY,
            [context.getHandler(), context.getClass()],
        );

        // If no roles specified, allow access
        if (!requiredRoles || requiredRoles.length === 0) {
            return true;
        }

        const request = context.switchToHttp().getRequest();
        const admin = request.user;

        if (!admin) {
            throw new ForbiddenException('Access denied');
        }

        // SUPER_ADMIN has access to everything
        if (admin.role === 'SUPER_ADMIN') {
            return true;
        }

        // Check if admin has required role
        const hasRole = requiredRoles.includes(admin.role as AdminRole);

        if (!hasRole) {
            throw new ForbiddenException(
                `This action requires one of these roles: ${requiredRoles.join(', ')}`,
            );
        }

        return true;
    }
}
