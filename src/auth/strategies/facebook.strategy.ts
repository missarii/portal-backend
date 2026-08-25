import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy } from 'passport-facebook';

/**
 * Facebook OAuth2 Passport Strategy — Approach A (server-side redirect).
 *
 * Used by FacebookAuthGuard on:
 *   GET /auth/facebook          → initiates the redirect to Facebook consent page
 *   GET /auth/facebook/callback → Facebook redirects back here after user approval
 *
 * After validate() returns, Passport attaches the normalized user object
 * to req.user, which the controller then passes to SocialAuthService.handleFacebookCallback().
 *
 * Note: profileFields must explicitly include 'emails' to receive the user's
 * email address. Facebook may still omit it if the user denied the email permission.
 */
@Injectable()
export class FacebookStrategy extends PassportStrategy(Strategy, 'facebook') {
  constructor() {
    super({
      // Fallback placeholders allow the server to start without credentials.
      // The redirect flow will fail at runtime with an OAuth error if real
      // credentials are not set — add FACEBOOK_APP_ID and FACEBOOK_APP_SECRET to .env.
      clientID: process.env.FACEBOOK_APP_ID || 'FACEBOOK_APP_ID_NOT_CONFIGURED',
      clientSecret: process.env.FACEBOOK_APP_SECRET || 'FACEBOOK_APP_SECRET_NOT_CONFIGURED',
      callbackURL: process.env.FACEBOOK_CALLBACK_URL || 'http://localhost:3000/auth/facebook/callback',
      profileFields: ['id', 'displayName', 'emails', 'photos'],
    });
  }

  /**
   * Called by Passport after Facebook verifies the user and returns a profile.
   * We normalize the Facebook profile to our internal SocialProfile shape.
   */
  async validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: (error: any, user?: any) => void,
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
