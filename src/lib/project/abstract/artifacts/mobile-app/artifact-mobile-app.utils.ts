//#region imports
import { spawn, spawnSync } from 'node:child_process'; // @backend
import { execFileSync } from 'node:child_process'; // @backend
import { createHash, randomBytes } from 'node:crypto'; // @backend
import { X509Certificate } from 'node:crypto'; // @backend

import {
  decodeEnv,
  encodeEnv,
  fse,
  Helpers,
  os,
  path,
  UtilsSecretEnv,
  UtilsTerminal,
} from 'tnp-core/src';
import { UtilsTypescript } from 'tnp-helpers/src';

import type { EnvOptions } from '../../../../options';
import type { Project } from '../../project';

import {
  ANDROID_SIGNING_KEYS,
  IOS_SIGNING_KEYS,
} from './artifact-mobile-app.models';
import type {
  AndroidAdbDevice,
  AndroidLocalDevice,
  AndroidReleaseSigning,
  IosReleaseSigning,
  MobileDeviceSelectionOptions,
  MobileLocalInstallDevice,
  MobileNativeCommandOptions,
  MobileReleaseSigning,
  MobileSigningKey,
  MobileTarget,
  ReleaseCleanup,
} from './artifact-mobile-app.models';
//#endregion

export namespace ArtifactMobileAppUtils {
  //#region methods / release signing / decode configuration
  export async function decodeReleaseConfig<K extends MobileSigningKey>(
    buildOptions: EnvOptions,
    keys: readonly K[],
    masterPassword: string,
  ): Promise<Record<K, string>> {
    //#region @backendFunc
    const result = {} as Record<K, string>;

    for (const key of keys) {
      const entry = buildOptions.config?.[key];
      if (entry === undefined || entry === null) {
        result[key] = '';
        continue;
      }
      if (typeof entry !== 'function') {
        throw new Error(`Invalid mobile release configuration type: ${key}`);
      }

      let decoded: string;
      try {
        const value = await entry();
        if (typeof value !== 'string') {
          throw new Error('Expected string');
        }
        // Missing and empty values are first-release placeholders.
        decoded = value.trim() ? await decodeEnv(value, masterPassword) : '';
      } catch {
        // Invalid existing ciphertext is NOT a missing credential.
        throw new Error(`Cannot decode mobile release configuration: ${key}`);
      }

      if (typeof decoded !== 'string' || decoded.includes('\0')) {
        throw new Error(`Invalid mobile release configuration: ${key}`);
      }
      result[key] = decoded.trim() ? decoded : '';
    }

    return result;
    //#endregion
  }
  //#endregion

  //#region methods / release signing / input
  export async function askReleaseValue(
    key: MobileSigningKey,
    question: string,
  ): Promise<string> {
    //#region @backendFunc
    const value = await UtilsTerminal.input({ question, required: true });
    if (typeof value !== 'string' || !value.trim() || value.includes('\0')) {
      throw new Error(`Missing mobile release configuration: ${key}`);
    }
    // Passwords are deliberately not trimmed.
    return value;
    //#endregion
  }
  //#endregion

  //#region methods / release signing / input file
  export async function askReleaseFile(
    project: Project,
    key: MobileSigningKey,
    question: string,
  ): Promise<string> {
    //#region @backendFunc
    let file = (await askReleaseValue(key, question)).trim();
    // Support pasted paths, quotes, home directories and spaces on all OSes.
    if (
      (file.startsWith('"') && file.endsWith('"')) ||
      (file.startsWith("'") && file.endsWith("'"))
    ) {
      file = file.slice(1, -1);
    }
    if (file.startsWith('~/') || file.startsWith('~\\')) {
      file = path.join(os.homedir(), file.slice(2));
    }
    file = path.resolve(project.location, file);

    try {
      if (!fse.statSync(file).isFile()) {
        throw new Error('Not a file');
      }
      const contents = fse.readFileSync(file);
      if (!contents.length) {
        throw new Error('Empty file');
      }
      return contents.toString('base64');
    } catch {
      throw new Error(`Cannot read credential file for ${key}`);
    }
    //#endregion
  }
  //#endregion

  //#region methods / release signing / persist credentials
  export async function persistReleaseConfig<K extends MobileSigningKey>(
    project: Project,
    buildOptions: EnvOptions,
    keys: readonly K[],
    previous: Record<K, string>,
    resolved: Record<K, string>,
    masterPassword: string,
    signingDir: string,
    originalEnv: Buffer,
  ): Promise<void> {
    //#region @backendFunc
    const missing = keys.filter(key => !previous[key]);
    if (!missing.length) {
      return;
    }
    // Encrypt all new values before touching env.ts. Never persist plaintext
    // or accidentally overwrite an existing (possibly published) upload key.
    const encrypted = {} as Record<K, string>;
    if (!masterPassword?.trim()) {
      throw new Error(
        'A Taon master password is required to save mobile signing credentials',
      );
    }
    for (const key of missing) {
      if (!resolved[key]) {
        throw new Error(`Missing mobile release configuration: ${key}`);
      }
      try {
        const value = await encodeEnv(resolved[key], masterPassword);
        if (
          typeof value !== 'string' ||
          value === resolved[key] ||
          !value.startsWith(UtilsSecretEnv.TAON_ENCRYPTED_START)
        ) {
          throw new Error('Encryption round trip failed (encoded fail)');
        }
        const decoededVal = await decodeEnv(value, masterPassword);
        if (decoededVal !== resolved[key]) {
          throw new Error('Encryption round trip failed (decode fail)');
        }
        encrypted[key] = value;
      } catch (err) {
        console.log(err);
        throw new Error(`Cannot encrypt mobile release configuration: ${key}`);
      }
    }

    const envPath = project.pathFor('env.ts');
    const realEnvPath = fse.realpathSync(envPath);
    // Stage changes together: if any setter fails, the original env.ts stays
    // intact. The signing directory is project-local and removed in finally.
    const stagedEnvPath = path.join(signingDir, 'env.ts');
    if (!fse.readFileSync(realEnvPath).equals(originalEnv)) {
      throw new Error(
        'env.ts was modified during signing setup. Restart the release.',
      );
    }
    fse.writeFileSync(stagedEnvPath, originalEnv, { mode: 0o600, flag: 'wx' });
    try {
      for (const key of missing) {
        UtilsTypescript.setValueToVariableInTsFile(
          stagedEnvPath,
          key,
          `() => ${JSON.stringify(encrypted[key])}`,
          {
            objectPath: ['env', 'config'],
            useRawStringValue: true,
            onlyIfEmpty: true,
          },
        );
      }
      if (!fse.readFileSync(realEnvPath).equals(originalEnv)) {
        throw new Error(
          'env.ts was modified during signing setup. Restart the release.',
        );
      }
      if (process.platform !== 'win32') {
        fse.chmodSync(stagedEnvPath, fse.statSync(realEnvPath).mode & 0o777);
      }
      fse.renameSync(stagedEnvPath, realEnvPath);
    } finally {
      fse.rmSync(stagedEnvPath, { force: true });
    }

    // Keep the in-memory EnvOptions in exactly the same encrypted form as
    // env.ts, so downstream decodeEnv calls and clone() see the new values.
    buildOptions.config ??= {} as EnvOptions['config'];
    for (const key of missing) {
      buildOptions.config[key] = () => encrypted[key];
    }
    Helpers.info(
      `Saved encrypted mobile signing configuration in env.ts: ${missing.join(', ')}`,
    );
    //#endregion
  }
  //#endregion

  //#region methods / release signing / Android key generation
  export function generateAndroidKeystore(
    signingDir: string,
    password: string,
    alias: string,
  ): string {
    //#region @backendFunc
    const keytoolName =
      process.platform === 'win32' ? 'keytool.exe' : 'keytool';
    const keytool = process.env.JAVA_HOME
      ? path.join(process.env.JAVA_HOME, 'bin', keytoolName)
      : keytoolName;
    const file = path.join(signingDir, 'generated-upload.p12');

    // No password in argv, shell commands, terminal output or history.
    runNativeCommand(
      keytool,
      [
        '-genkeypair',
        '-noprompt',
        '-keystore',
        file,
        '-storetype',
        'PKCS12',
        '-alias',
        alias,
        '-keyalg',
        'RSA',
        '-keysize',
        '2048',
        '-validity',
        '10000',
        '-dname',
        'CN=Taon Android Upload Key',
        '-storepass:env',
        'TAON_ANDROID_GENERATED_PASSWORD',
        '-keypass:env',
        'TAON_ANDROID_GENERATED_PASSWORD',
      ],
      {
        capture: true,
        label: 'Generate Android upload keystore (JDK keytool)',
        env: { ...process.env, TAON_ANDROID_GENERATED_PASSWORD: password },
      },
    );

    try {
      return fse.readFileSync(file).toString('base64');
    } finally {
      fse.rmSync(file, { force: true });
    }
    //#endregion
  }
  //#endregion

  //#region methods / release signing / Android resolve
  export async function resolveAndroidReleaseConfig(
    previous: Record<(typeof ANDROID_SIGNING_KEYS)[number], string>,
    signingDir: string,
  ): Promise<typeof previous> {
    //#region @backendFunc
    const config = { ...previous };
    if (!config.ANDROID_RELEASE_KEYSTORE_BASE64) {
      Helpers.info(
        'No Android upload keystore configured. Generating a new key. For an already published app, restore its existing upload key instead.',
      );
      const password =
        config.ANDROID_RELEASE_KEYSTORE_PASSWORD ||
        config.ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD ||
        randomBytes(32).toString('hex');
      if (
        config.ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD &&
        config.ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD !== password
      ) {
        throw new Error(
          'A new PKCS12 keystore requires matching store and alias passwords',
        );
      }
      config.ANDROID_RELEASE_KEYSTORE_PASSWORD = password;
      config.ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD = password;
      config.ANDROID_RELEASE_KEYSTORE_ALIAS ||= 'upload';
      config.ANDROID_RELEASE_KEYSTORE_BASE64 = generateAndroidKeystore(
        signingDir,
        password,
        config.ANDROID_RELEASE_KEYSTORE_ALIAS,
      );
    } else {
      // An existing keystore is never regenerated; missing metadata must be
      // supplied by the user (JKS can have different key/store passwords).
      config.ANDROID_RELEASE_KEYSTORE_PASSWORD ||= await askReleaseValue(
        'ANDROID_RELEASE_KEYSTORE_PASSWORD',
        'Existing Android upload keystore password',
      );
      config.ANDROID_RELEASE_KEYSTORE_ALIAS ||= await askReleaseValue(
        'ANDROID_RELEASE_KEYSTORE_ALIAS',
        'Existing Android upload key alias (usually upload)',
      );
      config.ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD ||= await askReleaseValue(
        'ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD',
        'Existing Android upload key password (for PKCS12, normally the keystore password)',
      );
    }
    return config;
    //#endregion
  }
  //#endregion

  //#region methods / release signing / iOS resolve
  export async function resolveIosReleaseConfig(
    project: Project,
    previous: Record<(typeof IOS_SIGNING_KEYS)[number], string>,
  ): Promise<typeof previous> {
    //#region @backendFunc
    const config = { ...previous };
    config.IOS_RELEASE_TEAM_ID ||= (
      await askReleaseValue(
        'IOS_RELEASE_TEAM_ID',
        'Apple Developer Team ID (10 characters)',
      )
    ).trim();
    if (!/^[A-Z0-9]{10}$/.test(config.IOS_RELEASE_TEAM_ID.trim())) {
      throw new Error('Invalid IOS_RELEASE_TEAM_ID');
    }
    config.IOS_RELEASE_CERTIFICATE_BASE64 ||= await askReleaseFile(
      project,
      'IOS_RELEASE_CERTIFICATE_BASE64',
      'Path to exported Apple Distribution certificate (.p12)',
    );
    config.IOS_RELEASE_CERTIFICATE_PASSWORD ||= await askReleaseValue(
      'IOS_RELEASE_CERTIFICATE_PASSWORD',
      'Password for the Apple Distribution .p12 certificate',
    );
    config.IOS_RELEASE_PROVISIONING_PROFILE_BASE64 ||= await askReleaseFile(
      project,
      'IOS_RELEASE_PROVISIONING_PROFILE_BASE64',
      'Path to App Store provisioning profile (.mobileprovision)',
    );
    return config;
    //#endregion
  }
  //#endregion

  //#region methods / release signing / write base64
  export function writeReleaseBase64(
    value: string,
    destination: string,
    key: MobileSigningKey,
  ): void {
    //#region @backendFunc
    const normalized = value.replace(/\s/g, '');
    const binary = Buffer.from(normalized, 'base64');

    // Buffer.from() is forgiving, so explicitly reject malformed base64.
    if (
      !/^[A-Za-z0-9+/]+={0,2}$/.test(normalized) ||
      binary.length === 0 ||
      binary.toString('base64').replace(/=+$/, '') !==
        normalized.replace(/=+$/, '') ||
      (normalized.includes('=') && normalized.length % 4 !== 0)
    ) {
      throw new Error(`Invalid base64 mobile release configuration: ${key}`);
    }

    fse.writeFileSync(destination, binary, { mode: 0o600, flag: 'wx' });
    //#endregion
  }
  //#endregion

  //#region methods / release signing / run native command
  export function runNativeCommand(
    executable: string,
    args: string[],
    options: MobileNativeCommandOptions = {},
  ): string {
    //#region @backendFunc
    const label = options.label ?? executable;

    // Avoid shell interpolation and never log the arguments: security(1)
    // requires certain passwords as individual arguments on macOS.
    const result = spawnSync(executable, args, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      encoding: 'utf8',
      stdio: options.capture
        ? ['ignore', 'pipe', 'pipe']
        : ['ignore', 'inherit', 'inherit'],
      maxBuffer: 32 * 1024 * 1024,
      windowsVerbatimArguments: options.windowsVerbatimArguments,
      windowsHide: true,
      timeout: options.timeout,
    });

    if (result.error || result.status !== 0) {
      const reason = result.error
        ? ((result.error as NodeJS.ErrnoException).code ?? 'spawn error')
        : (result.signal ?? `exit code ${result.status}`);

      // Do not include the spawn error object or captured stderr. Either
      // could contain credentials, especially from keychain commands.
      throw new Error(`${label} failed (${reason})`);
    }

    return result.stdout ?? '';
    //#endregion
  }
  //#endregion

  //#region methods / release signing / prepare
  export async function prepareReleaseSigning(
    project: Project,
    target: MobileTarget,
    buildOptions: EnvOptions,
    signingDir: string,
    cleanup: ReleaseCleanup,
  ): Promise<MobileReleaseSigning> {
    //#region @backendFunc
    if (target === 'android') {
      return prepareAndroidRelease(project, buildOptions, signingDir);
    }

    return prepareIosRelease(project, buildOptions, signingDir, cleanup);
    //#endregion
  }
  //#endregion

  //#region methods / release signing / Android prepare
  export async function prepareAndroidRelease(
    project: Project,
    buildOptions: EnvOptions,
    signingDir: string,
  ): Promise<AndroidReleaseSigning> {
    //#region @backendFunc
    const originalEnv = fse.readFileSync(project.pathFor('env.ts'));
    const masterPassword = await project.secretEnv.getMasterPassword();
    const previous = await decodeReleaseConfig(
      buildOptions,
      ANDROID_SIGNING_KEYS,
      masterPassword,
    );
    const config = await resolveAndroidReleaseConfig(previous, signingDir);

    const signing: AndroidReleaseSigning = {
      target: 'android',
      keystorePath: path.join(signingDir, 'release.keystore'),
      storePassword: config.ANDROID_RELEASE_KEYSTORE_PASSWORD,
      alias: config.ANDROID_RELEASE_KEYSTORE_ALIAS,
      keyPassword: config.ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD,
      validatorPath: path.join(signingDir, 'TaonAndroidSigningCheck.java'),
    };

    writeReleaseBase64(
      config.ANDROID_RELEASE_KEYSTORE_BASE64,
      signing.keystorePath,
      'ANDROID_RELEASE_KEYSTORE_BASE64',
    );

    // JDK source-file mode (JDK 11+) checks the actual private-key
    // password. keytool may ignore a different key password for PKCS12.
    // The same helper verifies the finished AAB against this exact certificate.
    fse.writeFileSync(
      signing.validatorPath,
      `import java.io.File;
import java.io.InputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.jar.JarFile;
import java.util.Locale;

class TaonAndroidSigningCheck {
  public static void main(String[] args) throws Exception {
    var keystore = KeyStore.getInstance(
      new File(System.getenv("TAON_ANDROID_KEYSTORE")),
      System.getenv("TAON_ANDROID_STORE_PASSWORD").toCharArray()
    );
    var alias = System.getenv("TAON_ANDROID_KEY_ALIAS");
    var key = keystore.getKey(
      alias, System.getenv("TAON_ANDROID_KEY_PASSWORD").toCharArray()
    );
    if (!(key instanceof PrivateKey)) {
      throw new IllegalStateException("Alias is not a private key");
    }
    var certificate = (X509Certificate) keystore.getCertificate(alias);
    if (certificate == null) {
      throw new IllegalStateException("Missing signing certificate");
    }
    certificate.checkValidity();

    if (args.length == 0) return;

    // Reading every entry forces JarFile to verify its signature.
    try (var jar = new JarFile(args[0], true)) {
      var entries = jar.entries();
      int verified = 0;
      byte[] buffer = new byte[65536];

      while (entries.hasMoreElements()) {
        var entry = entries.nextElement();
        if (entry.isDirectory()) continue;
        var name = entry.getName().toUpperCase(Locale.ROOT);
        // JAR signature metadata is not itself signed.
        if (name.equals("META-INF/MANIFEST.MF") ||
            name.matches("META-INF/[^/]+[.](SF|RSA|DSA|EC)") ||
            name.matches("META-INF/SIG-[^/]+")) continue;

        try (InputStream input = jar.getInputStream(entry)) {
          while (input.read(buffer) != -1) {}
        }

        var signers = entry.getCodeSigners();
        if (signers == null || !Arrays.stream(signers).allMatch(
            signer -> signer.getSignerCertPath().getCertificates().get(0)
              .equals(certificate))) {
          throw new SecurityException("AAB entry is not signed by the release certificate");
        }
        verified++;
      }

      if (verified == 0) {
        throw new SecurityException("No signed AAB entries");
      }
    }
  }
}
`,
      { mode: 0o600 },
    );

    verifyAndroidSigning(signing);

    // Save the validated upload key BEFORE building Angular/Gradle. A failed
    // build or upload must not generate a different key on a subsequent retry.
    await persistReleaseConfig(
      project,
      buildOptions,
      ANDROID_SIGNING_KEYS,
      previous,
      config,
      masterPassword,
      signingDir,
      originalEnv,
    );

    return signing;
    //#endregion
  }
  //#endregion

  //#region methods / release signing / Android validation
  export function verifyAndroidSigning(
    signing: AndroidReleaseSigning,
    bundle?: string,
  ): void {
    //#region @backendFunc
    const java = process.env.JAVA_HOME
      ? path.join(
          process.env.JAVA_HOME,
          'bin',
          process.platform === 'win32' ? 'java.exe' : 'java',
        )
      : 'java';

    runNativeCommand(
      java,
      [signing.validatorPath, ...(bundle ? [bundle] : [])],
      {
        capture: true,
        label: bundle
          ? 'Android AAB signature verification'
          : 'Android release keystore/alias/password validation',
        env: {
          ...process.env,
          TAON_ANDROID_KEYSTORE: signing.keystorePath,
          TAON_ANDROID_STORE_PASSWORD: signing.storePassword,
          TAON_ANDROID_KEY_ALIAS: signing.alias,
          TAON_ANDROID_KEY_PASSWORD: signing.keyPassword,
        },
      },
    );
    //#endregion
  }
  //#endregion

  //#region methods / release signing / Android build
  export function buildAndroidRelease(
    project: Project,
    signing: AndroidReleaseSigning,
    signingDir: string,
    outputDir: string,
    installLocally = false,
  ): void {
    //#region @backendFunc
    const androidDir = project.pathFor('native/android');
    const windows = process.platform === 'win32';
    const gradleWrapper = path.join(
      androidDir,
      windows ? 'gradlew.bat' : 'gradlew',
    );

    if (!fse.existsSync(gradleWrapper)) {
      throw new Error(
        'Android Gradle wrapper not found. Run Capacitor init first.',
      );
    }

    const initScript = path.join(signingDir, 'taon-release.init.gradle');
    const appBuildDir = path.join(signingDir, 'android-build');

    // Apply release signing after the app's Android DSL has been evaluated.
    // Do not modify the generated build.gradle or put secrets in this script.
    fse.writeFileSync(
      initScript,
      `gradle.beforeProject { project ->
  if (project.path == ':app') {
    project.layout.buildDirectory.set(
      new File(System.getenv('TAON_ANDROID_BUILD_DIR'))
    )
    project.pluginManager.withPlugin('com.android.application') {
      project.extensions.getByName('androidComponents').finalizeDsl { android ->
        def signing = android.signingConfigs.maybeCreate('taonRelease')
        signing.storeFile = new File(System.getenv('TAON_ANDROID_KEYSTORE'))
        signing.storePassword = System.getenv('TAON_ANDROID_STORE_PASSWORD')
        signing.keyAlias = System.getenv('TAON_ANDROID_KEY_ALIAS')
        signing.keyPassword = System.getenv('TAON_ANDROID_KEY_PASSWORD')
        android.buildTypes.getByName('release').signingConfig = signing
      }
    }
  }
}
`,
      { mode: 0o600 },
    );

    const env: NodeJS.ProcessEnv = {
      ...process.env,
      TAON_ANDROID_BUILD_DIR: appBuildDir,
      TAON_ANDROID_GRADLE_INIT: initScript,
      TAON_ANDROID_KEYSTORE: signing.keystorePath,
      TAON_ANDROID_STORE_PASSWORD: signing.storePassword,
      TAON_ANDROID_KEY_ALIAS: signing.alias,
      TAON_ANDROID_KEY_PASSWORD: signing.keyPassword,
    };

    const gradleArgs = [
      '--no-daemon',
      '--no-configuration-cache',
      '--no-build-cache',
      '--init-script',
      initScript,
      ':app:bundleRelease',
      ...(installLocally ? [':app:assembleRelease'] : []),
    ];

    if (windows) {
      // .bat files need cmd.exe, but signing values are never expanded into
      // its command string. The only expansion is the temporary script path.
      runNativeCommand(
        process.env.ComSpec || 'cmd.exe',
        [
          '/d',
          '/v:off',
          '/s',
          '/c',
          'gradlew.bat --no-daemon --no-configuration-cache --no-build-cache ' +
            '--init-script "%TAON_ANDROID_GRADLE_INIT%" :app:bundleRelease' +
            (installLocally ? ' :app:assembleRelease' : ''),
        ],
        {
          cwd: androidDir,
          env,
          windowsVerbatimArguments: true,
          label: 'Android signed AAB build',
        },
      );
    } else {
      runNativeCommand('sh', [gradleWrapper, ...gradleArgs], {
        cwd: androidDir,
        env,
        label: 'Android signed AAB build',
      });
    }

    const bundleDir = path.join(appBuildDir, 'outputs', 'bundle', 'release');
    const bundle = findReleaseFile(bundleDir, '.aab');

    verifyAndroidSigning(signing, bundle);

    fse.mkdirSync(outputDir, { recursive: true, mode: 0o700 });
    fse.copyFileSync(bundle, path.join(outputDir, path.basename(bundle)));

    // AAB is for Google Play; an APK is needed by adb install.
    // assembleRelease uses the same signing configuration as bundleRelease.
    if (installLocally) {
      const apk = findReleaseFile(
        path.join(appBuildDir, 'outputs', 'apk', 'release'),
        '.apk',
      );
      fse.copyFileSync(apk, path.join(outputDir, path.basename(apk)));
    }
    //#endregion
  }
  //#endregion

  //#region methods / release signing / iOS prepare
  export async function prepareIosRelease(
    project: Project,
    buildOptions: EnvOptions,
    signingDir: string,
    cleanup: ReleaseCleanup,
  ): Promise<IosReleaseSigning> {
    //#region @backendFunc
    const originalEnv = fse.readFileSync(project.pathFor('env.ts'));
    const masterPassword = await project.secretEnv.getMasterPassword();
    const previous = await decodeReleaseConfig(
      buildOptions,
      IOS_SIGNING_KEYS,
      masterPassword,
    );
    const config = await resolveIosReleaseConfig(project, previous);

    const teamId = config.IOS_RELEASE_TEAM_ID.trim();
    if (!/^[A-Z0-9]{10}$/.test(teamId)) {
      throw new Error('Invalid IOS_RELEASE_TEAM_ID');
    }

    const certificatePath = path.join(signingDir, 'distribution.p12');
    const profilePath = path.join(signingDir, 'distribution.mobileprovision');
    const profilePlist = path.join(signingDir, 'profile.plist');
    const keychainPath = path.join(signingDir, 'signing.keychain-db');
    const keychainPassword = randomBytes(32).toString('hex');

    writeReleaseBase64(
      config.IOS_RELEASE_CERTIFICATE_BASE64,
      certificatePath,
      'IOS_RELEASE_CERTIFICATE_BASE64',
    );
    writeReleaseBase64(
      config.IOS_RELEASE_PROVISIONING_PROFILE_BASE64,
      profilePath,
      'IOS_RELEASE_PROVISIONING_PROFILE_BASE64',
    );

    const xcodeVersion = runNativeCommand('xcodebuild', ['-version'], {
      capture: true,
      label: 'Xcode version check',
    });
    const xcodeMajor = Number(/Xcode\s+(\d+)/.exec(xcodeVersion)?.[1]);

    if (!Number.isInteger(xcodeMajor) || xcodeMajor < 15) {
      throw new Error('iOS release signing requires Xcode 15 or newer');
    }

    const profileXml = runNativeCommand(
      'security',
      ['cms', '-D', '-i', profilePath],
      {
        capture: true,
        label: 'iOS provisioning profile validation',
      },
    );
    fse.writeFileSync(profilePlist, profileXml, { mode: 0o600 });

    const readProfile = (key: string): string =>
      runNativeCommand(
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
    const expirationDate = Date.parse(readProfile('ExpirationDate'));

    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(profileUuid)) {
      throw new Error('Invalid iOS provisioning profile UUID');
    }

    if (profileTeam !== teamId) {
      throw new Error(
        'iOS provisioning profile does not match IOS_RELEASE_TEAM_ID',
      );
    }

    if (!Number.isFinite(expirationDate) || expirationDate <= Date.now()) {
      throw new Error('The iOS provisioning profile is expired or invalid');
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
      runNativeCommand('security', args, { capture: true, label });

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
    security(
      [
        'import',
        certificatePath,
        '-k',
        keychainPath,
        '-P',
        config.IOS_RELEASE_CERTIFICATE_PASSWORD,
        '-T',
        '/usr/bin/codesign',
        '-T',
        '/usr/bin/security',
      ],
      'Import iOS release certificate',
    );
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

    const profileCertificatesXml = runNativeCommand(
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

    if (!identity) {
      throw new Error(
        'The iOS certificate is invalid, missing its private key, or is not included in the provisioning profile',
      );
    }

    await persistReleaseConfig(
      project,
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
  export function buildIosRelease(
    project: Project,
    signing: IosReleaseSigning,
    signingDir: string,
    outputDir: string,
    cleanup: ReleaseCleanup,
  ): void {
    //#region @backendFunc
    const iosDir = project.pathFor('native/ios/App');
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
      runNativeCommand(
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
    runNativeCommand(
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

    runNativeCommand(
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

    runNativeCommand(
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

    findReleaseFile(outputDir, '.ipa');
    //#endregion
  }
  //#endregion

  //#region methods / release signing / find release file
  export function findReleaseFile(
    directory: string,
    extension: string,
  ): string {
    //#region @backendFunc
    if (!fse.existsSync(directory)) {
      throw new Error(
        `Mobile release output directory not found: ${directory}`,
      );
    }

    const files = fse
      .readdirSync(directory, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith(extension));

    if (files.length !== 1) {
      throw new Error(
        `Expected exactly one ${extension} file in ${directory}, found ${files.length}`,
      );
    }

    const file = path.join(directory, files[0].name);

    if (fse.statSync(file).size === 0) {
      throw new Error(`Mobile release artifact is empty: ${file}`);
    }

    return file;
    //#endregion
  }
  //#endregion

  //#region methods / local devices / Android tools
  export function getAndroidSdkTool(
    directory: 'platform-tools' | 'emulator',
    name: 'adb' | 'emulator',
  ): string {
    //#region @backendFunc
    const executable = process.platform === 'win32' ? name + '.exe' : name;
    const defaultSdk =
      process.platform === 'darwin'
        ? path.join(os.homedir(), 'Library', 'Android', 'sdk')
        : process.platform === 'win32'
          ? path.join(
              process.env.LOCALAPPDATA || os.homedir(),
              'Android',
              'Sdk',
            )
          : path.join(os.homedir(), 'Android', 'Sdk');

    for (const sdk of [
      process.env.ANDROID_HOME,
      process.env.ANDROID_SDK_ROOT,
      defaultSdk,
    ]) {
      if (sdk) {
        const tool = path.join(sdk, directory, executable);
        if (fse.existsSync(tool)) {
          return tool;
        }
      }
    }

    return executable;
    //#endregion
  }

  export function getAndroidAdb(): string {
    //#region @backendFunc
    return getAndroidSdkTool('platform-tools', 'adb');
    //#endregion
  }

  export function getAndroidEmulator(): string {
    //#region @backendFunc
    return getAndroidSdkTool('emulator', 'emulator');
    //#endregion
  }
  //#endregion

  //#region methods / local devices / Android adb inventory
  export function parseAndroidAdbDevices(output: string): AndroidAdbDevice[] {
    //#region @backendFunc
    const devices: AndroidAdbDevice[] = [];

    for (const line of output.split(/\r?\n/)) {
      const match =
        /^(\S+)\s+(device|offline|unauthorized|recovery|sideload|bootloader|no permissions)(?:\s+(.*))?$/.exec(
          line.trim(),
        );
      if (!match) {
        continue;
      }

      const [, serial, state, details = ''] = match;
      const model = /\bmodel:(\S+)/.exec(details)?.[1]?.replace(/_/g, ' ');
      devices.push({ serial, state, model });
    }

    return devices;
    //#endregion
  }

  export function queryAndroidAvdName(
    adb: string,
    serial: string,
  ): string | undefined {
    //#region @backendFunc
    try {
      // The AVD console name is not the Android model shown by adb devices.
      // Query every running emulator so it is only listed once.
      const output = runNativeCommand(
        adb,
        ['-s', serial, 'emu', 'avd', 'name'],
        {
          capture: true,
          timeout: 3000,
          label: 'Read Android emulator AVD name',
        },
      ).trim();
      const lines = output
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);
      const name = lines[0];
      if (!name || /^KO\b|^error\b|^OK$/i.test(name)) {
        return undefined;
      }
      return lines.length === 1 || lines[lines.length - 1] === 'OK'
        ? name
        : undefined;
    } catch {
      return undefined;
    }
    //#endregion
  }

  export function listAndroidAdbDevices(
    adb = getAndroidAdb(),
    resolveAvdNames = true,
  ): AndroidAdbDevice[] {
    //#region @backendFunc
    const devices = parseAndroidAdbDevices(
      runNativeCommand(adb, ['devices', '-l'], {
        capture: true,
        timeout: 10000,
        label: 'List Android devices (adb)',
      }),
    );

    if (resolveAvdNames) {
      for (const device of devices) {
        if (device.serial.startsWith('emulator-')) {
          device.avdName = queryAndroidAvdName(adb, device.serial);
        }
      }
    }

    return devices;
    //#endregion
  }

  export function listAndroidAvds(emulator = getAndroidEmulator()): string[] {
    //#region @backendFunc
    try {
      const output = runNativeCommand(emulator, ['-list-avds'], {
        capture: true,
        timeout: 10000,
        label: 'List Android Virtual Devices',
      });
      return [
        ...new Set(
          output
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(Boolean),
        ),
      ];
    } catch {
      // Physical-device installation must still work when the optional
      // Android Emulator SDK package has not been installed.
      Helpers.info(
        'Could not list Android AVDs. Check the Android Emulator SDK package and PATH.',
      );
      return [];
    }
    //#endregion
  }
  //#endregion

  //#region methods / local devices / Android combined inventory
  export function mergeAndroidDevices(
    connected: AndroidAdbDevice[],
    avds: string[],
  ): AndroidLocalDevice[] {
    //#region @backendFunc
    const devices: AndroidLocalDevice[] = [];
    const runningAvds = new Set<string>();

    for (const device of connected) {
      const emulator = device.serial.startsWith('emulator-');
      if (emulator && device.avdName) {
        runningAvds.add(device.avdName);
      }

      const status = device.state === 'device' ? 'connected' : device.state;
      const description = emulator
        ? device.state === 'device'
          ? 'emulator, running'
          : 'emulator, ' + status
        : 'physical device, ' + status;
      devices.push({
        id: device.serial,
        adbSerial: device.serial,
        avdName: device.avdName,
        name:
          (device.avdName || device.model || device.serial) +
          ' (' +
          description +
          ')',
        kind: emulator ? 'android-emulator' : 'android-device',
        state: device.state,
      });
    }

    for (const avdName of new Set(avds)) {
      if (!runningAvds.has(avdName)) {
        devices.push({
          id: avdName,
          avdName,
          name: avdName + ' (emulator, stopped)',
          kind: 'android-emulator',
          state: 'stopped',
        });
      }
    }

    return devices;
    //#endregion
  }

  /**
   * Includes USB/wireless devices, running emulators and configured AVDs
   * which have not been started. A stopped AVD has no adb serial yet.
   */
  export function getAndroidLocalInstallDevices(
    adb = getAndroidAdb(),
    emulator = getAndroidEmulator(),
  ): AndroidLocalDevice[] {
    //#region @backendFunc
    const connected = listAndroidAdbDevices(adb);
    const avds = listAndroidAvds(emulator);
    return mergeAndroidDevices(connected, avds);
    //#endregion
  }
  //#endregion

  //#region methods / local devices / Android boot
  export async function waitForAndroidDevice(
    adb: string,
    device: AndroidLocalDevice,
    timeoutMs = 5 * 60 * 1000,
    emulator = getAndroidEmulator(),
  ): Promise<string> {
    //#region @backendFunc
    const isEmulator = device.kind === 'android-emulator';
    let serial = device.adbSerial;
    let launchError: string | undefined;
    let logPath: string | undefined;
    const deadline = Date.now() + timeoutMs;
    const pause = () => new Promise<void>(resolve => setTimeout(resolve, 1500));

    if (!serial && !device.avdName) {
      throw new Error('Android target has no adb serial or AVD name');
    }

    if (!isEmulator && device.state !== 'device') {
      Helpers.info(
        'Waiting for Android device: unlock it and authorize USB/wireless debugging.',
      );
    }

    if (isEmulator && !serial) {
      // It may have been started after displaying the selection menu.
      const existing = listAndroidAdbDevices(adb).filter(
        candidate =>
          candidate.serial.startsWith('emulator-') &&
          candidate.avdName === device.avdName,
      );
      if (existing.length > 1) {
        throw new Error(
          'Multiple instances of this AVD are running. Select its adb serial instead.',
        );
      }
      serial = existing[0]?.serial;

      if (!serial) {
        Helpers.info('Starting Android emulator: ' + device.avdName + '...');
        const logDir = fse.mkdtempSync(
          path.join(os.tmpdir(), 'taon-android-emulator-'),
        );
        const file = path.join(logDir, 'emulator.log');
        logPath = file;
        const logFd = fse.openSync(file, 'a', 0o600);

        try {
          // No shell interpolation. The emulator chooses a free console/adb
          // port. Detached stdio lets it remain running after Taon exits.
          const child = spawn(emulator, ['-avd', device.avdName!], {
            detached: true,
            stdio: ['ignore', logFd, logFd],
            windowsHide: false,
          });
          child.on('error', error => {
            launchError = error.message;
          });
          child.once('exit', (code, signal) => {
            if (code !== 0 || signal) {
              launchError = signal || 'exit code ' + code;
            }
          });
          child.unref();
        } finally {
          fse.closeSync(logFd);
        }
      }
    }

    Helpers.info('Waiting for ' + device.name + ' to become ready...');

    while (Date.now() < deadline) {
      // Never pick the first emulator or the first newly detected serial:
      // match the selected AVD by name, or its already selected adb serial.
      const connected = listAndroidAdbDevices(adb, !serial);
      if (!serial) {
        const matches = connected.filter(
          candidate =>
            candidate.serial.startsWith('emulator-') &&
            candidate.avdName === device.avdName,
        );
        if (matches.length > 1) {
          throw new Error(
            'Multiple instances of this AVD are running. Select its adb serial instead.',
          );
        }
        serial = matches[0]?.serial;
      }

      if (
        serial &&
        connected.some(
          candidate =>
            candidate.serial === serial && candidate.state === 'device',
        )
      ) {
        if (!isEmulator) {
          return serial;
        }

        try {
          const bootCompleted = runNativeCommand(
            adb,
            ['-s', serial, 'shell', 'getprop', 'sys.boot_completed'],
            {
              capture: true,
              timeout: 5000,
              label: 'Check Android emulator boot',
            },
          ).trim();

          if (bootCompleted === '1') {
            // ADB can be online before Android's package manager is ready.
            const packages = runNativeCommand(
              adb,
              ['-s', serial, 'shell', 'pm', 'path', 'android'],
              {
                capture: true,
                timeout: 5000,
                label: 'Check Android package manager',
              },
            ).trim();

            if (packages.startsWith('package:')) {
              return serial;
            }
          }
        } catch {
          // Android services can be temporarily unavailable while booting.
        }
      }

      if (launchError && !serial) {
        throw new Error(
          'Android emulator failed to start (' +
            launchError +
            '). Log: ' +
            logPath,
        );
      }

      await pause();
    }

    throw new Error(
      'Android device did not become ready: ' +
        device.name +
        (logPath
          ? '. Emulator log: ' + logPath
          : '. Check debugging authorization or reconnect the device.'),
    );
    //#endregion
  }
  //#endregion

  //#region methods / local devices / common preparation
  /**
   * Both run and local-install commands can use this function.
   * Android returns the *actual* adb serial, iOS returns the UDID.
   */
  export async function prepareLocalDevice(
    device: MobileLocalInstallDevice,
  ): Promise<string> {
    //#region @backendFunc
    if (
      device.kind === 'android-device' ||
      device.kind === 'android-emulator'
    ) {
      return waitForAndroidDevice(getAndroidAdb(), device);
    }

    if (device.kind === 'ios-simulator') {
      runNativeCommand('xcrun', ['simctl', 'bootstatus', device.id, '-b'], {
        timeout: 5 * 60 * 1000,
        label: 'Boot iOS simulator ' + device.name,
      });
    }

    return device.id;
    //#endregion
  }
  //#endregion

  //#region methods / local install / iOS devices
  export function getIosLocalInstallDevices(): MobileLocalInstallDevice[] {
    //#region @backendFunc
    const devices: MobileLocalInstallDevice[] = [];

    // xcdevice reports physical iPhones and iPads using their Xcode UDID,
    // which is accepted by both xcodebuild and devicectl.
    const physical = JSON.parse(
      runNativeCommand('xcrun', ['xcdevice', 'list', '--timeout', '5'], {
        capture: true,
        label: 'List physical iOS devices',
      }),
    ) as Array<{
      identifier: string;
      name: string;
      platform: string;
      simulator: boolean;
      available: boolean;
    }>;

    for (const device of physical) {
      if (
        device.available &&
        !device.simulator &&
        device.platform === 'com.apple.platform.iphoneos' &&
        device.identifier
      ) {
        devices.push({
          id: device.identifier,
          name: `${device.name} (physical iOS device)`,
          kind: 'ios-device',
        });
      }
    }

    const simulators = JSON.parse(
      runNativeCommand(
        'xcrun',
        ['simctl', 'list', 'devices', 'available', '--json'],
        { capture: true, label: 'List available iOS simulators' },
      ),
    ) as {
      devices: Record<
        string,
        Array<{
          udid: string;
          name: string;
          state: string;
          isAvailable: boolean;
        }>
      >;
    };

    for (const [runtime, entries] of Object.entries(simulators.devices)) {
      const prefix = 'com.apple.CoreSimulator.SimRuntime.iOS-';

      if (!runtime.startsWith(prefix)) {
        continue;
      }

      const version = runtime.slice(prefix.length).replace(/-/g, '.');

      for (const simulator of entries) {
        if (simulator.isAvailable && simulator.udid) {
          devices.push({
            id: simulator.udid,
            name: `${simulator.name} (iOS ${version} simulator, ${simulator.state})`,
            kind: 'ios-simulator',
          });
        }
      }
    }

    return devices;
    //#endregion
  }
  //#endregion

  //#region methods / local install / select devices
  export async function selectLocalInstallDevices(
    devices: MobileLocalInstallDevice[],
    target: MobileTarget,
    options: MobileDeviceSelectionOptions = {},
  ): Promise<MobileLocalInstallDevice[]> {
    //#region @backendFunc
    const multiple = options.multiple !== false;
    const purpose = options.purpose || 'install';

    if (!devices.length) {
      throw new Error(
        target === 'android'
          ? 'No Android devices or configured AVDs found. Create an AVD in Android Studio Device Manager or connect a USB/wireless debugging device.'
          : 'No available iOS devices found. Connect and trust an iPhone/iPad or install an iOS simulator runtime in Xcode.',
      );
    }

    Helpers.info(
      purpose === 'run'
        ? 'Select a device to run the application:'
        : 'Select devices for local installation:',
    );

    devices.forEach((device, index) => {
      Helpers.info(`  ${index + 1}. ${device.name} [${device.id}]`);
    });

    while (true) {
      const answer = await UtilsTerminal.input({
        question: multiple
          ? 'Device number(s), e.g. 1 or 1,3; all; or skip'
          : 'Device number or skip',
        required: true,
      });

      const value =
        typeof answer === 'string' ? answer.trim().toLowerCase() : '';

      if (value === 'skip') {
        return [];
      }

      if (multiple && value === 'all') {
        return devices;
      }

      if (/^\d+(?:[\s,]+\d+)*$/.test(value)) {
        const indexes = Array.from(new Set(value.split(/[\s,]+/).map(Number)));

        if (
          (multiple || indexes.length === 1) &&
          indexes.every(index => index >= 1 && index <= devices.length)
        ) {
          return indexes.map(index => devices[index - 1]);
        }
      }

      Helpers.info(
        multiple
          ? 'Invalid selection. Enter listed device numbers, all, or skip.'
          : 'Invalid selection. Enter a listed device number or skip.',
      );
    }
    //#endregion
  }
  //#endregion

  //#region methods / local devices / shared discovery and selection
  export function getLocalDevices(
    target: MobileTarget,
  ): MobileLocalInstallDevice[] {
    //#region @backendFunc
    if (target === 'android') {
      return getAndroidLocalInstallDevices();
    }

    if (target === 'ios') {
      if (process.platform !== 'darwin') {
        throw new Error('Discovering iOS devices requires macOS and Xcode');
      }
      return getIosLocalInstallDevices();
    }

    throw new Error('Unsupported mobile device target: ' + target);
    //#endregion
  }

  export async function selectDevices(
    target: MobileTarget,
    options: MobileDeviceSelectionOptions = {},
  ): Promise<MobileLocalInstallDevice[]> {
    //#region @backendFunc
    return selectLocalInstallDevices(getLocalDevices(target), target, options);
    //#endregion
  }

  /**
   * Optional shared entry point for custom run commands.
   * Returns a ready adb serial/UDID instead of an unstarted AVD name.
   */
  export async function selectRunDevice(
    target: MobileTarget,
  ): Promise<string | undefined> {
    //#region @backendFunc
    const [device] = await selectDevices(target, {
      multiple: false,
      purpose: 'run',
    });
    return device ? prepareLocalDevice(device) : undefined;
    //#endregion
  }
  //#endregion

  //#region methods / local install / Android
  export async function installAndroidLocally(
    outputDir: string,
  ): Promise<boolean> {
    //#region @backendFunc
    const apk = findReleaseFile(outputDir, '.apk');
    const adb = getAndroidAdb();
    const devices = await selectDevices('android');

    for (const device of devices) {
      const serial = await prepareLocalDevice(device);
      Helpers.info(`Installing ${path.basename(apk)} on ${device.name}...`);

      // -r upgrades an existing app without uninstalling it or deleting data.
      // An existing app signed with a different certificate will be rejected
      // by Android. Never silently uninstall the user's existing app.
      runNativeCommand(adb, ['-s', serial, 'install', '-r', apk], {
        label: `Android local installation on ${device.name}`,
      });

      Helpers.info(`Installed on ${device.name}.`);
    }

    return devices.length > 0;
    //#endregion
  }
  //#endregion

  //#region methods / local install / iOS build
  export function buildIosLocalInstallApp(
    project: Project,
    device: MobileLocalInstallDevice,
    derivedDataPath: string,
    teamId?: string,
  ): string {
    //#region @backendFunc
    const iosDir = project.pathFor('native/ios/App');
    const workspace = path.join(iosDir, 'App.xcworkspace');
    const projectFile = path.join(iosDir, 'App.xcodeproj');

    if (!fse.existsSync(workspace) && !fse.existsSync(projectFile)) {
      throw new Error('iOS Xcode project not found. Run Capacitor init first.');
    }

    const simulator = device.kind === 'ios-simulator';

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
            'CODE_SIGN_STYLE=Automatic',
            'CODE_SIGN_IDENTITY=Apple Development',
            'PROVISIONING_PROFILE=',
            'PROVISIONING_PROFILE_SPECIFIER=',
            ...(teamId ? [`DEVELOPMENT_TEAM=${teamId}`] : []),
          ]),
    ];

    Helpers.info(`Building iOS Release app for ${device.name}...`);

    runNativeCommand('xcodebuild', [...args, 'build'], {
      cwd: iosDir,
      label: `iOS local Release build for ${device.name}`,
    });

    const settings = JSON.parse(
      runNativeCommand('xcodebuild', [...args, '-showBuildSettings', '-json'], {
        cwd: iosDir,
        capture: true,
        label: 'Read installable iOS app location',
      }),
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
  export async function installIosLocally(
    project: Project,
    teamId?: string,
  ): Promise<boolean> {
    //#region @backendFunc
    if (process.platform !== 'darwin') {
      throw new Error('Installing iOS applications requires macOS and Xcode');
    }

    const devices = await selectDevices('ios');

    if (!devices.length) {
      return false;
    }

    // Temp native build products must remain available until installation
    // completes; the App Store IPA in the release output remains unchanged.
    const root = fse.mkdtempSync(path.join(os.tmpdir(), 'taon-ios-install-'));

    try {
      for (const [index, device] of devices.entries()) {
        const simulator = device.kind === 'ios-simulator';

        await prepareLocalDevice(device);

        const appPath = buildIosLocalInstallApp(
          project,
          device,
          path.join(root, String(index)),
          teamId,
        );

        Helpers.info(
          `Installing ${path.basename(appPath)} on ${device.name}...`,
        );

        if (simulator) {
          runNativeCommand('xcrun', ['simctl', 'install', device.id, appPath], {
            label: `iOS simulator installation on ${device.name}`,
          });
        } else {
          runNativeCommand(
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

        Helpers.info(`Installed on ${device.name}.`);
      }

      return true;
    } finally {
      fse.rmSync(root, { recursive: true, force: true });
    }
    //#endregion
  }
  //#endregion

  //#region methods / local install
  export async function installLocally(
    project: Project,
    target: MobileTarget,
    outputDir: string,
    iosTeamId?: string,
  ): Promise<boolean> {
    //#region @backendFunc
    if (target === 'android') {
      return installAndroidLocally(outputDir);
    }

    if (target === 'ios') {
      // A store IPA is not suitable for sideloading. Build with the Release
      // configuration and the selected local destination instead.
      return installIosLocally(project, iosTeamId);
    }

    throw new Error(`Unsupported mobile target: ${target}`);
    //#endregion
  }
  //#endregion

  //#region methods / inject team id
  export async function injectTeamId(
    project: Project,
    teamId: string,
  ): Promise<void> {
    //#region @backendFunc
    teamId = teamId.trim();

    const projectFile = project.pathFor(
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

  //#region methods / get current user team id
  export async function getCurrentUserTeamId(): Promise<string | undefined> {
    //#region @backendFunc
    if (process.platform !== 'darwin') {
      return undefined;
    }

    try {
      const identities = execFileSync(
        'security',
        ['find-identity', '-v', '-p', 'codesigning'],
        { encoding: 'utf8' },
      );

      const fingerprints = new Set(
        Array.from(
          identities.matchAll(
            /^\s*\d+\)\s+([A-F0-9]{40})\s+"(?:Apple Development|iPhone Developer):/gim,
          ),
          match => match[1].toUpperCase(),
        ),
      );

      if (!fingerprints.size) {
        return undefined;
      }

      const certificates = execFileSync(
        'security',
        ['find-certificate', '-a', '-p'],
        {
          encoding: 'utf8',
          maxBuffer: 16 * 1024 * 1024,
        },
      );

      const teamIds = new Set<string>();

      for (const pem of certificates.match(
        /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g,
      ) ?? []) {
        const cert = new X509Certificate(pem);

        const fingerprint = cert.fingerprint.replace(/:/g, '').toUpperCase();

        if (!fingerprints.has(fingerprint)) {
          continue;
        }

        const teamId = cert.subject.match(/^OU=([A-Z0-9]{10})$/m)?.[1];

        if (teamId) {
          teamIds.add(teamId);
        }
      }

      // Do not automatically select the wrong team.
      return teamIds.size === 1 ? [...teamIds][0] : undefined;
    } catch {
      return undefined;
    }
    //#endregion
  }
  //#endregion
}
