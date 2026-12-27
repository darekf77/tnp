//#region imports
import { spawn, spawnSync } from 'node:child_process'; // @backend
import { execFileSync } from 'node:child_process'; // @backend
import { createHash, randomBytes } from 'node:crypto'; // @backend
import { X509Certificate } from 'node:crypto'; // @backend

import { RenameRule } from 'magic-renamer/src';
import * as plist from 'plist'; // @backend
import {
  UtilsFilesFoldersSync,
  UtilsNetwork,
  _,
  child_process,
  crossPlatformPath,
  fse,
  os,
  path,
} from 'tnp-core/src';
import {
  BaseFeatureForProject,
  Helpers,
  UtilsTypescript,
} from 'tnp-helpers/src';

import { capacitorConfigTs, nativeFolder } from '../../constants';
import { EnvOptions } from '../../options';

import {
  IOS_SIGNING_KEYS,
  IosReleaseSigning,
  MobileLocalInstallDevice,
  MobileReleaseSigning,
  MobileTarget,
  ReleaseCleanup,
} from './artifacts/mobile-app/artifact-mobile-app.models';
import { ArtifactMobileAppUtils } from './artifacts/mobile-app/artifact-mobile-app.utils';
import { Project } from './project';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class NativeIOS extends BaseFeatureForProject<Project> {
  //#region methods / release signing / iOS resolve
  async resolveIosReleaseConfig(
    previous: Record<(typeof IOS_SIGNING_KEYS)[number], string>,
    teamId: string,
  ): Promise<typeof previous> {
    //#region @backendFunc
    const config = { ...previous };
    config.IOS_RELEASE_TEAM_ID = teamId;

    if (!/^[A-Z0-9]{10}$/.test(config.IOS_RELEASE_TEAM_ID.trim())) {
      throw new Error('Invalid IOS_RELEASE_TEAM_ID');
    }
    config.IOS_RELEASE_CERTIFICATE_BASE64 ||=
      await ArtifactMobileAppUtils.askReleaseFile(
        this.project.location,
        'IOS_RELEASE_CERTIFICATE_BASE64',
        'Path to exported Apple Distribution certificate (.p12)',
      );
    config.IOS_RELEASE_CERTIFICATE_PASSWORD ||=
      await ArtifactMobileAppUtils.askReleaseValue(
        'IOS_RELEASE_CERTIFICATE_PASSWORD',
        'Password for the Apple Distribution .p12 certificate',
      );
    config.IOS_RELEASE_PROVISIONING_PROFILE_BASE64 ||=
      await ArtifactMobileAppUtils.askReleaseFile(
        this.project.location,
        'IOS_RELEASE_PROVISIONING_PROFILE_BASE64',
        'Path to App Store provisioning profile (.mobileprovision)',
      );
    return config;
    //#endregion
  }
  //#endregion

  //#region methods / release signing / iOS prepare
  async prepareIosRelease(
    buildOptions: EnvOptions,
    signingDir: string,
    cleanup: ReleaseCleanup,
    teamId: string,
  ): Promise<IosReleaseSigning> {
    //#region @backendFunc
    const originalEnv = fse.readFileSync(this.project.pathFor('env.ts'));
    const masterPassword = await this.project.secretEnv.getMasterPassword();
    const previous = await ArtifactMobileAppUtils.decodeReleaseConfig(
      buildOptions,
      IOS_SIGNING_KEYS,
      masterPassword,
    );
    const config = await this.resolveIosReleaseConfig(previous, teamId);

    const certificatePath = path.join(signingDir, 'distribution.p12');
    const profilePath = path.join(signingDir, 'distribution.mobileprovision');
    const profilePlist = path.join(signingDir, 'profile.plist');
    const keychainPath = path.join(signingDir, 'signing.keychain-db');
    const keychainPassword = randomBytes(32).toString('hex');

    ArtifactMobileAppUtils.writeReleaseBase64(
      config.IOS_RELEASE_CERTIFICATE_BASE64,
      certificatePath,
      'IOS_RELEASE_CERTIFICATE_BASE64',
    );
    ArtifactMobileAppUtils.writeReleaseBase64(
      config.IOS_RELEASE_PROVISIONING_PROFILE_BASE64,
      profilePath,
      'IOS_RELEASE_PROVISIONING_PROFILE_BASE64',
    );

    const xcodeVersion = ArtifactMobileAppUtils.runNativeCommand(
      'xcodebuild',
      ['-version'],
      {
        capture: true,
        label: 'Xcode version check',
      },
    );
    const xcodeMajor = Number(/Xcode\s+(\d+)/.exec(xcodeVersion)?.[1]);

    if (!Number.isInteger(xcodeMajor) || xcodeMajor < 15) {
      throw new Error('iOS release signing requires Xcode 15 or newer');
    }

    const profileXml = ArtifactMobileAppUtils.runNativeCommand(
      'security',
      ['cms', '-D', '-i', profilePath],
      {
        capture: true,
        label: 'iOS provisioning profile validation',
      },
    );
    fse.writeFileSync(profilePlist, profileXml, { mode: 0o600 });

    const readProfile = (key: string): string =>
      ArtifactMobileAppUtils.runNativeCommand(
        '/usr/libexec/PlistBuddy',
        ['-c', `Print :${key}`, profilePlist],
        { capture: true, label: `iOS provisioning profile field ${key}` },
      ).trim();

    const readOptionalProfile = (key: string): string | undefined => {
      try {
        return readProfile(key);
      } catch {
        return undefined;
      }
    };

    const profileUuid = readProfile('UUID');
    const profileTeam = readProfile('TeamIdentifier:0');
    const applicationId = readProfile('Entitlements:application-identifier');
    const profileData = plist.parse(profileXml) as plist.PlistObject;
    const expirationDate = profileData.ExpirationDate;

    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(profileUuid)) {
      throw new Error('Invalid iOS provisioning profile UUID');
    }

    if (profileTeam !== teamId) {
      throw new Error(
        'iOS provisioning profile does not match IOS_RELEASE_TEAM_ID',
      );
    }

    if (
      !(expirationDate instanceof Date) ||
      !Number.isFinite(expirationDate.getTime())
    ) {
      throw new Error(
        `Invalid iOS provisioning profile expiration date: ${String(expirationDate)}`,
      );
    }

    Helpers.info(
      `iOS provisioning profile expires on ${expirationDate.toISOString()}`,
    );

    if (expirationDate.getTime() <= Date.now()) {
      throw new Error(
        `The iOS provisioning profile expired on ${expirationDate.toISOString()}`,
      );
    }

    if (
      readProfile('Entitlements:get-task-allow') !== 'false' ||
      readOptionalProfile('ProvisionedDevices') !== undefined ||
      readOptionalProfile('ProvisionsAllDevices') === 'true'
    ) {
      throw new Error(
        'An App Store distribution provisioning profile is required',
      );
    }

    const bundleId = applicationId.slice(applicationId.indexOf('.') + 1);
    if (!applicationId.includes('.') || !bundleId || bundleId.includes('*')) {
      throw new Error(
        'The App Store provisioning profile must have an explicit bundle ID',
      );
    }

    // A temporary keychain keeps the user's login keychain untouched.
    const security = (args: string[], label: string): string =>
      ArtifactMobileAppUtils.runNativeCommand('security', args, {
        capture: true,
        label,
      });

    // Creating a keychain can itself alter the search list. Snapshot it
    // before creation, and restore it even if certificate import fails.
    const previousKeychains = security(
      ['list-keychains', '-d', 'user'],
      'Read iOS keychain search list',
    )
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => JSON.parse(line) as string);

    cleanup.push(() => {
      security(
        ['list-keychains', '-d', 'user', '-s', ...previousKeychains],
        'Restore macOS keychain search list',
      );
    });

    security(
      ['create-keychain', '-p', keychainPassword, keychainPath],
      'Create temporary iOS signing keychain',
    );

    cleanup.push(() => {
      security(
        ['delete-keychain', keychainPath],
        'Delete temporary iOS signing keychain',
      );
    });

    security(
      ['set-keychain-settings', '-lut', '21600', keychainPath],
      'Configure temporary iOS signing keychain',
    );
    security(
      ['unlock-keychain', '-p', keychainPassword, keychainPath],
      'Unlock temporary iOS signing keychain',
    );
    // console.log(
    //   `config.IOS_RELEASE_CERTIFICATE_PASSWORD="${config.IOS_RELEASE_CERTIFICATE_PASSWORD}"`,
    // );

    // const password = config.IOS_RELEASE_CERTIFICATE_PASSWORD;

    // console.log({
    //   length: password.length,
    //   hasWhitespaceAround: password !== password.trim(),
    //   hasNewline: /[\r\n]/.test(password),
    //   hasNullCharacter: password.includes('\0'),
    //   hasNonAscii: /[^\x20-\x7E]/.test(password),
    // });

    if (/[^\x20-\x7E]/.test(config.IOS_RELEASE_CERTIFICATE_PASSWORD)) {
      Helpers.warn(
        'The iOS distribution certificate password contains non-ASCII ' +
          'characters. macOS certificate import may fail. Consider ' +
          're-exporting the .p12 certificate with an ASCII-only password.',
      );
    }

    // security(
    //   [
    //     'import',
    //     certificatePath,
    //     '-k',
    //     keychainPath,
    //     '-P',
    //     config.IOS_RELEASE_CERTIFICATE_PASSWORD,
    //     '-T',
    //     '/usr/bin/codesign',
    //     '-T',
    //     '/usr/bin/security',
    //   ],
    //   'Import iOS release certificate',
    // );

    const importResult = spawnSync(
      '/usr/bin/security',
      [
        'import',
        certificatePath,
        '-k',
        keychainPath,
        '-f',
        'pkcs12',
        '-P',
        config.IOS_RELEASE_CERTIFICATE_PASSWORD,
        '-T',
        '/usr/bin/codesign',
        '-T',
        '/usr/bin/security',
      ],
      {
        encoding: 'utf8',
        stdio: 'pipe',
      },
    );

    if (importResult.error) {
      throw importResult.error;
    }

    if (importResult.status !== 0) {
      throw new Error(
        [
          `Import iOS release certificate failed (${importResult.status})`,
          importResult.stderr?.trim(),
          importResult.stdout?.trim(),
        ]
          .filter(Boolean)
          .join('\n'),
      );
    }

    security(
      [
        'set-key-partition-list',
        '-S',
        'apple-tool:,apple:,codesign:',
        '-s',
        '-k',
        keychainPassword,
        keychainPath,
      ],
      'Allow non-interactive iOS signing',
    );

    const identities = security(
      ['find-identity', '-v', '-p', 'codesigning', keychainPath],
      'Validate Apple Distribution certificate and private key',
    );

    const profileCertificatesXml = ArtifactMobileAppUtils.runNativeCommand(
      'plutil',
      ['-extract', 'DeveloperCertificates', 'xml1', '-o', '-', profilePlist],
      {
        capture: true,
        label: 'Read provisioning profile signing certificates',
      },
    );

    const allowedIdentities = new Set(
      Array.from(
        profileCertificatesXml.matchAll(/<data>([\s\S]*?)<\/data>/g),
        match =>
          createHash('sha1')
            .update(Buffer.from(match[1].replace(/\s/g, ''), 'base64'))
            .digest('hex')
            .toUpperCase(),
      ),
    );

    const identity = Array.from(
      identities.matchAll(
        /\b([0-9A-F]{40})\s+"(?:Apple Distribution|iPhone Distribution):[^"]+"/gi,
      ),
      match => match[1].toUpperCase(),
    ).find(fingerprint => allowedIdentities.has(fingerprint));

    console.log({
      identities,
      allowedIdentities: Array.from(allowedIdentities),
      identity,
    });

    console.log(
      'All signing identities:',
      security(
        ['find-identity', '-p', 'codesigning', keychainPath],
        'Read all iOS signing identities',
      ),
    );

    if (!identity) {
      throw new Error(
        'The iOS certificate is invalid, missing its private key, or is not included in the provisioning profile',
      );
    }

    await ArtifactMobileAppUtils.persistReleaseConfig(
      this.project.pathFor('env.ts'),
      buildOptions,
      IOS_SIGNING_KEYS,
      previous,
      config,
      masterPassword,
      signingDir,
      originalEnv,
    );

    return {
      target: 'ios',
      teamId,
      keychainPath,
      profilePath,
      profileUuid,
      bundleId,
      identity,
      xcodeMajor,
      previousKeychains,
    };
    //#endregion
  }
  //#endregion

  //#region methods / release signing / iOS build
  buildIosRelease(
    signing: IosReleaseSigning,
    signingDir: string,
    outputDir: string,
    cleanup: ReleaseCleanup,
  ): void {
    //#region @backendFunc
    const iosDir = this.project.pathFor('native/ios/App');
    const workspace = path.join(iosDir, 'App.xcworkspace');
    const projectFile = path.join(iosDir, 'App.xcodeproj');

    if (!fse.existsSync(workspace) && !fse.existsSync(projectFile)) {
      throw new Error('iOS Xcode project not found. Run Capacitor init first.');
    }

    const archivePath = path.join(signingDir, 'App.xcarchive');
    const exportOptionsPath = path.join(signingDir, 'ExportOptions.plist');

    const projectArgs = fse.existsSync(workspace)
      ? ['-workspace', workspace]
      : ['-project', projectFile];

    const baseArgs = [
      ...projectArgs,
      '-scheme',
      'App',
      '-configuration',
      'Release',
      '-destination',
      'generic/platform=iOS',
      '-derivedDataPath',
      path.join(signingDir, 'DerivedData'),
    ];

    // Detect the Bundle ID from the native project, not from assumptions
    // about the project's npm package name or Capacitor configuration.
    const settings = JSON.parse(
      ArtifactMobileAppUtils.runNativeCommand(
        'xcodebuild',
        [...baseArgs, '-showBuildSettings', '-json'],
        { cwd: iosDir, capture: true, label: 'Read iOS app build settings' },
      ),
    ) as Array<{
      target: string;
      buildSettings: Record<string, string>;
    }>;

    const app = settings.find(setting => setting.target === 'App');

    if (app?.buildSettings.PRODUCT_BUNDLE_IDENTIFIER !== signing.bundleId) {
      throw new Error(
        'The iOS app Bundle ID does not match the provisioning profile',
      );
    }

    const profileDirectory = path.join(
      os.homedir(),
      signing.xcodeMajor >= 16
        ? 'Library/Developer/Xcode/UserData/Provisioning Profiles'
        : 'Library/MobileDevice/Provisioning Profiles',
    );

    // Xcode requires installed profiles in its user profile directory.
    // Never overwrite or remove a profile that already belonged to the user.
    fse.mkdirSync(profileDirectory, { recursive: true });
    const installedProfile = path.join(
      profileDirectory,
      `${signing.profileUuid}.mobileprovision`,
    );

    try {
      fse.copyFileSync(
        signing.profilePath,
        installedProfile,
        fse.constants.COPYFILE_EXCL,
      );
      cleanup.push(() => {
        if (
          fse.existsSync(installedProfile) &&
          fse
            .readFileSync(installedProfile)
            .equals(fse.readFileSync(signing.profilePath))
        ) {
          fse.unlinkSync(installedProfile);
        }
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }

      if (
        !fse
          .readFileSync(installedProfile)
          .equals(fse.readFileSync(signing.profilePath))
      ) {
        throw new Error(
          'A different iOS provisioning profile already uses the same UUID',
        );
      }
    }

    // Make the temporary identity available to archive and export.
    ArtifactMobileAppUtils.runNativeCommand(
      'security',
      [
        'list-keychains',
        '-d',
        'user',
        '-s',
        signing.keychainPath,
        ...signing.previousKeychains,
      ],
      { capture: true, label: 'Enable temporary iOS signing keychain' },
    );

    // Limit the provisioning profile to the Capacitor App target, rather
    // than applying an app provisioning profile to SPM/CocoaPods targets.
    const signingArgs = [
      'CODE_SIGN_STYLE=Manual',
      `DEVELOPMENT_TEAM=${signing.teamId}`,
      'CODE_SIGN_IDENTITY=$(TAON_IDENTITY_$(TARGET_NAME))',
      `TAON_IDENTITY_App=${signing.identity}`,
      'PROVISIONING_PROFILE_SPECIFIER=$(TAON_PROFILE_$(TARGET_NAME))',
      `TAON_PROFILE_App=${signing.profileUuid}`,
      'PROVISIONING_PROFILE=$(TAON_PROFILE_UUID_$(TARGET_NAME))',
      `TAON_PROFILE_UUID_App=${signing.profileUuid}`,
    ];

    ArtifactMobileAppUtils.runNativeCommand(
      'xcodebuild',
      [...baseArgs, ...signingArgs, '-archivePath', archivePath, 'archive'],
      { cwd: iosDir, label: 'iOS signed release archive' },
    );

    // Export a locally signed App Store IPA; uploading is a separate step.
    const xml = (value: string): string =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    fse.writeFileSync(
      exportOptionsPath,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>${signing.xcodeMajor >= 16 ? 'app-store-connect' : 'app-store'}</string>
  <key>destination</key>
  <string>export</string>
  <key>signingStyle</key>
  <string>manual</string>
  <key>teamID</key>
  <string>${xml(signing.teamId)}</string>
  <key>signingCertificate</key>
  <string>${xml(signing.identity)}</string>
  <key>provisioningProfiles</key>
  <dict>
    <key>${xml(signing.bundleId)}</key>
    <string>${xml(signing.profileUuid)}</string>
  </dict>
  <key>manageAppVersionAndBuildNumber</key>
  <false/>
</dict>
</plist>
`,
      { mode: 0o600 },
    );

    ArtifactMobileAppUtils.runNativeCommand(
      'xcodebuild',
      [
        '-exportArchive',
        '-archivePath',
        archivePath,
        '-exportOptionsPlist',
        exportOptionsPath,
        '-exportPath',
        outputDir,
      ],
      { cwd: iosDir, label: 'Export signed App Store IPA' },
    );

    ArtifactMobileAppUtils.findReleaseFile(outputDir, '.ipa');
    //#endregion
  }
  //#endregion

  //#region methods / local install / iOS build
  buildIosLocalInstallApp(
    device: MobileLocalInstallDevice,
    derivedDataPath: string,
    teamId?: string,
  ): string {
    //#region @backendFunc
    const iosDir = this.project.pathFor('native/ios/App');
    const workspace = path.join(iosDir, 'App.xcworkspace');
    const projectFile = path.join(iosDir, 'App.xcodeproj');

    if (!fse.existsSync(workspace) && !fse.existsSync(projectFile)) {
      throw new Error('iOS Xcode project not found. Run Capacitor init first.');
    }

    const simulator = device.kind === 'ios-simulator';

    const auth: string[] = [];
    if (!simulator) {
      const keyPath = process.env.IOS_APP_STORE_CONNECT_KEY_PATH?.trim();
      const keyId = process.env.IOS_APP_STORE_CONNECT_KEY_ID?.trim();
      const issuer = process.env.IOS_APP_STORE_CONNECT_ISSUER_ID?.trim();
      if (keyPath || keyId || issuer) {
        if (
          !keyPath ||
          !keyId ||
          !issuer ||
          !fse.existsSync(path.resolve(keyPath))
        ) {
          throw new Error(
            'Set IOS_APP_STORE_CONNECT_KEY_PATH to an existing .p8 file and supply IOS_APP_STORE_CONNECT_KEY_ID and IOS_APP_STORE_CONNECT_ISSUER_ID.',
          );
        }
        auth.push(
          '-authenticationKeyPath',
          path.resolve(keyPath),
          '-authenticationKeyID',
          keyId,
          '-authenticationKeyIssuerID',
          issuer,
        );
      }
      if (teamId && !/^[A-Z0-9]{10}$/.test(teamId)) {
        throw new Error(
          'Invalid IOS_RELEASE_TEAM_ID. Expected 10 uppercase letters or digits.',
        );
      }
    }

    // Reuse the production web assets already synced by buildPartial.
    // App Store distribution profiles cannot install on physical devices,
    // and an iphoneos binary cannot run in an iOS simulator.
    const args = [
      ...(fse.existsSync(workspace)
        ? ['-workspace', workspace]
        : ['-project', projectFile]),
      '-scheme',
      'App',
      '-configuration',
      'Release',
      '-destination',
      `platform=${simulator ? 'iOS Simulator' : 'iOS'},id=${device.id}`,
      '-derivedDataPath',
      derivedDataPath,
      ...(simulator
        ? ['CODE_SIGNING_ALLOWED=NO', 'CODE_SIGNING_REQUIRED=NO']
        : [
            '-allowProvisioningUpdates',
            '-allowProvisioningDeviceRegistration',
            ...auth,
            'CODE_SIGN_STYLE=Automatic',
            'CODE_SIGN_IDENTITY=Apple Development',
            'PROVISIONING_PROFILE=',
            'PROVISIONING_PROFILE_SPECIFIER=',
            ...(teamId ? [`DEVELOPMENT_TEAM=${teamId}`] : []),
          ]),
    ];

    Helpers.info(`Building iOS Release app for ${device.name}...`);

    ArtifactMobileAppUtils.runNativeCommand('xcodebuild', [...args, 'build'], {
      cwd: iosDir,
      label: simulator
        ? `iOS simulator Release build for ${device.name}`
        : `iOS Release build for ${device.name} (check IOS_RELEASE_TEAM_ID, Apple account or team API key, and device pairing)`,
    });

    const settings = JSON.parse(
      ArtifactMobileAppUtils.runNativeCommand(
        'xcodebuild',
        [...args, '-showBuildSettings', '-json'],
        {
          cwd: iosDir,
          capture: true,
          label: 'Read installable iOS app location',
        },
      ),
    ) as Array<{
      target: string;
      buildSettings: Record<string, string>;
    }>;

    const app = settings.find(
      setting => setting.target === 'App',
    )?.buildSettings;
    const directory = app?.TARGET_BUILD_DIR;
    const wrapper = app?.WRAPPER_NAME;

    if (!directory || !wrapper || !wrapper.endsWith('.app')) {
      throw new Error('Could not locate the built iOS application');
    }

    const appPath = path.join(directory, wrapper);

    if (!fse.existsSync(appPath) || !fse.statSync(appPath).isDirectory()) {
      throw new Error(`iOS application bundle not found: ${appPath}`);
    }

    return appPath;
    //#endregion
  }
  //#endregion

  //#region methods / local install / iOS
  async installIosLocally(
    teamId?: string,
    outputDir?: string,
  ): Promise<boolean> {
    //#region @backendFunc
    if (process.platform !== 'darwin') {
      throw new Error('Installing iOS applications requires macOS and Xcode');
    }

    const devices = await ArtifactMobileAppUtils.selectDevices('ios');

    if (!devices.length) {
      return false;
    }

    // Keep DerivedData temporary even when retaining the signed app.
    const root = fse.mkdtempSync(path.join(os.tmpdir(), 'taon-ios-install-'));

    try {
      for (const [index, device] of devices.entries()) {
        const simulator = device.kind === 'ios-simulator';

        await ArtifactMobileAppUtils.prepareLocalDevice(device);

        const appPath = this.buildIosLocalInstallApp(
          device,
          path.join(root, String(index)),
          teamId,
        );

        const bundleId = ArtifactMobileAppUtils.runNativeCommand(
          '/usr/bin/plutil',
          [
            '-extract',
            'CFBundleIdentifier',
            'raw',
            '-o',
            '-',
            path.join(appPath, 'Info.plist'),
          ],
          { capture: true, label: 'Read built iOS bundle identifier' },
        ).trim();
        if (!bundleId) {
          throw new Error('Missing CFBundleIdentifier in built app');
        }
        if (outputDir) {
          const destination = path.join(outputDir, String(index));
          fse.mkdirSync(destination, { recursive: true });
          ArtifactMobileAppUtils.runNativeCommand(
            '/usr/bin/ditto',
            [appPath, path.join(destination, path.basename(appPath))],
            { label: 'Retain local iOS Release app' },
          );
        }

        Helpers.info(
          `Installing ${path.basename(appPath)} on ${device.name}...`,
        );

        if (simulator) {
          ArtifactMobileAppUtils.runNativeCommand(
            'xcrun',
            ['simctl', 'install', device.id, appPath],
            {
              label: `iOS simulator installation on ${device.name}`,
            },
          );
        } else {
          ArtifactMobileAppUtils.runNativeCommand(
            'xcrun',
            [
              'devicectl',
              'device',
              'install',
              'app',
              '--device',
              device.id,
              appPath,
            ],
            {
              label: `iOS device installation on ${device.name} (check Developer Mode and Xcode signing if it fails)`,
            },
          );
        }

        ArtifactMobileAppUtils.runNativeCommand(
          'xcrun',
          simulator
            ? ['simctl', 'launch', device.id, bundleId]
            : [
                'devicectl',
                'device',
                'process',
                'launch',
                '--device',
                device.id,
                bundleId,
              ],
          {
            label: `Launch ${bundleId} on ${device.name} (unlock device and check Developer Mode and developer trust)`,
          },
        );
        Helpers.info(`Installed and launched on ${device.name}.`);
      }

      return true;
    } finally {
      fse.rmSync(root, { recursive: true, force: true });
    }
    //#endregion
  }
  //#endregion

  //#region methods / inject team id
  async injectTeamId(teamId: string): Promise<void> {
    //#region @backendFunc
    teamId = teamId.trim();

    const projectFile = this.project.pathFor(
      'native/ios/App/App.xcodeproj/project.pbxproj',
    );
    const content = fse.readFileSync(projectFile, 'utf8');

    if (!content.endsWith('\n')) {
      fse.writeFileSync(projectFile, content + '\n');
    }

    if (!/^[A-Z0-9]{10}$/.test(teamId)) {
      throw new Error(`Invalid Apple Team ID: ${teamId}`);
    }

    const xcode = require('xcode');
    const pbx = xcode.project(projectFile);

    pbx.parseSync();

    if (!pbx.pbxTargetByName('App')) {
      throw new Error('Cannot find iOS App target');
    }

    pbx.updateBuildProperty('DEVELOPMENT_TEAM', teamId, undefined, 'App');

    await fse.writeFile(projectFile, pbx.writeSync().trimEnd() + '\n');
    //#endregion
  }
  //#endregion

  //#region update plist google login
  updatePlistGoogleLogin(envOptions: EnvOptions): void {
    //#region @backendFunc
    if (process.platform !== 'darwin') {
      return;
    }
    const clientId =
      envOptions.config?.GOOGLE_LOGIN_CLIENT_ID_CAPACITOR_IOS?.trim();

    if (!clientId) {
      return;
    }

    if (!clientId.endsWith('.apps.googleusercontent.com')) {
      Helpers.warn(`Invalid Google OAuth iOS client ID: ${clientId}`);
      return;
    }

    const reversedClientId = clientId.split('.').reverse().join('.');

    const plistPath = path.join(
      this.project.location,
      'native/ios/App/App/Info.plist',
    );

    if (!fse.existsSync(plistPath)) {
      Helpers.warn(`Missing Info.plist at ${plistPath}`);
      return;
    }

    const content = fse.readFileSync(plistPath, 'utf8');
    const data = plist.parse(content) as plist.PlistObject;

    type UrlType = {
      CFBundleURLName?: string;
      CFBundleURLSchemes?: string[];
      CFBundleTypeRole?: string;
    };

    const urlTypes = (data.CFBundleURLTypes || []) as UrlType[];

    const googleSchemePrefix = 'com.googleusercontent.apps.';

    // Skip if already configured.
    if (
      urlTypes.some(entry =>
        entry.CFBundleURLSchemes?.includes(reversedClientId),
      )
    ) {
      return;
    }

    // Remove outdated Google schemes while preserving unrelated schemes.
    for (const entry of urlTypes) {
      if (entry.CFBundleURLSchemes) {
        entry.CFBundleURLSchemes = entry.CFBundleURLSchemes.filter(
          scheme => !scheme.startsWith(googleSchemePrefix),
        );
      }
    }

    const updatedUrlTypes = urlTypes.filter(
      entry => !entry.CFBundleURLSchemes || entry.CFBundleURLSchemes.length > 0,
    );

    updatedUrlTypes.push({
      CFBundleTypeRole: 'Editor',
      CFBundleURLSchemes: [reversedClientId],
    });

    // @ts-ignore
    data.CFBundleURLTypes = updatedUrlTypes as plist.PlistValue[];

    fse.writeFileSync(plistPath, `${plist.build(data)}\n`, 'utf8');

    Helpers.info(`Configured iOS Google Login URL scheme: ${reversedClientId}`);
    //#endregion
  }
  //#endregion

  //#region update apple login entitlements
  updateAppleLoginEntitlements(): void {
    //#region @backend
    const projectPath = this.project.pathFor(
      'native/ios/App/App.xcodeproj/project.pbxproj',
    );

    const content = fse.readFileSync(projectPath, 'utf8');

    if (content.includes('CODE_SIGN_ENTITLEMENTS')) {
      return;
    }

    const updatedContent = content.replace(
      /^([ \t]*)PRODUCT_BUNDLE_IDENTIFIER\s*=/gm,
      '$1CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\n$1PRODUCT_BUNDLE_IDENTIFIER =',
    );

    fse.writeFileSync(projectPath, updatedContent);
    //#endregion
  }
  //#endregion
}
