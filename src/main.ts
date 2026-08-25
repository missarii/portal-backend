import 'dotenv/config';
import './instrument';

import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Decimal } from '@prisma/client/runtime/library';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module';
import {
  getAppEnvironment,
  isDevelopment,
} from './common/config/app-environment';

// Serialize Prisma Decimal fields as numbers in all JSON responses
(Decimal.prototype as any).toJSON = function () {
  return this.toNumber();
};

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  app.useLogger(app.get(PinoLogger));

  // Enable global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableCors({
    origin: [
      'http://localhost:3001',
      'http://localhost:3000',
      'http://localhost:3002',
      'http://localhost:3003',
      'https://dev.portal.lk',
      'https://prod.portal.lk',
      'https://portal-staging.portalvps.com',
      'https://portal.lk',
      'https://admin-staging.portalvps.com',
      'https://admin.portal.lk',
      'https://control-staging.portalvps.com',
      'https://control.portal.lk',
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'x-request-id',
      'x-guest-id',
    ],
    exposedHeaders: ['x-request-id'],
    credentials: true,
  });

  // Swagger / OpenAPI — development only (not staging or production)
  if (isDevelopment()) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Portal API')
      .setDescription('OpenAPI for Apidog / Swagger UI (development only)')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api', app, swaggerDocument);
  }

  app.enableShutdownHooks();

  await app.listen(3000);
  Logger.log(
    `Application is running on: http://localhost:3000 (NODE_ENV=${getAppEnvironment()})`,
    'Bootstrap',
  );
  if (isDevelopment()) {
    Logger.log(`Swagger UI: http://localhost:3000/api`, 'Bootstrap');
    Logger.log(
      `OpenAPI JSON (Apidog): http://localhost:3000/api-json`,
      'Bootstrap',
    );
  }
}
bootstrap();
