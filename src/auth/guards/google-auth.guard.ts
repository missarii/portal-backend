import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Guard for Google OAuth2 server-side redirect flow (Approach A).
 *
 * Applied to:
 *   GET /auth/google          — triggers the redirect to Google consent page
 *   GET /auth/google/callback — handles the callback from Google
 */
@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {}
