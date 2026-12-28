export interface EnvOptionsRequiredKeys extends EnvOptionsDesktopReleaseKeys {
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

//#region desktop release
/**
 * Taon.Dev Configurator — desktop publishing options.
 *
 * Import this type and extend it from EnvOptionsRequiredKeys.
 * Alternatively, paste the regions into that interface.
 *
 * These are Taon adapter keys. Resolve only the selected publisher's
 * getters in the trusted release process. Never bundle credentials
 * into Electron, expose them to the renderer or log resolved values.
 * A getter and Base64 encoding provide no confidentiality.
 *
 * Keep targets, channels, package names, architectures, bundle IDs,
 * entitlements and manifests in project configuration. Validate each
 * selected workflow separately. Use host-scoped credentials when
 * publishing to multiple repositories with different trust boundaries.
 */
export interface EnvOptionsDesktopReleaseKeys {
  //#region Desktop release / shared Git hosting

  /**
   * Scoped GitHub token for uploading installers and update metadata to
   * GitHub Releases.
   */
  DESKTOP_RELEASE_GITHUB_TOKEN?: () => string;

  /**
   * Scoped GitLab token for publishing release assets to GitLab.
   */
  DESKTOP_RELEASE_GITLAB_TOKEN?: () => string;

  /**
   * Optional shared GitHub token for package manifest pull requests. Prefer
   * separate tokens for independent publishers.
   */
  DESKTOP_RELEASE_MANIFEST_GITHUB_TOKEN?: () => string;

  //#endregion

  //#region Windows release / Authenticode

  /**
   * Base64-encoded PFX containing the signing certificate and private key,
   * if exportable.
   */
  WINDOWS_RELEASE_CERTIFICATE_BASE64?: () => string;

  /**
   * Password used to import the PFX.
   */
  WINDOWS_RELEASE_CERTIFICATE_PASSWORD?: () => string;

  /**
   * SHA-1 thumbprint selecting an installed certificate for signing with the
   * Windows certificate store or hardware token.
   */
  WINDOWS_RELEASE_CERTIFICATE_THUMBPRINT?: () => string;

  /**
   * RFC 3161 timestamp service URL supplied by the certificate authority.
   */
  WINDOWS_RELEASE_TIMESTAMP_URL?: () => string;

  //#endregion

  //#region Windows release / Microsoft Artifact Signing

  /**
   * Regional signing service URL for the signing account.
   */
  WINDOWS_ARTIFACT_SIGNING_ENDPOINT?: () => string;

  /**
   * Azure Artifact Signing account name.
   */
  WINDOWS_ARTIFACT_SIGNING_ACCOUNT_NAME?: () => string;

  /**
   * Certificate profile authorized to sign this application.
   */
  WINDOWS_ARTIFACT_SIGNING_CERTIFICATE_PROFILE_NAME?: () => string;

  /**
   * Microsoft Entra tenant ID for service principal authentication.
   */
  WINDOWS_ARTIFACT_SIGNING_TENANT_ID?: () => string;

  /**
   * Application ID of the signing service principal.
   */
  WINDOWS_ARTIFACT_SIGNING_CLIENT_ID?: () => string;

  /**
   * Service principal secret value when workload identity or managed
   * identity is unavailable.
   */
  WINDOWS_ARTIFACT_SIGNING_CLIENT_SECRET?: () => string;

  //#endregion

  //#region Windows release / Microsoft Store

  /**
   * Partner Center product ID for the registered application.
   */
  WINDOWS_STORE_PRODUCT_ID?: () => string;

  /**
   * Microsoft Entra tenant linked to the Partner Center account.
   */
  WINDOWS_STORE_TENANT_ID?: () => string;

  /**
   * Application ID of the Entra app authorized for Store submissions.
   */
  WINDOWS_STORE_CLIENT_ID?: () => string;

  /**
   * Entra client secret value for obtaining Store submission access tokens.
   */
  WINDOWS_STORE_CLIENT_SECRET?: () => string;

  /**
   * Package identity name assigned by Partner Center for MSIX.
   */
  WINDOWS_STORE_PACKAGE_IDENTITY_NAME?: () => string;

  /**
   * Exact publisher distinguished name from the MSIX package identity.
   */
  WINDOWS_STORE_PACKAGE_PUBLISHER?: () => string;

  /**
   * Publisher display name registered in Partner Center.
   */
  WINDOWS_STORE_PUBLISHER_DISPLAY_NAME?: () => string;

  //#endregion

  //#region Windows release / WinGet

  /**
   * Community manifest identifier, for example TaonDev.Configurator.
   */
  WINDOWS_WINGET_PACKAGE_ID?: () => string;

  /**
   * GitHub token for creating a fork and submitting manifest updates to
   * microsoft/winget-pkgs.
   */
  WINDOWS_WINGET_GITHUB_TOKEN?: () => string;

  //#endregion

  //#region Windows release / Chocolatey

  /**
   * API key for pushing NuGet packages with choco push.
   */
  WINDOWS_CHOCOLATEY_API_KEY?: () => string;

  /**
   * Push endpoint for the community repository or a private Chocolatey feed.
   */
  WINDOWS_CHOCOLATEY_SOURCE_URL?: () => string;

  //#endregion

  //#region Windows release / Scoop

  /**
   * Git repository containing the custom Scoop bucket or upstream manifest.
   */
  WINDOWS_SCOOP_BUCKET_REPOSITORY?: () => string;

  /**
   * GitHub token for updating the bucket or opening a pull request.
   */
  WINDOWS_SCOOP_GITHUB_TOKEN?: () => string;

  //#endregion

  //#region macOS release / Apple Developer

  /**
   * Apple Developer Team ID used to select the signing team.
   */
  MACOS_RELEASE_TEAM_ID?: () => string;

  /**
   * Existing keychain profile for notarytool as an alternative to API key
   * authentication.
   */
  MACOS_RELEASE_KEYCHAIN_PROFILE?: () => string;

  //#endregion

  //#region macOS release / App Store Connect

  /**
   * App Store Connect team API key ID. Can reuse
   * IOS_APP_STORE_CONNECT_KEY_ID when authorized.
   */
  MACOS_APP_STORE_CONNECT_KEY_ID?: () => string;

  /**
   * Team API issuer ID corresponding to the selected key.
   */
  MACOS_APP_STORE_CONNECT_ISSUER_ID?: () => string;

  /**
   * Raw AuthKey .p8 file contents for uploads and supported notarization
   * operations. Keep separate from Sign in with Apple.
   */
  MACOS_APP_STORE_CONNECT_PRIVATE_KEY?: () => string;

  /**
   * Numeric App Store Connect ID used for app-specific release management.
   */
  MACOS_APP_STORE_CONNECT_APP_ID?: () => string;

  //#endregion

  //#region macOS release / Mac App Store

  /**
   * Base64-encoded Apple Distribution or Mac App Distribution application
   * signing P12 including its private key.
   */
  MACOS_APP_STORE_CERTIFICATE_BASE64?: () => string;

  /**
   * Import password for the application signing P12.
   */
  MACOS_APP_STORE_CERTIFICATE_PASSWORD?: () => string;

  /**
   * Base64-encoded Mac Installer Distribution P12 including its private key
   * for signing the upload PKG.
   */
  MACOS_APP_STORE_INSTALLER_CERTIFICATE_BASE64?: () => string;

  /**
   * Import password for the installer signing P12.
   */
  MACOS_APP_STORE_INSTALLER_CERTIFICATE_PASSWORD?: () => string;

  /**
   * Base64-encoded Mac App Store .provisionprofile matching the bundle ID
   * and entitlements.
   */
  MACOS_APP_STORE_PROVISIONING_PROFILE_BASE64?: () => string;

  //#endregion

  //#region macOS release / Direct distribution

  /**
   * Base64-encoded Developer ID Application P12 including its private key
   * for direct distribution.
   */
  MACOS_DEVELOPER_ID_APPLICATION_CERTIFICATE_BASE64?: () => string;

  /**
   * Import password for the Developer ID Application P12.
   */
  MACOS_DEVELOPER_ID_APPLICATION_CERTIFICATE_PASSWORD?: () => string;

  /**
   * Base64-encoded Developer ID Installer P12 including its private key for
   * standalone PKG installers.
   */
  MACOS_DEVELOPER_ID_INSTALLER_CERTIFICATE_BASE64?: () => string;

  /**
   * Import password for the Developer ID Installer P12.
   */
  MACOS_DEVELOPER_ID_INSTALLER_CERTIFICATE_PASSWORD?: () => string;

  /**
   * Optional Base64-encoded Developer ID profile for capabilities that
   * require one.
   */
  MACOS_DEVELOPER_ID_PROVISIONING_PROFILE_BASE64?: () => string;

  //#endregion

  //#region macOS release / Homebrew Cask

  /**
   * Git repository containing the Homebrew tap.
   */
  MACOS_HOMEBREW_TAP_REPOSITORY?: () => string;

  /**
   * GitHub token for updating the cask or submitting a pull request.
   */
  MACOS_HOMEBREW_GITHUB_TOKEN?: () => string;

  //#endregion

  //#region Linux release / Snap Store

  /**
   * Exact exported Snapcraft login contents for SNAPCRAFT_STORE_CREDENTIALS.
   * Scope to the intended snap and channels.
   */
  LINUX_SNAP_RELEASE_STORE_CREDENTIALS?: () => string;

  //#endregion

  //#region Linux release / Flatpak and Flathub

  /**
   * GitHub token for initial submission or updates to the approved
   * application repository.
   */
  LINUX_FLATHUB_GITHUB_TOKEN?: () => string;

  /**
   * Optional upload token for authorized external builds using flat-manager.
   * Standard Flathub builds use Git.
   */
  LINUX_FLATHUB_UPLOAD_TOKEN?: () => string;

  /**
   * Access token for a separately hosted flat-manager repository.
   */
  LINUX_FLATPAK_REPOSITORY_TOKEN?: () => string;

  //#endregion

  //#region Linux release / Arch Linux AUR

  /**
   * Raw SSH private key registered with AUR for Git pushes. Prefer an
   * existing SSH agent.
   */
  LINUX_AUR_SSH_PRIVATE_KEY?: () => string;

  /**
   * Passphrase for the encrypted SSH private key when imported into an
   * agent.
   */
  LINUX_AUR_SSH_PRIVATE_KEY_PASSPHRASE?: () => string;

  //#endregion

  //#region Linux release / Ubuntu Launchpad PPA

  /**
   * Upload target in ppa:owner/archive form for signed source uploads.
   */
  LINUX_LAUNCHPAD_PPA_TARGET?: () => string;

  /**
   * Personal signing key fingerprint registered with Launchpad. Use a local
   * GPG agent when available.
   */
  LINUX_LAUNCHPAD_GPG_KEY_FINGERPRINT?: () => string;

  /**
   * Optional ASCII-armored private key for signing source uploads in an
   * isolated CI keyring.
   */
  LINUX_LAUNCHPAD_GPG_PRIVATE_KEY?: () => string;

  /**
   * Passphrase for the source upload signing key.
   */
  LINUX_LAUNCHPAD_GPG_PASSPHRASE?: () => string;

  /**
   * SSH private key for SFTP uploads when using SSH authentication without a
   * preconfigured agent.
   */
  LINUX_LAUNCHPAD_SSH_PRIVATE_KEY?: () => string;

  //#endregion

  //#region Linux release / Fedora Copr

  /**
   * Copr account username from the generated client configuration.
   */
  LINUX_COPR_USERNAME?: () => string;

  /**
   * API login from the Copr client configuration.
   */
  LINUX_COPR_LOGIN?: () => string;

  /**
   * API token from the Copr client configuration.
   */
  LINUX_COPR_TOKEN?: () => string;

  /**
   * Copr project in owner/project or @group/project form.
   */
  LINUX_COPR_PROJECT?: () => string;

  //#endregion

  //#region Linux release / openSUSE Build Service

  /**
   * Open Build Service API endpoint used by osc.
   */
  LINUX_OBS_API_URL?: () => string;

  /**
   * Account authorized to update the OBS project.
   */
  LINUX_OBS_USERNAME?: () => string;

  /**
   * Password accepted by the selected OBS instance for osc authentication.
   */
  LINUX_OBS_PASSWORD?: () => string;

  /**
   * Target OBS project name.
   */
  LINUX_OBS_PROJECT?: () => string;

  //#endregion

  //#region Linux release / Self-hosted repositories

  /**
   * APT repository publication destination for Debian, Ubuntu and
   * derivatives.
   */
  LINUX_APT_REPOSITORY_URL?: () => string;

  /**
   * RPM repository publication destination for Fedora, RHEL and compatible
   * distributions.
   */
  LINUX_RPM_REPOSITORY_URL?: () => string;

  /**
   * Binary pacman repository publication destination for Arch-based
   * distributions.
   */
  LINUX_PACMAN_REPOSITORY_URL?: () => string;

  /**
   * Optional raw SSH deployment key for publishing repository files over
   * SSH.
   */
  LINUX_REPOSITORY_SSH_PRIVATE_KEY?: () => string;

  /**
   * Passphrase for the encrypted SSH deployment key.
   */
  LINUX_REPOSITORY_SSH_PASSPHRASE?: () => string;

  /**
   * Optional token for an HTTP repository upload service.
   */
  LINUX_REPOSITORY_UPLOAD_TOKEN?: () => string;

  /**
   * OpenPGP fingerprint selecting the repository or artifact signing key.
   */
  LINUX_RELEASE_GPG_KEY_FINGERPRINT?: () => string;

  /**
   * Optional ASCII-armored private signing key for isolated CI builds.
   * Prefer a local signing agent.
   */
  LINUX_RELEASE_GPG_PRIVATE_KEY?: () => string;

  /**
   * Passphrase for the OpenPGP release signing key.
   */
  LINUX_RELEASE_GPG_PASSPHRASE?: () => string;

  //#endregion

  //#region Linux release / AppImage, Nixpkgs and distribution recipes

  /**
   * Optional GitHub token for AppImage catalog pull requests. Direct
   * AppImage downloads can use the shared release host.
   */
  LINUX_APPIMAGE_GITHUB_TOKEN?: () => string;

  /**
   * GitHub token for submitting Nixpkgs expressions or version updates.
   */
  LINUX_NIXPKGS_GITHUB_TOKEN?: () => string;

  /**
   * Scoped token for a configured downstream packaging Git forge, such as a
   * distribution GitLab instance.
   */
  LINUX_DISTRIBUTION_GIT_TOKEN?: () => string;

  //#endregion
}
//#endregion
