import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class ControlPanelJwtAuthGuard extends AuthGuard('control-panel-jwt') {}
