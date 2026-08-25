import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { ControlPanelAuthService } from '../services/control-panel-auth.service';

@Injectable()
export class ControlPanelJwtStrategy extends PassportStrategy(Strategy, 'control-panel-jwt') {
    constructor(
        private readonly authService: ControlPanelAuthService,
        private readonly config: ConfigService,
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKeyProvider: (_req: any, _rawJwtToken: any, done: any) => {
                done(null, config.get<string>('CONTROL_PANEL_JWT_SECRET'));
            },
        });
    }

    async validate(payload: any) {
        if (payload.type !== 'control-panel') {
            throw new UnauthorizedException('Invalid control panel token');
        }

        const user = await this.authService.validateUser(payload.sub);
        if (!user) {
            throw new UnauthorizedException('Invalid or inactive account');
        }

        return { id: user.id, userId: user.userId, email: user.email, fullName: user.fullName };
    }
}
