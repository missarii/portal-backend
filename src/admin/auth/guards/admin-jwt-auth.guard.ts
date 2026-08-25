import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Admin JWT Authentication Guard
 * Use this guard to protect admin routes that require authentication
 */
@Injectable()
export class AdminJwtAuthGuard extends AuthGuard('admin-jwt') {
    canActivate(context: ExecutionContext) {
        return super.canActivate(context);
    }
}
