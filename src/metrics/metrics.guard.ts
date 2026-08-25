import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Request } from 'express';

@Injectable()
export class MetricsGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const token = process.env.METRICS_TOKEN;
    if (!token || process.env.METRICS_ENABLED !== 'true') {
      throw new NotFoundException();
    }

    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;

    if (authHeader === `Bearer ${token}`) {
      return true;
    }

    if (request.query.token === token) {
      return true;
    }

    throw new NotFoundException();
  }
}
