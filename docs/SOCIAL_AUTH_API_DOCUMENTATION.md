# Social Authentication API Documentation

**Module:** Buyer Authentication (`src/auth/`)
**Base URL:** `http://localhost:3000`
**Last Updated:** 2026-06-17

---

## Table of Contents

1. [Overview](#1-overview)
2. [Two Approaches](#2-two-approaches)
3. [Setup Guide](#3-setup-guide)
   - [Google Cloud Console](#31-google-cloud-console)
   - [Facebook Developer Console](#32-facebook-developer-console)
4. [Environment Variables](#4-environment-variables)
5. [Approach B — Token Exchange (Primary)](#5-approach-b--token-exchange-primary)
   - [POST /auth/social/google](#51-post-authsocialgoogle)
   - [POST /auth/social/facebook](#52-post-authsocialfacebook)
6. [Approach A — Server-side Redirect (Secondary)](#6-approach-a--server-side-redirect-secondary)
   - [GET /auth/google](#61-get-authgoogle)
   - [GET /auth/google/callback](#62-get-authgooglecallback)
   - [GET /auth/facebook](#63-get-authfacebook)
   - [GET /auth/facebook/callback](#64-get-authfacebookcallback)
7. [Account Linking Logic](#7-account-linking-logic)
8. [New User Handling](#8-new-user-handling)
   - [Adding a Mobile Number After Social Signup](#81-adding-a-mobile-number-after-social-signup)
9. [Frontend Integration Guide](#9-frontend-integration-guide)
   - [Web (React / Next.js)](#91-web-react--nextjs)
   - [Mobile (React Native)](#92-mobile-react-native)
10. [Security Notes](#10-security-notes)
11. [Error Reference](#11-error-reference)

---

## 1. Overview

The Portal backend supports social authentication for buyers via **Google** and **Facebook**. The implementation:

- Works for both **web (SPA / Next.js)** and **mobile (React Native / Flutter)** frontends
- Issues the **same JWT** as password login — all existing `JwtAuthGuard`-protected endpoints work transparently
- Implements **account linking**: if a buyer signs in with Google using the same email as an existing password account, the accounts are merged automatically
- Creates new buyer accounts with `termsAccepted: false` so the frontend can prompt for terms acceptance on first login

---

## 2. Two Approaches

| | **Approach B — Token Exchange** | **Approach A — Server-side Redirect** |
|---|---|---|
| **Best for** | Mobile apps + Web SPAs (React, Vue, Next.js client-side) | Traditional web pages |
| **How it works** | Frontend handles OAuth UI natively, sends resulting token to API | Browser is redirected to Google/Facebook, then back to the server |
| **Endpoints** | `POST /auth/social/google` / `POST /auth/social/facebook` | `GET /auth/google` / `GET /auth/facebook` |
| **Response** | JSON `{ token, user, isNewUser, wasLinked }` | HTTP redirect to frontend with `?token=...` |
| **Recommended** | ✅ Primary — use this for all new integrations | Secondary — use only for pure server-rendered pages |

Both approaches share the same backend service logic — the JWT issued, account linking behavior, and user data returned are identical.

---

## 3. Setup Guide

### 3.1 Google Cloud Console

1. Go to [https://console.cloud.google.com/](https://console.cloud.google.com/)
2. Create or select a project
3. Navigate to **APIs & Services → Credentials**
4. Click **Create Credentials → OAuth 2.0 Client IDs**
5. Set **Application type** to **Web application**
6. Add **Authorized redirect URIs**:
   - Development: `http://localhost:3000/auth/google/callback`
   - Production: `https://api.portal.lk/auth/google/callback`
7. Copy **Client ID** and **Client Secret** → set as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`

> **For mobile (Approach B only):** Also create an **Android** and/or **iOS** OAuth 2.0 Client ID in Google Cloud Console for the mobile app. The mobile SDK will use its own client ID, but the `idToken` it produces can be verified by the **web** client ID on the backend (Google supports this cross-client verification).

### 3.2 Facebook Developer Console

1. Go to [https://developers.facebook.com/](https://developers.facebook.com/)
2. Click **My Apps → Create App**
3. Select **Consumer** or **None** as app type
4. Add the **Facebook Login** product
5. In Facebook Login **Settings**, add **Valid OAuth Redirect URIs**:
   - Development: `http://localhost:3000/auth/facebook/callback`
   - Production: `https://api.portal.lk/auth/facebook/callback`
6. Copy **App ID** and **App Secret** from **Settings → Basic**
7. Set `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`
8. Set `FACEBOOK_APP_ACCESS_TOKEN` = `APP_ID|APP_SECRET` (literal pipe-concatenation)

> **Note:** Facebook requires the app to be reviewed and approved before non-admin users can log in via social auth in production. During development, add test users under **Roles → Test Users**.

---

## 4. Environment Variables

Add these to your `.env` file:

| Variable | Description | Example |
|---|---|---|
| `GOOGLE_CLIENT_ID` | OAuth 2.0 Client ID from Google Cloud Console | `123456789-abc.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | OAuth 2.0 Client Secret | `GOCSPX-xxxxx` |
| `GOOGLE_CALLBACK_URL` | Redirect URI registered in Google Console (Approach A only) | `http://localhost:3000/auth/google/callback` |
| `FACEBOOK_APP_ID` | App ID from Facebook Developer Console | `1234567890` |
| `FACEBOOK_APP_SECRET` | App Secret from Facebook Developer Console | `abcdef1234567890` |
| `FACEBOOK_APP_ACCESS_TOKEN` | App-level token for verifying user tokens | `1234567890\|abcdef1234567890` |
| `FACEBOOK_CALLBACK_URL` | Redirect URI registered in Facebook Console (Approach A only) | `http://localhost:3000/auth/facebook/callback` |
| `APPLE_CLIENT_ID` | iOS bundle ID used as JWT `aud` when verifying Apple `identityToken` | `lk.portal.app` |
| `FRONTEND_SOCIAL_AUTH_REDIRECT_URL` | Frontend URL to redirect to after Approach A OAuth (Approach A only) | `http://localhost:3001/auth/social/callback` |

---

## 5. Approach B — Token Exchange (Primary)

The frontend performs the OAuth flow using the platform's native SDK and obtains a token. This token is sent to the Portal API, which verifies it with the provider's servers and issues a Portal JWT.

### 5.1 `POST /auth/social/google`

Verify a Google `id_token` and log in or register the buyer.

**Auth Required:** No

**Request Body:**
```json
{
  "idToken": "eyJhbGciOiJSUzI1NiIsImtpZCI6..."
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `idToken` | string | ✅ | The `id_token` / `credential` returned by Google Sign-In SDK |

**Success Response — `200 OK`:**
```json
{
  "isNewUser": false,
  "wasLinked": false,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "PL-USER-LK-7G92KX34",
    "email": "john@gmail.com",
    "fullName": "John Doe",
    "profilePictureUrl": "https://lh3.googleusercontent.com/...",
    "authMethod": "GOOGLE",
    "emailVerified": true,
    "termsAccepted": false,
    "mobile": null,
    "mobileVerified": false
  }
}
```

**First-time login (new user) — `200 OK`:**
```json
{
  "isNewUser": true,
  "wasLinked": false,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "PL-USER-LK-A1B2C3D4",
    "email": "jane@gmail.com",
    "fullName": "Jane Smith",
    "profilePictureUrl": "https://lh3.googleusercontent.com/...",
    "authMethod": "GOOGLE",
    "emailVerified": true,
    "termsAccepted": false,
    "mobile": null,
    "mobileVerified": false
  }
}
```

**Account linked (email matched existing account) — `200 OK`:**
```json
{
  "isNewUser": false,
  "wasLinked": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "PL-USER-LK-EXISTING",
    "email": "existing@gmail.com",
    "fullName": "Existing User",
    "profilePictureUrl": null,
    "authMethod": "GOOGLE",
    "emailVerified": true,
    "termsAccepted": true,
    "mobile": "771234567",
    "mobileVerified": true
  }
}
```

**Error Responses:**

| Status | Error | Cause |
|---|---|---|
| `400 Bad Request` | Validation error | `idToken` missing or not a string |
| `401 Unauthorized` | `Invalid or expired Google token` | Token failed Google's signature/expiry check |
| `401 Unauthorized` | `Invalid Google token payload` | Token verified but `sub` claim missing |

---

### 5.2 `POST /auth/social/facebook`

Verify a Facebook classic Graph `accessToken` **or** Limited Login OIDC `authenticationToken` (+ `nonce`) and log in or register the buyer.

**Auth Required:** No

**Request Body — classic Graph (typically Android / web):**
```json
{
  "accessToken": "EAAGm0PX4ZCpsBA..."
}
```

**Request Body — Limited Login OIDC (typically iOS without ATT):**
```json
{
  "authenticationToken": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "nonce": "random-nonce-from-mobile-sdk"
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `accessToken` | string | One mode required | Classic Graph `access_token` from Facebook Login SDK |
| `authenticationToken` | string | One mode required | Limited Login OIDC JWT; preferred when both are sent |
| `nonce` | string | Required with `authenticationToken` | Same raw nonce passed into the Facebook SDK login call |

**Success Response — `200 OK`:**

Same shape as Google response above (see §5.1), with `authMethod: "FACEBOOK"`.

> **Note on Facebook email:** Facebook users can deny the email permission, or may have a phone-number-only Facebook account. In that case, `user.email` will be `null`. The account will still be created and linked via `socialLoginId` / `UserSocialProvider.socialId`.

**Error Responses:**

| Status | Error | Cause |
|---|---|---|
| `400 Bad Request` | Validation error | Missing both token modes, or `nonce` missing with `authenticationToken` |
| `401 Unauthorized` | `Invalid or expired Facebook token` | Graph or OIDC validation failed (incl. nonce / signature / expiry) |
| `401 Unauthorized` | `Facebook token does not belong to this application` | Classic token's `app_id` doesn't match `FACEBOOK_APP_ID` |
| `500 Internal Server Error` | `Facebook authentication is not configured` | `FACEBOOK_APP_ID` (and for classic: `FACEBOOK_APP_ACCESS_TOKEN`) not set |

**Env:**

| Variable | Classic | Limited Login |
|---|---|---|
| `FACEBOOK_APP_ID` | ✅ | ✅ (`aud` claim) |
| `FACEBOOK_APP_ACCESS_TOKEN` | ✅ | not used |
| Facebook Limited Login JWKS | — | public (`https://www.facebook.com/.well-known/oauth/openid/jwks/`) |

---

### 5.3 `POST /auth/social/apple`

Verify an Apple `identityToken` (JWT) and log in or register the buyer.

**Auth Required:** No

**Request Body (first authorization — email/name often present):**
```json
{
  "identityToken": "eyJraWQiOiJlWGF1Bm4iLCJhbGciOiJSUzI1NiJ9...",
  "authorizationCode": "cxxxxxxxx",
  "email": "user@privaterelay.appleid.com",
  "fullName": {
    "givenName": "Jane",
    "familyName": "Doe"
  }
}
```

**Request Body (later sign-ins — typical):**
```json
{
  "identityToken": "eyJraWQiOiJlWGF1Bm4iLCJhbGciOiJSUzI1NiJ9...",
  "authorizationCode": "cxxxxxxxx"
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `identityToken` | string | ✅ | Apple ID token JWT from Sign in with Apple. Verified via Apple JWKS. |
| `authorizationCode` | string | ❌ | From the Apple credential; not required for JWT-only verify. |
| `email` | string | ❌ | Often only on first authorization. May be Hide My Email. |
| `fullName` | object | ❌ | `givenName` / `familyName` — first authorization only; not in the JWT. |

**Success Response — `200 OK`:**

Same shape as Google response above (see §5.1), with `authMethod: "APPLE"`.

> **Notes:** Stable identity is JWT claim `sub` (stored as `UserSocialProvider.socialId`). Email prefers JWT `email`, else body `email`. Name comes only from the request body. Accept `@privaterelay.appleid.com` addresses.

**Error Responses:**

| Status | Error | Cause |
|---|---|---|
| `400 Bad Request` | Validation error | `identityToken` missing or invalid body |
| `401 Unauthorized` | `Invalid or expired Apple identity token` | JWT failed Apple JWKS signature / issuer / audience / expiry |
| `401 Unauthorized` | `Invalid Apple token payload` | Token verified but `sub` claim missing |
| `500 Internal Server Error` | `Apple authentication is not configured` | `APPLE_CLIENT_ID` env var not set |

---

## 6. Approach A — Server-side Redirect (Secondary)

The browser is redirected to the provider's consent page. After the user approves, the provider redirects back to the Portal backend which issues a JWT and redirects to the frontend.

### 6.1 `GET /auth/google`

**Description:** Initiates the Google OAuth2 redirect. The browser will be redirected to Google's consent page.

**Auth Required:** No

**Usage:** Simply navigate the browser to this URL — do not call it via `fetch`/`axios`.

```
GET http://localhost:3000/auth/google
```

**Response:** `302 Redirect` → Google consent page

---

### 6.2 `GET /auth/google/callback`

**Description:** Google's callback URL. Do **not** call this directly — Google redirects here automatically after the user approves or denies. The server processes the result and redirects to the frontend.

**Auth Required:** No (handled by Passport internally)

**Success — Redirect to frontend:**
```
302 → {FRONTEND_SOCIAL_AUTH_REDIRECT_URL}?token=eyJhbGc...&isNewUser=false
```

**Frontend reads query params:**
```javascript
const params = new URLSearchParams(window.location.search);
const token = params.get('token');     // Store this as the auth token
const isNewUser = params.get('isNewUser') === 'true';
if (isNewUser) {
  // Redirect to profile completion / terms acceptance screen
}
```

---

### 6.3 `GET /auth/facebook`

**Description:** Initiates the Facebook OAuth2 redirect.

```
GET http://localhost:3000/auth/facebook
```

**Response:** `302 Redirect` → Facebook consent page

---

### 6.4 `GET /auth/facebook/callback`

**Description:** Facebook's callback URL — do not call this directly.

**Success — Redirect to frontend:**
```
302 → {FRONTEND_SOCIAL_AUTH_REDIRECT_URL}?token=eyJhbGc...&isNewUser=true
```

---

## 7. Account Linking Logic

### How it works — `UserSocialProvider` table

Each social connection is stored as a separate row in `user_social_providers`. A single user account can have **both Google and Facebook linked simultaneously** — they are never overwritten.

```
user_social_providers table
┌──────────┬──────────┬─────────────┐
│ userId   │ provider │ socialId    │
├──────────┼──────────┼─────────────┤
│ user_001 │ GOOGLE   │ google_sub  │  ← both rows belong to the
│ user_001 │ FACEBOOK │ fb_id       │    same user account
└──────────┴──────────┴─────────────┘
```

### Decision tree for every social login

```
Incoming social login (provider + socialId)
         │
         ▼
  ┌────────────────────────────────────────┐
  │  UserSocialProvider row exists for     │
  │  this (provider, socialId) pair?       │
  └──────────────────┬─────────────────────┘
                     │
            ┌────────┴────────┐
           YES                NO
            │                 │
            ▼                 ▼
       [LOGIN]       ┌──────────────────────────┐
      (no writes)    │  Email provided AND       │
                     │  User.email matches?      │
                     └────────────┬──────────────┘
                                  │
                         ┌────────┴────────┐
                        YES                NO
                         │                 │
                         ▼                 ▼
              [INSERT new provider   [CREATE new User
               row + LOGIN]          + provider row
               (wasLinked: true)      + LOGIN]
                                      (isNewUser: true)
```

### Scenario table

| Scenario | `isNewUser` | `wasLinked` | What happens in the DB |
|---|---|---|---|
| Returning Google user | `false` | `false` | `SELECT` only — no writes |
| Returning Facebook user | `false` | `false` | `SELECT` only — no writes |
| User has Google, now logs in with Facebook (same email) | `false` | `true` | `INSERT` new `UserSocialProvider` row for FACEBOOK — Google row untouched |
| User has Facebook, now logs in with Google (same email) | `false` | `true` | `INSERT` new `UserSocialProvider` row for GOOGLE — Facebook row untouched |
| Existing password account, first social login (same email) | `false` | `true` | `INSERT` new `UserSocialProvider` row — `passwordHash` preserved, password login still works |
| Brand new user (no email match) | `true` | `false` | `INSERT` User + `INSERT` UserSocialProvider |
| Facebook user with no email | `true` | `false` | Email step skipped entirely; always creates new user if no provider row matches |

**Account linking is automatic and silent.** The user is not prompted — the backend detects the email match and adds the new provider to the existing account.

**Password login is preserved.** When a social provider is linked to a password account, the `passwordHash` is never touched. The user can continue to log in with their password as well as with Google/Facebook.

---

## 8. New User Handling

Social users are created with:

```json
{
  "mobile": null,
  "mobileVerified": false,
  "termsAccepted": false,
  "emailVerified": true
}
```

> `emailVerified` is `true` only when the social provider returned an email (Google always does; Facebook may not if the user denied the email permission).

The issued JWT is **fully valid** — the user can call any `JwtAuthGuard`-protected endpoint immediately. However, the frontend should check the response fields:

| Field | Value | Frontend Action |
|---|---|---|
| `isNewUser: true` | First social login | Show "Welcome" screen + prompt to accept terms |
| `termsAccepted: false` | Terms not accepted yet | Prompt to accept terms before accessing full features |
| `mobile: null` / `mobileVerified: false` | No verified phone number | Prompt to add a phone number (see §8.1) |

> `mobile` and `mobileVerified` should be checked on **every login**, not just `isNewUser`. A returning social user may still have no mobile if they skipped it previously.

**Terms acceptance endpoint:** (Not yet implemented — to be added to `user-personal-info` module)

---

### 8.1 Adding a Mobile Number After Social Signup

Social users with `mobile: null` can add a mobile number using the existing mobile-change endpoints. No prior "old number" verification is required when the account has no mobile yet.

**Step 1 — Send OTP to the new number**

```
POST /user-personal-info/mobile/change/send-new-otp
Authorization: Bearer <token>
Content-Type: application/json

{
  "newMobile": "771234567"
}
```

**Success Response — `200 OK`:**
```json
{
  "message": "OTP sent successfully",
  "expiresAt": "2026-06-17T10:05:00.000Z",
  "resendCooldown": 60
}
```

**Step 2 — Verify OTP and save**

```
POST /user-personal-info/mobile/change/verify-new
Authorization: Bearer <token>
Content-Type: application/json

{
  "code": "123456"
}
```

**Success Response — `200 OK`:**
```json
{
  "message": "Mobile number updated successfully",
  "user": {
    "userId": "PL-USER-LK-A1B2C3D4",
    "mobile": "771234567",
    "mobileVerified": true
  }
}
```

**Error Responses:**

| Status | Message | Cause |
|---|---|---|
| `409 Conflict` | `Unable to register this number` | Mobile already claimed by another account |
| `400 Bad Request` | `The code you entered is incorrect` | Wrong OTP |
| `400 Bad Request` | `The code you entered has expired` | OTP expired (5-minute window) |

> **Note for users who already have a mobile:** If `mobile` is not null, the full mobile-change flow applies — the user must first verify their old number (via `send-old-otp` + `verify-old`) or authorize via password/email OTP before calling `send-new-otp`.

---

## 9. Frontend Integration Guide

### 9.1 Web (React / Next.js)

#### Google — One Tap / GSI (Approach B — Recommended)

```html
<!-- Load Google Sign-In script -->
<script src="https://accounts.google.com/gsi/client" async></script>
```

```javascript
// Initialize Google Sign-In
window.google.accounts.id.initialize({
  client_id: 'YOUR_GOOGLE_CLIENT_ID',
  callback: async (response) => {
    // response.credential is the id_token
    const res = await fetch('/auth/social/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: response.credential }),
    });
    const data = await res.json();
    localStorage.setItem('token', data.token);
    if (data.isNewUser || !data.user.termsAccepted) {
      // Redirect to terms acceptance / profile completion
    }
  },
});

// Render the One Tap button
window.google.accounts.id.renderButton(
  document.getElementById('google-signin-btn'),
  { theme: 'outline', size: 'large' }
);
```

#### Facebook — JS SDK (Approach B — Recommended)

```html
<script async defer src="https://connect.facebook.net/en_US/sdk.js"></script>
```

```javascript
window.fbAsyncInit = function () {
  FB.init({ appId: 'YOUR_FACEBOOK_APP_ID', version: 'v19.0' });
};

async function loginWithFacebook() {
  FB.login(async (loginResponse) => {
    if (loginResponse.authResponse) {
      const { accessToken } = loginResponse.authResponse;
      const res = await fetch('/auth/social/facebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken }),
      });
      const data = await res.json();
      localStorage.setItem('token', data.token);
      if (data.isNewUser || !data.user.termsAccepted) {
        // Redirect to terms acceptance / profile completion
      }
    }
  }, { scope: 'email,public_profile' });
}
```

#### Approach A — Server-side Redirect (Web Alternative)

```javascript
// Simply navigate the browser to the redirect endpoint
function loginWithGoogle() {
  window.location.href = 'http://localhost:3000/auth/google';
}

function loginWithFacebook() {
  window.location.href = 'http://localhost:3000/auth/facebook';
}

// On the callback landing page (FRONTEND_SOCIAL_AUTH_REDIRECT_URL):
function handleSocialCallback() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  const isNewUser = params.get('isNewUser') === 'true';
  if (token) {
    localStorage.setItem('token', token);
    if (isNewUser) {
      // Redirect to profile completion
    } else {
      // Redirect to home / dashboard
    }
  }
}
```

---

### 9.2 Mobile (React Native)

#### Google — @react-native-google-signin

```bash
npm install @react-native-google-signin/google-signin
```

```javascript
import { GoogleSignin } from '@react-native-google-signin/google-signin';

// Configure once (e.g. in App.tsx)
GoogleSignin.configure({
  webClientId: 'YOUR_GOOGLE_WEB_CLIENT_ID', // Use the WEB client ID from Google Cloud Console
});

async function loginWithGoogle() {
  await GoogleSignin.hasPlayServices();
  const userInfo = await GoogleSignin.signIn();
  const { idToken } = userInfo;

  const res = await fetch('http://localhost:3000/auth/social/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  const data = await res.json();
  // Store data.token and handle isNewUser flag
}
```

> **Important:** Use the **Web** client ID (not Android/iOS) as `webClientId`. This is required for the backend to be able to verify the `idToken`.

#### Facebook — react-native-fbsdk-next

```bash
npm install react-native-fbsdk-next
```

```javascript
import { LoginManager, AccessToken } from 'react-native-fbsdk-next';

async function loginWithFacebook() {
  const result = await LoginManager.logInWithPermissions(['public_profile', 'email']);
  if (result.isCancelled) return;

  const data = await AccessToken.getCurrentAccessToken();
  const { accessToken } = data;

  const res = await fetch('http://localhost:3000/auth/social/facebook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessToken: accessToken.toString() }),
  });
  const resData = await res.json();
  // Store resData.token and handle isNewUser flag
}
```

---

## 10. Security Notes

### Google Token Verification
- The backend uses `google-auth-library` `OAuth2Client.verifyIdToken()` which:
  - Verifies the token's **RSA signature** against Google's public keys
  - Checks the token **hasn't expired**
  - Validates the **audience** (`aud` claim) matches your `GOOGLE_CLIENT_ID`
  - Validates the **issuer** (`iss`) is `accounts.google.com` or `https://accounts.google.com`
- This means a token from another app's Google Sign-In cannot be used here

### Facebook Token Verification
- The backend calls `/debug_token` with the **app-level access token** to verify:
  - `is_valid === true` — token hasn't expired
  - `app_id === FACEBOOK_APP_ID` — token was issued for your app (not another app)
- Only after this check does the backend fetch the user profile from `/me`

### JWT
- After social verification, the backend issues the same JWT as password login
- JWT payload: `{ sub: internalUserId, userId: "PL-USER-LK-xxx", mobile: "" }`
- JWT expiry: `7d` (same as password JWT)
- The existing `JwtStrategy` validates social users identically to password users

### Never Trust the Frontend
- Do **not** skip the backend token verification and trust the user's claimed identity
- Always verify Google `id_token` and Facebook tokens (classic `access_token` or Limited Login OIDC JWT) server-side before creating/logging in a user

### CORS
- For Approach A (redirect flow) in production, update Google Cloud Console and Facebook Developer Console with your production callback URLs
- Never use wildcard CORS origins in production

---

## 11. Error Reference

All error responses follow the standard NestJS error format:

```json
{
  "statusCode": 401,
  "message": "Invalid or expired Google token",
  "error": "Unauthorized"
}
```

| Status | Message | When |
|---|---|---|
| `400 Bad Request` | `idToken should not be empty` | Missing Google idToken in request body |
| `400 Bad Request` | validation / missing token mode | Missing Facebook `accessToken` or `authenticationToken` (+ `nonce`) |
| `401 Unauthorized` | `Invalid or expired Google token` | Google token signature invalid, expired, or malformed |
| `401 Unauthorized` | `Invalid Google token payload` | Token valid but `sub` claim missing |
| `401 Unauthorized` | `Invalid or expired Facebook token` | Facebook `/debug_token` returned `is_valid: false` |
| `401 Unauthorized` | `Facebook token does not belong to this application` | Facebook token's `app_id` doesn't match `FACEBOOK_APP_ID` |
| `401 Unauthorized` | `Failed to verify Facebook token` | Network error calling Facebook Graph API |
| `500 Internal Server Error` | `Facebook authentication is not configured` | `FACEBOOK_APP_ACCESS_TOKEN` or `FACEBOOK_APP_ID` not set in environment |

---

## File Structure Reference

```
src/auth/
├── controllers/
│   └── auth.controller.ts          ← 6 new endpoints added
├── dto/
│   ├── social-google.dto.ts        ← { idToken: string }
│   └── social-facebook.dto.ts      ← { accessToken: string }
├── guards/
│   ├── google-auth.guard.ts        ← AuthGuard('google') wrapper
│   ├── facebook-auth.guard.ts      ← AuthGuard('facebook') wrapper
│   └── jwt-auth.guard.ts           ← existing, unchanged
├── services/
│   ├── social-auth.service.ts      ← NEW: core social auth logic (uses UserSocialProvider)
│   └── auth.service.ts             ← minor fix: mobile ?? ''
├── strategies/
│   ├── google.strategy.ts          ← NEW: Passport Google OAuth2 strategy
│   ├── facebook.strategy.ts        ← NEW: Passport Facebook strategy
│   └── jwt.strategy.ts             ← existing, unchanged
└── auth.module.ts                  ← updated: new providers registered

prisma/schema.prisma
├── UserSocialProvider model        ← NEW: one row per linked social provider per user
│   ├── @@unique([provider, socialId])   ← a socialId can only belong to one user
│   └── @@unique([userId, provider])     ← a user can only link one account per provider
├── SocialProvider enum             ← NEW: GOOGLE | FACEBOOK | APPLE
└── User.mobile                     ← changed: String? (nullable for social users)
```
