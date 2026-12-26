export interface EnvOptionsRequiredKeys {
  //#region Cloudflare

  /**
   * Public Cloudflare Turnstile site key used for
   * bot protection and human verification.
   */
  CLOUDFLARE_TURNSTILE_SITE_KEY?: string;

  //#endregion

  //#region Taon Session

  /**
   * Comma-separated email addresses of application superusers.
   * Superusers have unrestricted application access.
   */
  TAON_SESSION_SUPER_USERS?: () => string;

  /**
   * Comma-separated email addresses of users who should
   * always receive administrator privileges.
   */
  TAON_SESSION_ALWAYS_ADMINISTRATORS?: () => string;

  /**
   * Secret used to sign and verify application access tokens.
   * Must remain private and accessible only on the backend.
   */
  ACCESS_TOKEN_SECRET?: () => string;

  /**
   * Secret used to sign and verify application refresh tokens.
   * Should be different from ACCESS_TOKEN_SECRET.
   */
  REFRESH_TOKEN_SECRET?: () => string;

  //#endregion

  //#region Taon Session / social login

  //#region Taon Session / social login / Google
  /**
   * Google OAuth 2.0 client secret used for server-side
   * authentication and authorization code exchange.
   */
  GOOGLE_LOGIN_SECRET?: () => string;

  /**
   * Public Google OAuth 2.0 client ID used to identify
   * the application during Google authentication.
   */
  GOOGLE_LOGIN_CLIENT_ID?: string;

  /**
   * Public Google OAuth 2.0 client ID used to identify
   * the ios apps during Google authentication.
   */
  GOOGLE_LOGIN_CLIENT_ID_CAPACITOR_IOS?: string;

  /**
   * Public Google OAuth 2.0 client ID used to identify
   * the android apps during Google authentication.
   */
  GOOGLE_LOGIN_CLIENT_ID_CAPACITOR_ANDROID?: string;
  //#endregion

  //#region Taon Session / social login / Microsoft
  /**
   * Microsoft OAuth 2.0 client secret used for server-side
   * authentication and authorization code exchange.
   */
  MICROSOFT_LOGIN_SECRET?: () => string;

  /**
   * Public Microsoft OAuth 2.0 client ID used to identify
   * the application during Google authentication.
   */
  MICROSOFT_LOGIN_CLIENT_ID?: string;
  //#endregion

  //#region Taon Session / social login / Apple

  /**
   * Apple Developer Team ID associated with the
   * Sign in with Apple configuration.
   */
  APPLE_LOGIN_TEAM_ID?: string;

  /**
   * Apple Services ID used as the OAuth client ID for
   * browser-based authentication, including web and Android.
   * https://developer.apple.com/account/resources/identifiers/list/serviceId
   * (switch to identifier list)
   */
  APPLE_LOGIN_SERVICES_ID?: string;

  /**
   * Application Bundle ID used as the client ID for
   * native Sign in with Apple authentication on iOS and macOS.
   * https://developer.apple.com/account/resources/identifiers/list
   * (select and bundle id in details)
   */
  APPLE_LOGIN_BUNDLE_ID?: string;

  /**
   * Identifier of the Sign in with Apple private key
   * registered in the Apple Developer portal.
   *
   * https://developer.apple.com/account/resources/authkeys/list
   */
  APPLE_LOGIN_KEY_ID?: string;

  /**
   * Contents of the Sign in with Apple private key (.p8 file).
   * Used to generate OAuth client secrets for server-side
   * authorization code exchange.
   *
   * Must be encrypted and accessible exclusively on the backend.
   *
   * https://developer.apple.com/account/resources/authkeys/list
   */
  APPLE_LOGIN_PRIVATE_KEY?: () => string;

  //#endregion

  //#region Stripe

  /**
   * Private Stripe API key used for server-side payment
   * processing, subscriptions and customer management.
   */
  STRIPE_SECRET_KEY?: () => string;

  /**
   * Stripe webhook signing secret used to verify
   * the authenticity of incoming Stripe webhook events.
   */
  STRIPE_WEBHOOK_KEY?: () => string;

  //#endregion

  //#region Android release

  /**
   * Base64-encoded Android keystore file (.jks or .keystore)
   * containing the private key used to sign release builds.
   */
  ANDROID_RELEASE_KEYSTORE_BASE64?: () => string;

  /**
   * Password required to unlock the Android release keystore.
   */
  ANDROID_RELEASE_KEYSTORE_PASSWORD?: () => string;

  /**
   * Alias identifying the signing key inside
   * the Android release keystore.
   */
  ANDROID_RELEASE_KEYSTORE_ALIAS?: () => string;

  /**
   * Password protecting the signing key identified
   * by the Android release keystore alias.
   */
  ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD?: () => string;

  /**
   * Google Cloud service account credentials in JSON format,
   * used to automate application uploads and release
   * management through the Google Play Developer API.
   */
  ANDROID_GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?: () => string;

  //#endregion

  //#region iOS release

  /**
   * Apple Developer Team ID identifying the developer
   * account responsible for signing the iOS application.
   */
  IOS_RELEASE_TEAM_ID?: () => string;

  /**
   * Base64-encoded Apple Distribution certificate (.p12),
   * including its private key, used to sign iOS release builds.
   */
  IOS_RELEASE_CERTIFICATE_BASE64?: () => string;

  /**
   * Password required to import the Apple Distribution
   * certificate and its private key.
   */
  IOS_RELEASE_CERTIFICATE_PASSWORD?: () => string;

  /**
   * Base64-encoded Apple provisioning profile (.mobileprovision)
   * authorizing the application for distribution.
   */
  IOS_RELEASE_PROVISIONING_PROFILE_BASE64?: () => string;

  /**
   * App Store Connect API key identifier used to authenticate
   * automated application uploads and release operations.
   */
  IOS_APP_STORE_CONNECT_KEY_ID?: () => string;

  /**
   * App Store Connect API issuer identifier used when
   * generating authentication tokens for a team API key.
   */
  IOS_APP_STORE_CONNECT_ISSUER_ID?: () => string;

  /**
   * App Store Connect API private key (.p8 file contents)
   * used to sign authentication tokens for automated
   * uploads, TestFlight and release management.
   */
  IOS_APP_STORE_CONNECT_PRIVATE_KEY?: () => string;

  //#endregion
}
