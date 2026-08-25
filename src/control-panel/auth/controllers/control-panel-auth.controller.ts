import {
    Controller,
    Post,
    Get,
    Patch,
    Body,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { ControlPanelAuthService } from '../services/control-panel-auth.service';
import { ControlPanelJwtAuthGuard } from '../guards/control-panel-jwt-auth.guard';
import { CpLoginDto } from '../dto/cp-login.dto';
import { CpChangePasswordDto } from '../dto/cp-change-password.dto';

/**
 * POST /control-panel/auth/login         Login and receive JWT
 * GET  /control-panel/auth/me            Get current user profile
 * PATCH /control-panel/auth/password     Change password
 */
@Controller('control-panel/auth')
export class ControlPanelAuthController {
    constructor(private readonly svc: ControlPanelAuthService) {}

    @Post('login')
    @HttpCode(HttpStatus.OK)
    login(@Body() dto: CpLoginDto) {
        return this.svc.login(dto);
    }

    @Get('me')
    @UseGuards(ControlPanelJwtAuthGuard)
    getProfile(@Request() req: any) {
        return this.svc.getProfile(req.user.id);
    }

    @Patch('password')
    @UseGuards(ControlPanelJwtAuthGuard)
    @HttpCode(HttpStatus.OK)
    changePassword(@Request() req: any, @Body() dto: CpChangePasswordDto) {
        return this.svc.changePassword(req.user.id, dto);
    }
}
