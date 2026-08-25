import { randomUUID } from 'crypto';
import { IncomingMessage, ServerResponse } from 'http';
import { Params } from 'nestjs-pino';
import { isDevelopment } from '../config/app-environment';

/** Pretty / verbose HTTP logs only in development; staging + production use JSON. */
const isDev = isDevelopment();

export const pinoLoggerConfig: Params = {
  pinoHttp: {
    level: process.env.LOG_LEVEL || (isDev ? 'debug' : 'info'),
    transport: isDev
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            singleLine: false,
            translateTime: 'SYS:HH:MM:ss.l',
            ignore: 'pid,hostname',
            messageFormat:
              '{req.method} {req.url} {res.statusCode} {responseTime}ms - {msg}',
          },
        }
      : undefined,
    genReqId: (req: IncomingMessage, res: ServerResponse) => {
      const existing = req.headers['x-request-id'];
      const id = existing ? String(existing) : randomUUID();
      res.setHeader('x-request-id', id);
      return id;
    },
    customProps: (req: IncomingMessage) => {
      const user = (req as IncomingMessage & { user?: Record<string, unknown> })
        .user;
      return user?.id || user?.userId ? { userId: user.id ?? user.userId } : {};
    },
    customSuccessMessage: (req, res, responseTime) =>
      `${req.method} ${req.url} -> ${res.statusCode} (${responseTime}ms)`,
    customErrorMessage: (req, res, err) =>
      `${req.method} ${req.url} -> ${res.statusCode} - ${err.message}`,
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    autoLogging: {
      ignore: (req: IncomingMessage) => {
        const url = req.url ?? '';
        return (
          url === '/metrics' || url === '/health' || url.startsWith('/health/')
        );
      },
    },
    serializers: {
      req: (req: IncomingMessage & { id?: string; query?: unknown }) => ({
        id: req.id,
        method: req.method,
        url: req.url,
        ...(isDev
          ? {
              query: req.query,
              remoteAddress: req.socket?.remoteAddress,
              userAgent: req.headers['user-agent'],
            }
          : {}),
      }),
      res: (res: ServerResponse) => ({
        statusCode: res.statusCode,
      }),
    },
    ...(isDev && {
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'body.password',
          'body.otp',
          'body.token',
          'body.refreshToken',
        ],
        remove: true,
      },
    }),
  },
};
