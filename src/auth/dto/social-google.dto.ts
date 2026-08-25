import { IsNotEmpty, IsString } from 'class-validator';

/**
 * DTO for Google token exchange (Approach B)
 * Frontend sends the id_token obtained from Google Sign-In SDK
 */
export class SocialGoogleDto {
  /**
   * The Google id_token returned by Google Sign-In SDK
   * Web: from google.accounts.id response.credential
   * Mobile: from @react-native-google-signin GoogleSignin.signIn()
   */
  @IsString()
  @IsNotEmpty()
  idToken: string;
}
