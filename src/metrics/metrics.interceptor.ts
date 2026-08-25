import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable, finalize } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (process.env.METRICS_ENABLED !== 'true') {
      return next.handle();
    }

    if (context.getType() !== 'http') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<Request>();
    const path = request.path ?? request.url ?? '';

    if (path === '/metrics' || path.startsWith('/health')) {
      return next.handle();
    }

    const start = process.hrtime.bigint();

    return next.handle().pipe(
      finalize(() => this.record(request, context, start)),
    );
  }

  private record(
    request: Request,
    context: ExecutionContext,
    start: bigint,
  ) {
    const response = context.switchToHttp().getResponse<Response>();
    const durationSeconds =
      Number(process.hrtime.bigint() - start) / 1_000_000_000;
    const route = this.resolveRoute(request);

    this.metrics.recordHttpRequest(
      request.method,
      route,
      response.statusCode,
      durationSeconds,
    );
  }

  private resolveRoute(request: Request): string {
    if (request.route?.path) {
      return String(request.route.path);
    }

    const url = request.url?.split('?')[0] ?? 'unknown';
    return url
      .replace(
        /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
        ':id',
      )
      .replace(/\/\d+/g, '/:id');
  }
}
