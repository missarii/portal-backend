import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Guard for Facebook OAuth2 server-side redirect flow (Approach A).
 *
 * Applied to:
 *   GET /auth/facebook          — triggers the redirect to Facebook consent page
 *   GET /auth/facebook/callback — handles the callback from Facebook
 */
@Injectable()
export class FacebookAuthGuard extends AuthGuard('facebook') {}
