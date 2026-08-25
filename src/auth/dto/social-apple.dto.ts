import { Type } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

/**
 * Optional name from Sign in with Apple (returned by the SDK on first
 * authorization only — not present in the identityToken JWT).
 */
export class SocialAppleFullNameDto {
  @IsOptional()
  @IsString()
  givenName?: string;

  @IsOptional()
  @IsString()
  familyName?: string;
}

/**
 * DTO for Apple token exchange (Approach B).
 * Mobile sends the identityToken from Sign in with Apple.
 */
export class SocialAppleDto {
  /**
   * Apple identityToken JWT from SignInWithApple.getAppleIDCredential.
   * Backend verifies signature via Apple JWKS and reads `sub` (+ optional email).
   */
  @IsString()
  @IsNotEmpty()
  identityToken: string;

  /**
   * Optional authorization code from the Apple credential.
   * Not required when only verifying the identityToken JWT.
   */
  @IsOptional()
  @IsString()
  authorizationCode?: string;

  /**
   * Optional email from the Apple SDK (often only on first authorization).
   * May be a Hide My Email relay address.
   */
  @IsOptional()
  @IsString()
  @IsEmail()
  email?: string;

  /**
   * Optional full name from the Apple SDK (first authorization only).
   */
  @IsOptional()
  @ValidateNested()
  @Type(() => SocialAppleFullNameDto)
  fullName?: SocialAppleFullNameDto;
}
