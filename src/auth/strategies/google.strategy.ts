import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy, VerifyCallback } from 'passport-google-oauth20';

/**
 * Google OAuth2 Passport Strategy — Approach A (server-side redirect).
 *
 * Used by GoogleAuthGuard on:
 *   GET /auth/google          → initiates the redirect to Google consent page
 *   GET /auth/google/callback → Google redirects back here after user approval
 *
 * After validate() returns, Passport attaches the normalized user object
 * to req.user, which the controller then passes to SocialAuthService.handleGoogleCallback().
 */
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor() {
    super({
      // Fallback placeholders allow the server to start without credentials.
      // The redirect flow will fail at runtime with an OAuth error if real
      // credentials are not set — add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.
      clientID: process.env.GOOGLE_CLIENT_ID || 'GOOGLE_CLIENT_ID_NOT_CONFIGURED',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || 'GOOGLE_CLIENT_SECRET_NOT_CONFIGURED',
      callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/auth/google/callback',
      scope: ['email', 'profile'],
    });
  }

  /**
   * Called by Passport after Google verifies the user and returns a profile.
   * We normalize the Google profile to our internal SocialProfile shape.
   */
  async validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ): Promise<void> {
    const { id, displayName, emails, photos } = profile;

    const user = {
      socialId: id,
      email: emails?.[0]?.value ?? null,
      fullName: displayName ?? null,
      profilePictureUrl: photos?.[0]?.value ?? null,
    };

    done(null, user);
  }
}
