import { init } from '@sentry/nestjs';
import {
  getAppEnvironment,
  isProduction,
} from './common/config/app-environment';

const dsn = process.env.SENTRY_DSN;

if (dsn) {
  init({
    dsn,
    environment: getAppEnvironment(),
    tracesSampleRate: isProduction() ? 0.1 : 1.0,
  });
}
