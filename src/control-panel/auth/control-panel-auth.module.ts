import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../prisma/prisma.module';
import { ControlPanelAuthService } from './services/control-panel-auth.service';
import { ControlPanelJwtStrategy } from './strategies/control-panel-jwt.strategy';
import { ControlPanelAuthController } from './controllers/control-panel-auth.controller';

@Module({
    imports: [
        PrismaModule,
        ConfigModule,
        PassportModule,
        JwtModule.register({}), // secrets applied per-sign via service
    ],
    controllers: [ControlPanelAuthController],
    providers: [ControlPanelAuthService, ControlPanelJwtStrategy],
    exports: [ControlPanelAuthService],
})
export class ControlPanelAuthModule {}
