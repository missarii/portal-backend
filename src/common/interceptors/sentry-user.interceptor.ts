import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { Observable } from 'rxjs';

@Injectable()
export class SentryUserInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (!process.env.SENTRY_DSN) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (user) {
      Sentry.setUser({
        id: String(user.id ?? user.userId ?? user.adminId ?? user.partnerId),
        email: user.email,
        username: user.mobile ?? user.fullName ?? user.partnerId,
      });

      if (user.role) {
        Sentry.setTag('user.role', user.role);
      } else if (user.type) {
        Sentry.setTag('user.role', user.type);
      } else {
        Sentry.setTag('user.role', 'buyer');
      }
    }

    return next.handle();
  }
}
