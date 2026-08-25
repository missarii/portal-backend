import {
    Controller,
    Post,
    Get,
    Body,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { AdminAuthService } from '../services/admin-auth.service';
import { AdminLoginDto } from '../dto/admin-login.dto';
import { AdminJwtAuthGuard } from '../guards/admin-jwt-auth.guard';

/**
 * Admin Authentication Controller
 * Handles admin login, profile, and logout endpoints
 */
@Controller('admin/auth')
export class AdminAuthController {
    constructor(private readonly adminAuthService: AdminAuthService) { }

    /**
     * Admin login endpoint
     * POST /admin/auth/login
     */
    @Post('login')
    @HttpCode(HttpStatus.OK)
    async login(@Body() dto: AdminLoginDto) {
        return this.adminAuthService.login(dto);
    }

    /**
     * Get current admin profile
     * GET /admin/auth/profile
     */
    @Get('profile')
    @UseGuards(AdminJwtAuthGuard)
    async getProfile(@Request() req: any) {
        return this.adminAuthService.getProfile(req.user.id);
    }

    /**
     * Admin logout endpoint
     * POST /admin/auth/logout
     */
    @Post('logout')
    @UseGuards(AdminJwtAuthGuard)
    @HttpCode(HttpStatus.OK)
    async logout(@Request() req: any) {
        return this.adminAuthService.logout(req.user.id);
    }
}
