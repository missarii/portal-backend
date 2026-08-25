import { Injectable } from '@nestjs/common';
import * as os from 'os';
import { getAppEnvironment } from './common/config/app-environment';

@Injectable()
export class AppService {
  getHello() {
    return {
      message: 'Portal API is running smoothly 🚀',
      timestamp: new Date().toISOString(),
      server: {
        hostname: os.hostname(),
        uptime: process.uptime().toFixed(0) + 's',
      },
      meta: {
        environment: getAppEnvironment(),
      },
    };
  }
}
