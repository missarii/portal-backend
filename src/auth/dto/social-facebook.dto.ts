import {
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';

/**
 * DTO for Facebook token exchange (Approach B).
 *
 * Classic Graph (typically Android / web):
 *   { "accessToken": "..." }
 *
 * Limited Login OIDC (typically iOS without ATT):
 *   { "authenticationToken": "...", "nonce": "..." }
 *
 * If both modes are sent, the service prefers authenticationToken.
 */
export class SocialFacebookDto {
  /**
   * Classic Facebook Graph access_token from Facebook Login SDK.
   */
  @ValidateIf((o: SocialFacebookDto) => !o.authenticationToken)
  @IsString()
  @IsNotEmpty()
  accessToken?: string;

  /**
   * Limited Login OIDC JWT (AuthenticationToken) from Facebook iOS SDK.
   */
  @ValidateIf((o: SocialFacebookDto) => !o.accessToken)
  @IsString()
  @IsNotEmpty()
  authenticationToken?: string;

  /**
   * Raw nonce passed into FacebookAuth.login(nonce:). Required with authenticationToken.
   */
  @ValidateIf((o: SocialFacebookDto) => !!o.authenticationToken)
  @IsString()
  @IsNotEmpty()
  nonce?: string;
}
