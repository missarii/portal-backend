import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * JWT guard that does NOT throw when no token is present.
 * req.user is set to null for unauthenticated requests.
 * Use on public endpoints that optionally enhance behaviour for logged-in users.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    return super.canActivate(context);
  }

  handleRequest(_err: any, user: any) {
    // Never throw — return null for missing or invalid tokens
    return user ?? null;
  }
}
