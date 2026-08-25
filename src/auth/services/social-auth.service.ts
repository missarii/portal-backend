import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { JwtService } from '@nestjs/jwt';
import { AuthMethod, SocialProvider } from '@prisma/client';
import axios from 'axios';
import { OAuth2Client } from 'google-auth-library';
import { createRemoteJWKSet, jwtVerify, JWTPayload } from 'jose';
import { PrismaService } from '../../prisma/prisma.service';
import { UserIdGeneratorService } from './user-id-generator.service';
import { SocialAppleDto } from '../dto/social-apple.dto';
import { SocialFacebookDto } from '../dto/social-facebook.dto';

/**
 * Normalized profile shape passed between internal methods.
 * Both Approach A (Passport callback) and Approach B (token exchange)
 * normalize into this same structure before calling findOrCreateUser.
 */
interface SocialProfile {
  provider: SocialProvider; // 'GOOGLE' | 'FACEBOOK' | 'APPLE'
  socialId: string;
  email?: string | null;
  fullName?: string | null;
  profilePictureUrl?: string | null;
}

/**
 * Shape returned to the controller / client after social login.
 */
export interface SocialAuthResult {
  /** True if this is the first time this social account has been seen */
  isNewUser: boolean;
  /**
   * True if a social provider was added to an existing account via email match.
   * Both providers remain permanently linked — no overwriting.
   */
  wasLinked: boolean;
  /** JWT — same format as password login, accepted by JwtAuthGuard */
  token: string;
  user: {
    id: string;
    email: string | null;
    fullName: string | null;
    profilePictureUrl: string | null;
    authMethod: string;
    emailVerified: boolean;
    /** false for new social users — frontend should prompt to accept terms */
    termsAccepted: boolean;
    /** null for social users who haven't added a phone number yet */
    mobile: string | null;
    mobileVerified: boolean;
  };
}

/**
 * Handles all social authentication flows for buyers.
 *
 * Approach B (token exchange — primary):
 *   googleTokenExchange()   — verifies Google id_token server-side
 *   facebookTokenExchange() — classic Graph access_token OR Limited Login OIDC JWT
 *   appleTokenExchange()    — verifies Apple identityToken via Apple JWKS
 *
 * Approach A (server-side redirect — secondary, delegates from Passport callbacks):
 *   handleGoogleCallback()
 *   handleFacebookCallback()
 *
 * All methods converge on findOrCreateUser() which uses the
 * UserSocialProvider table — allowing a user to have Google, Facebook, AND
 * Apple linked simultaneously without any overwriting.
 */
@Injectable()
export class SocialAuthService {
  private readonly logger = new Logger(SocialAuthService.name);
  private readonly googleClient: OAuth2Client;
  /** Cached JWKS fetcher — Apple rotates keys; jose handles kid lookup. */
  private readonly appleJwks = createRemoteJWKSet(
    new URL('https://appleid.apple.com/auth/keys'),
  );
  /**
   * Cached JWKS for Facebook Limited Login OIDC tokens.
   * Discovery: https://limited.facebook.com/.well-known/openid-configuration/
   */
  private readonly facebookLimitedJwks = createRemoteJWKSet(
    new URL('https://www.facebook.com/.well-known/oauth/openid/jwks/'),
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly userIdGenerator: UserIdGeneratorService,
    @InjectQueue('buyer-account-deletion') private readonly buyerDeletionQueue: Queue,
  ) {
    this.googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Approach B: Token Exchange
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * POST /auth/social/google
   * Frontend sends the Google id_token. We verify it server-side using
   * google-auth-library which validates the signature and audience.
   */
  async googleTokenExchange(idToken: string): Promise<SocialAuthResult> {
    const profile = await this.verifyGoogleIdToken(idToken);
    return this.findOrCreateUser(profile);
  }

  /**
   * POST /auth/social/facebook
   * Accepts classic Graph accessToken and/or Limited Login authenticationToken + nonce.
   * Prefers Limited Login OIDC when authenticationToken is present.
   */
  async facebookTokenExchange(dto: SocialFacebookDto): Promise<SocialAuthResult> {
    if (dto.authenticationToken) {
      if (!dto.nonce) {
        throw new BadRequestException('nonce is required with authenticationToken');
      }
      const profile = await this.verifyFacebookAuthenticationToken(
        dto.authenticationToken,
        dto.nonce,
      );
      return this.findOrCreateUser(profile);
    }

    if (dto.accessToken) {
      const profile = await this.verifyFacebookAccessToken(dto.accessToken);
      return this.findOrCreateUser(profile);
    }

    throw new BadRequestException(
      'Provide accessToken or authenticationToken (with nonce)',
    );
  }

  /**
   * POST /auth/social/apple
   * Mobile sends the Apple identityToken JWT (+ optional email/fullName from
   * the first authorization). We verify the JWT via Apple's JWKS and issue
   * a Portal JWT.
   */
  async appleTokenExchange(dto: SocialAppleDto): Promise<SocialAuthResult> {
    const profile = await this.verifyAppleIdentityToken(dto);
    return this.findOrCreateUser(profile);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Approach A: Server-side Redirect Callbacks
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Called by GET /auth/google/callback after Passport has verified
   * the Google OAuth code and populated req.user via GoogleStrategy.
   */
  async handleGoogleCallback(googleUser: {
    socialId: string;
    email?: string | null;
    fullName?: string | null;
    profilePictureUrl?: string | null;
  }): Promise<SocialAuthResult> {
    return this.findOrCreateUser({ provider: SocialProvider.GOOGLE, ...googleUser });
  }

  /**
   * Called by GET /auth/facebook/callback after Passport has verified
   * the Facebook OAuth code and populated req.user via FacebookStrategy.
   */
  async handleFacebookCallback(facebookUser: {
    socialId: string;
    email?: string | null;
    fullName?: string | null;
    profilePictureUrl?: string | null;
  }): Promise<SocialAuthResult> {
    return this.findOrCreateUser({ provider: SocialProvider.FACEBOOK, ...facebookUser });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Core: Account Find-or-Create with Multi-Provider Linking
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * The single source of truth for social login.
   *
   * Uses the UserSocialProvider table so each provider is stored as a
   * separate row. A user can have both GOOGLE and FACEBOOK linked at the
   * same time — no overwriting ever occurs.
   *
   * Three scenarios:
   *   1. (provider + socialId) row exists  → returning social user, login directly
   *   2. Email matches existing user        → INSERT new UserSocialProvider row, login
   *   3. No match at all                    → CREATE User + UserSocialProvider, login
   *
   * Runs inside a Prisma interactive transaction to prevent race conditions.
   */
  private async findOrCreateUser(profile: SocialProfile): Promise<SocialAuthResult> {
    return this.prisma.$transaction(async (tx) => {
      let isNewUser = false;
      let wasLinked = false;

      // ── Step 1: Look up by (provider, socialId) ──────────────────────────
      // This is the fast path for every returning social user.
      // Uses the @@unique([provider, socialId]) index — no table scan.
      const existingLink = await tx.userSocialProvider.findUnique({
        where: {
          provider_socialId: {
            provider: profile.provider,
            socialId: profile.socialId,
          },
        },
        include: { user: true },
      });

      if (existingLink) {
        const existingUser = existingLink.user;

        // Block deleted / suspended accounts
        if (existingUser.status === 'DELETED' || existingUser.isAnonymized) {
          throw new UnauthorizedException('This account no longer exists');
        }
        if (existingUser.status === 'SUSPENDED') {
          throw new UnauthorizedException('Your account has been suspended. Contact support.');
        }

        // Auto-recover if within the 7-day deletion window
        let accountRecovered = false;
        if (existingUser.status === 'PENDING_DELETION') {
          // Cancel Bull job outside transaction context
          const job = await this.buyerDeletionQueue.getJob(`buyer-deletion-${existingUser.id}`);
          if (job) await job.remove();

          await tx.user.update({
            where: { id: existingUser.id },
            data: { status: 'ACTIVE', pendingDeletionAt: null, scheduledDeletionAt: null },
          });
          await tx.accountDeletionRequest.updateMany({
            where: { userId: existingUser.id, status: 'PENDING_DELETION' },
            data: { status: 'RECOVERED', recoveredAt: new Date() },
          });
          accountRecovered = true;
        }

        await tx.user.update({
          where: { id: existingUser.id },
          data: { lastLoginAt: new Date() },
        });

        const token = this.generateToken(
          existingUser.id,
          existingUser.userId,
          existingUser.mobile ?? '',
        );
        return {
          isNewUser: false,
          wasLinked: false,
          accountRecovered,
          token,
          user: this.formatUser(existingUser),
        };
      }

      // ── Step 2: Email-based account linking ──────────────────────────────
      // Provider not seen before. If the social profile has an email and it
      // matches an existing account, link this provider to that account.
      // We INSERT a new UserSocialProvider row — we do NOT overwrite the
      // user's existing authMethod or socialLoginId, preserving all other
      // linked providers.
      let user: Awaited<ReturnType<typeof tx.user.findUnique>> | null = null;

      if (profile.email) {
        user = await tx.user.findUnique({ where: { email: profile.email } });

        if (user) {
          // Add this provider as a new linked provider for the existing account
          await tx.userSocialProvider.create({
            data: {
              userId: user.id,
              provider: profile.provider,
              socialId: profile.socialId,
            },
          });

          // Opportunistically update profile picture if the account has none
          if (profile.profilePictureUrl && !user.profilePictureUrl) {
            user = await tx.user.update({
              where: { id: user.id },
              data: { profilePictureUrl: profile.profilePictureUrl },
            });
          }

          wasLinked = true;
        }
      }

      // ── Step 3: Create brand new user ────────────────────────────────────
      // No existing account found by socialId or email. Create a fresh user
      // and their first UserSocialProvider row in the same transaction.
      if (!user) {
        const userId = this.userIdGenerator.generateUserId(
          process.env.DEFAULT_COUNTRY_CODE || 'LK',
        );

        user = await tx.user.create({
          data: {
            userId,
            fullName: profile.fullName ?? null,
            email: profile.email ?? null,
            // Social providers that returned an email have already verified it
            emailVerified: !!profile.email,
            mobile: null, // social users have no mobile until they add one
            profilePictureUrl: profile.profilePictureUrl ?? null,
            // authMethod records HOW the account was first created
            authMethod: profile.provider as unknown as AuthMethod,
            status: 'ACTIVE',
            termsAccepted: false, // frontend must prompt terms acceptance for new users
          },
        });

        await tx.userSocialProvider.create({
          data: {
            userId: user.id,
            provider: profile.provider,
            socialId: profile.socialId,
          },
        });

        isNewUser = true;
      }

      // ── Update last login timestamp ──────────────────────────────────────
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      const token = this.generateToken(user.id, user.userId, user.mobile ?? '');

      return {
        isNewUser,
        wasLinked,
        token,
        user: this.formatUser(user),
      };
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Token Verification Helpers
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Verifies a Google id_token using google-auth-library.
   * Validates: signature, expiry, issuer, and audience (client ID).
   */
  private async verifyGoogleIdToken(idToken: string): Promise<SocialProfile> {
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: process.env.GOOGLE_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      if (!payload || !payload.sub) {
        throw new UnauthorizedException('Invalid Google token payload');
      }

      return {
        provider: SocialProvider.GOOGLE,
        socialId: payload.sub,
        email: payload.email ?? null,
        fullName: payload.name ?? null,
        profilePictureUrl: payload.picture ?? null,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      this.logger.warn(`Google token verification failed: ${error.message}`);
      throw new UnauthorizedException('Invalid or expired Google token');
    }
  }

  /**
   * Verifies a Facebook access_token in two steps:
   * 1. Debug token endpoint — confirms token is valid and belongs to this app
   * 2. /me endpoint — retrieves user profile fields
   */
  private async verifyFacebookAccessToken(accessToken: string): Promise<SocialProfile> {
    const appAccessToken = process.env.FACEBOOK_APP_ACCESS_TOKEN;
    const appId = process.env.FACEBOOK_APP_ID;

    if (!appAccessToken || !appId) {
      this.logger.error('FACEBOOK_APP_ACCESS_TOKEN or FACEBOOK_APP_ID not configured');
      throw new InternalServerErrorException('Facebook authentication is not configured');
    }

    try {
      // Step 1: Validate the token belongs to this app
      const debugResponse = await axios.get<{
        data: { is_valid: boolean; app_id: string; error?: { message: string } };
      }>('https://graph.facebook.com/debug_token', {
        params: {
          input_token: accessToken,
          access_token: appAccessToken,
        },
      });

      const debugData = debugResponse.data.data;

      if (!debugData.is_valid) {
        const reason = debugData.error?.message ?? 'Token is not valid';
        this.logger.warn(`Facebook token invalid: ${reason}`);
        throw new UnauthorizedException('Invalid or expired Facebook token');
      }

      if (debugData.app_id !== appId) {
        this.logger.warn(
          `Facebook token app_id mismatch: expected ${appId}, got ${debugData.app_id}`,
        );
        throw new UnauthorizedException('Facebook token does not belong to this application');
      }

      // Step 2: Fetch user profile
      const meResponse = await axios.get<{
        id: string;
        name?: string;
        email?: string;
        picture?: { data?: { url?: string } };
      }>('https://graph.facebook.com/me', {
        params: {
          access_token: accessToken,
          fields: 'id,name,email,picture',
        },
      });

      const me = meResponse.data;

      return {
        provider: SocialProvider.FACEBOOK,
        socialId: me.id,
        email: me.email ?? null, // may be absent if user denied email permission
        fullName: me.name ?? null,
        profilePictureUrl: me.picture?.data?.url ?? null,
      };
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }
      this.logger.error(`Facebook token verification error: ${error.message}`);
      throw new UnauthorizedException('Failed to verify Facebook token');
    }
  }

  /**
   * Verifies Facebook Limited Login OIDC JWT via Facebook JWKS and builds SocialProfile.
   * See: https://developers.facebook.com/docs/facebook-login/limited-login/token/validating/
   */
  private async verifyFacebookAuthenticationToken(
    authenticationToken: string,
    nonce: string,
  ): Promise<SocialProfile> {
    const audience = process.env.FACEBOOK_APP_ID;
    if (!audience) {
      this.logger.error('FACEBOOK_APP_ID not configured');
      throw new InternalServerErrorException('Facebook authentication is not configured');
    }

    let payload: JWTPayload;
    try {
      const { payload: verified } = await jwtVerify(
        authenticationToken,
        this.facebookLimitedJwks,
        {
          issuer: 'https://www.facebook.com',
          audience,
        },
      );
      payload = verified;
    } catch (error) {
      this.logger.warn(`Facebook Limited Login token verification failed: ${error.message}`);
      throw new UnauthorizedException('Invalid or expired Facebook token');
    }

    const tokenNonce = typeof payload.nonce === 'string' ? payload.nonce : null;
    if (!tokenNonce || tokenNonce !== nonce) {
      this.logger.warn('Facebook Limited Login nonce mismatch');
      throw new UnauthorizedException('Invalid or expired Facebook token');
    }

    const socialId = payload.sub;
    if (!socialId) {
      throw new UnauthorizedException('Invalid Facebook token payload');
    }

    const email =
      typeof payload.email === 'string' && payload.email.length > 0
        ? payload.email
        : null;
    const fullName =
      typeof payload.name === 'string' && payload.name.length > 0
        ? payload.name
        : null;
    const pictureClaim = payload.picture;
    let profilePictureUrl: string | null = null;
    if (typeof pictureClaim === 'string' && pictureClaim.length > 0) {
      profilePictureUrl = pictureClaim;
    } else if (
      pictureClaim &&
      typeof pictureClaim === 'object' &&
      'data' in (pictureClaim as object)
    ) {
      const data = (pictureClaim as { data?: { url?: string } }).data;
      profilePictureUrl = data?.url ?? null;
    }

    return {
      provider: SocialProvider.FACEBOOK,
      socialId,
      email,
      fullName,
      profilePictureUrl,
    };
  }

  /**
   * Verifies Apple identityToken (JWT) via Apple JWKS and builds SocialProfile.
   * Name comes from the request body (first auth only), not from the JWT.
   */
  private async verifyAppleIdentityToken(dto: SocialAppleDto): Promise<SocialProfile> {
    const audience = process.env.APPLE_CLIENT_ID;
    if (!audience) {
      this.logger.error('APPLE_CLIENT_ID not configured');
      throw new InternalServerErrorException('Apple authentication is not configured');
    }

    let payload: JWTPayload;
    try {
      const { payload: verified } = await jwtVerify(dto.identityToken, this.appleJwks, {
        issuer: 'https://appleid.apple.com',
        audience,
      });
      payload = verified;
    } catch (error) {
      this.logger.warn(`Apple token verification failed: ${error.message}`);
      throw new UnauthorizedException('Invalid or expired Apple identity token');
    }

    const socialId = payload.sub;
    if (!socialId) {
      throw new UnauthorizedException('Invalid Apple token payload');
    }

    const emailFromJwt =
      typeof payload.email === 'string' && payload.email.length > 0
        ? payload.email
        : null;
    const emailFromBody = dto.email && dto.email.length > 0 ? dto.email : null;
    const email = emailFromJwt ?? emailFromBody;

    const given = dto.fullName?.givenName?.trim() ?? '';
    const family = dto.fullName?.familyName?.trim() ?? '';
    const fullName = [given, family].filter(Boolean).join(' ') || null;

    return {
      provider: SocialProvider.APPLE,
      socialId,
      email,
      fullName,
      profilePictureUrl: null,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Issues a JWT with the same payload shape as AuthService.generateToken.
   * This ensures JwtStrategy.validate() works identically for social users.
   */
  private generateToken(id: string, userId: string, mobile: string): string {
    const payload = { sub: id, userId, mobile };
    return this.jwtService.sign(payload);
  }

  /** Formats a User DB record into the SocialAuthResult.user shape */
  private formatUser(user: {
    userId: string;
    email: string | null;
    fullName: string | null;
    profilePictureUrl: string | null;
    authMethod: AuthMethod;
    emailVerified: boolean;
    termsAccepted: boolean;
    mobile: string | null;
    mobileVerified: boolean;
  }): SocialAuthResult['user'] {
    return {
      id: user.userId,
      email: user.email,
      fullName: user.fullName,
      profilePictureUrl: user.profilePictureUrl,
      authMethod: user.authMethod,
      emailVerified: user.emailVerified,
      termsAccepted: user.termsAccepted,
      mobile: user.mobile,
      mobileVerified: user.mobileVerified,
    };
  }
}
