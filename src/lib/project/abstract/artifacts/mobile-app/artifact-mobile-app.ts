//#region imports
import { spawnSync } from 'node:child_process'; // @backend
import { createHash, randomBytes } from 'node:crypto'; // @backend

import {
  decodeEnv,
  encodeEnv,
  fse,
  Helpers,
  os,
  path,
  UtilsFilesFoldersSync,
  UtilsSecretEnv,
  UtilsTerminal,
} from 'tnp-core/src';

import { UtilsTypescript } from 'tnp-helpers/src';

import { EnvOptions, ReleaseArtifactTaon } from '../../../../options';
import type { Project } from '../../project';
import { BaseArtifact, ReleasePartialOutput } from '../base-artifact';
//#endregion

//#region models
type MobileTarget = 'android' | 'ios';

const ANDROID_SIGNING_KEYS = [
  'ANDROID_RELEASE_KEYSTORE_BASE64',
  'ANDROID_RELEASE_KEYSTORE_PASSWORD',
  'ANDROID_RELEASE_KEYSTORE_ALIAS',
  'ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD',
] as const;

const IOS_SIGNING_KEYS = [
  'IOS_RELEASE_TEAM_ID',
  'IOS_RELEASE_CERTIFICATE_BASE64',
  'IOS_RELEASE_CERTIFICATE_PASSWORD',
  'IOS_RELEASE_PROVISIONING_PROFILE_BASE64',
] as const;

type MobileSigningKey =
  | (typeof ANDROID_SIGNING_KEYS)[number]
  | (typeof IOS_SIGNING_KEYS)[number];

interface AndroidReleaseSigning {
  target: 'android';
  keystorePath: string;
  storePassword: string;
  alias: string;
  keyPassword: string;
  validatorPath: string;
}

interface IosReleaseSigning {
  target: 'ios';
  teamId: string;
  keychainPath: string;
  profilePath: string;
  profileUuid: string;
  bundleId: string;
  identity: string;
  xcodeMajor: number;
  previousKeychains: string[];
}

type MobileReleaseSigning = AndroidReleaseSigning | IosReleaseSigning;
type ReleaseCleanup = Array<() => void>;
//#endregion

export class ArtifactMobileApp extends BaseArtifact<
  {
    mobileBuildOutputLocation: string;
  },
  ReleasePartialOutput
> {
  constructor(project: Project) {
    super(project, ReleaseArtifactTaon.MOBILE_APP);
  }

  //#region methods / clear partial
  async clearPartial(options: EnvOptions): Promise<void> {
    //#region @backendFunc
    Helpers.remove(this.project.pathFor('tmp-mobile-release'));
    //#endregion
  }
  //#endregion

  //#region methods / init partial
  async initPartial(initOptions: EnvOptions): Promise<EnvOptions> {
    //#region @backendFunc
    if (!initOptions.release.targetArtifact) {
      initOptions.release.targetArtifact = ReleaseArtifactTaon.MOBILE_APP;
    }

    if (this.project.taonJson.useMobileNativeCapacitor) {
      await this.project.capacitor.init(initOptions);
    }

    return initOptions;
    //#endregion
  }
  //#endregion

  //#region methods / build partial
  async buildPartial(
    buildOptions: EnvOptions,
    signRelease = false,
  ): Promise<{
    mobileBuildOutputLocation: string;
  }> {
    //#region @backendFunc
    const target = buildOptions.release.targetMobile;

    if (target !== 'android' && target !== 'ios') {
      throw new Error(`Unsupported mobile target: ${target}`);
    }

    if (target === 'ios' && process.platform !== 'darwin') {
      throw new Error('Building iOS applications requires macOS');
    }

    const envKey = 'TAON_CAPACITOR_DEV_SERVER_URL';
    const previousValue = process.env[envKey];
    const cleanup: ReleaseCleanup = [];

    let releaseRoot: string | undefined;
    let signingDir: string | undefined;
    let releaseSucceeded = false;
    let signing: MobileReleaseSigning | undefined;

    try {
      // Production always uses bundled Angular assets.
      delete process.env[envKey];

      if (signRelease) {
        Helpers.info(`Validating ${target} release signing configuration...`);

        const tmpRoot = this.project.pathFor('tmp-mobile-release');
        fse.mkdirSync(tmpRoot, { recursive: true, mode: 0o700 });

        // Each release has its own files; failed builds cannot reuse old output.
        releaseRoot = fse.mkdtempSync(path.join(tmpRoot, `${target}-`));
        signingDir = path.join(releaseRoot, 'signing');
        fse.mkdirSync(signingDir, { mode: 0o700 });

        signing = await this.prepareReleaseSigning(
          target,
          buildOptions,
          signingDir,
          cleanup,
        );
      }

      const { appDistOutBrowserAngularAbsPath } =
        await this.artifacts.angularNodeApp.buildPartial(
          buildOptions.clone({
            build: {
              ssr: false,
              pwa: {
                disableServiceWorker: true,
              },
              baseHref: './',
            },
            release: {
              targetArtifact: ReleaseArtifactTaon.ANGULAR_NODE_APP,
            },
          }),
        );

      const mobileDistLocation = this.project.capacitor.mobileDistLocation;

      Helpers.remove(mobileDistLocation);

      UtilsFilesFoldersSync.copy(
        appDistOutBrowserAngularAbsPath,
        mobileDistLocation,
      );

      // Keep using Taon's existing Capacitor synchronization mechanism.
      await this.project.capacitor.init(buildOptions);

      Helpers.info(`Building native ${target} application...`);

      let mobileBuildOutputLocation: string;

      if (signing && releaseRoot && signingDir) {
        mobileBuildOutputLocation = path.join(releaseRoot, 'output');

        if (signing.target === 'android') {
          this.buildAndroidRelease(
            signing,
            signingDir,
            mobileBuildOutputLocation,
          );
        } else {
          this.buildIosRelease(
            signing,
            signingDir,
            mobileBuildOutputLocation,
            cleanup,
          );
        }
      } else {
        // Preserve the existing behavior for regular, non-release builds.
        if (target === 'android') {
          this.project
            .run('npm-run cap build android --androidreleasetype AAB')
            .sync();
        } else {
          this.project
            .run('npm-run cap build ios --configuration Release')
            .sync();
        }

        mobileBuildOutputLocation = this.project.pathFor(
          target === 'android'
            ? 'native/android/app/build/outputs/bundle/release'
            : 'native/ios/App/build',
        );
      }

      Helpers.info(`Mobile build output: ${mobileBuildOutputLocation}`);

      releaseSucceeded = true;

      return {
        mobileBuildOutputLocation,
      };
    } finally {
      // External resources (iOS profiles/keychains) must be cleaned up before
      // their backing files in the temporary project directory are removed.
      for (const dispose of cleanup.reverse()) {
        try {
          dispose();
        } catch {
          Helpers.info(
            'WARNING: Could not remove a temporary mobile signing resource. ' +
              'Check the macOS keychain and provisioning profile directories.',
          );
        }
      }

      try {
        if (signingDir) {
          fse.rmSync(signingDir, { recursive: true, force: true });
        }
        if (releaseRoot && !releaseSucceeded) {
          fse.rmSync(releaseRoot, { recursive: true, force: true });
        }
      } finally {
        if (previousValue === undefined) {
          delete process.env[envKey];
        } else {
          process.env[envKey] = previousValue;
        }
      }
    }
    //#endregion
  }
  //#endregion

  //#region methods / release signing / decode configuration
  protected async decodeReleaseConfig<K extends MobileSigningKey>(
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
  protected async askReleaseValue(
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
  protected async askReleaseFile(
    key: MobileSigningKey,
    question: string,
  ): Promise<string> {
    //#region @backendFunc
    let file = (await this.askReleaseValue(key, question)).trim();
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
    file = path.resolve(this.project.location, file);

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
  protected async persistReleaseConfig<K extends MobileSigningKey>(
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

    const envPath = this.project.pathFor('env.ts');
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
  protected generateAndroidKeystore(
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
    this.runNativeCommand(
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
  async resolveAndroidReleaseConfig(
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
      config.ANDROID_RELEASE_KEYSTORE_BASE64 = this.generateAndroidKeystore(
        signingDir,
        password,
        config.ANDROID_RELEASE_KEYSTORE_ALIAS,
      );
    } else {
      // An existing keystore is never regenerated; missing metadata must be
      // supplied by the user (JKS can have different key/store passwords).
      config.ANDROID_RELEASE_KEYSTORE_PASSWORD ||= await this.askReleaseValue(
        'ANDROID_RELEASE_KEYSTORE_PASSWORD',
        'Existing Android upload keystore password',
      );
      config.ANDROID_RELEASE_KEYSTORE_ALIAS ||= await this.askReleaseValue(
        'ANDROID_RELEASE_KEYSTORE_ALIAS',
        'Existing Android upload key alias (usually upload)',
      );
      config.ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD ||=
        await this.askReleaseValue(
          'ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD',
          'Existing Android upload key password (for PKCS12, normally the keystore password)',
        );
    }
    return config;
    //#endregion
  }
  //#endregion

  //#region methods / release signing / iOS resolve
  async resolveIosReleaseConfig(
    previous: Record<(typeof IOS_SIGNING_KEYS)[number], string>,
  ): Promise<typeof previous> {
    //#region @backendFunc
    const config = { ...previous };
    config.IOS_RELEASE_TEAM_ID ||= (
      await this.askReleaseValue(
        'IOS_RELEASE_TEAM_ID',
        'Apple Developer Team ID (10 characters)',
      )
    ).trim();
    if (!/^[A-Z0-9]{10}$/.test(config.IOS_RELEASE_TEAM_ID.trim())) {
      throw new Error('Invalid IOS_RELEASE_TEAM_ID');
    }
    config.IOS_RELEASE_CERTIFICATE_BASE64 ||= await this.askReleaseFile(
      'IOS_RELEASE_CERTIFICATE_BASE64',
      'Path to exported Apple Distribution certificate (.p12)',
    );
    config.IOS_RELEASE_CERTIFICATE_PASSWORD ||= await this.askReleaseValue(
      'IOS_RELEASE_CERTIFICATE_PASSWORD',
      'Password for the Apple Distribution .p12 certificate',
    );
    config.IOS_RELEASE_PROVISIONING_PROFILE_BASE64 ||=
      await this.askReleaseFile(
        'IOS_RELEASE_PROVISIONING_PROFILE_BASE64',
        'Path to App Store provisioning profile (.mobileprovision)',
      );
    return config;
    //#endregion
  }
  //#endregion

  //#region methods / release signing / write base64
  protected writeReleaseBase64(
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
  protected runNativeCommand(
    executable: string,
    args: string[],
    options: {
      cwd?: string;
      env?: NodeJS.ProcessEnv;
      capture?: boolean;
      label?: string;
      windowsVerbatimArguments?: boolean;
    } = {},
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
  protected async prepareReleaseSigning(
    target: MobileTarget,
    buildOptions: EnvOptions,
    signingDir: string,
    cleanup: ReleaseCleanup,
  ): Promise<MobileReleaseSigning> {
    //#region @backendFunc
    if (target === 'android') {
      return this.prepareAndroidRelease(buildOptions, signingDir);
    }

    return this.prepareIosRelease(buildOptions, signingDir, cleanup);
    //#endregion
  }
  //#endregion

  //#region methods / release signing / Android prepare
  protected async prepareAndroidRelease(
    buildOptions: EnvOptions,
    signingDir: string,
  ): Promise<AndroidReleaseSigning> {
    //#region @backendFunc
    const originalEnv = fse.readFileSync(this.project.pathFor('env.ts'));
    const masterPassword = await this.project.secretEnv.getMasterPassword();
    const previous = await this.decodeReleaseConfig(
      buildOptions,
      ANDROID_SIGNING_KEYS,
      masterPassword,
    );
    const config = await this.resolveAndroidReleaseConfig(previous, signingDir);

    const signing: AndroidReleaseSigning = {
      target: 'android',
      keystorePath: path.join(signingDir, 'release.keystore'),
      storePassword: config.ANDROID_RELEASE_KEYSTORE_PASSWORD,
      alias: config.ANDROID_RELEASE_KEYSTORE_ALIAS,
      keyPassword: config.ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD,
      validatorPath: path.join(signingDir, 'TaonAndroidSigningCheck.java'),
    };

    this.writeReleaseBase64(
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

    this.verifyAndroidSigning(signing);

    // Save the validated upload key BEFORE building Angular/Gradle. A failed
    // build or upload must not generate a different key on a subsequent retry.
    await this.persistReleaseConfig(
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
  protected verifyAndroidSigning(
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

    this.runNativeCommand(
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
  protected buildAndroidRelease(
    signing: AndroidReleaseSigning,
    signingDir: string,
    outputDir: string,
  ): void {
    //#region @backendFunc
    const androidDir = this.project.pathFor('native/android');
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
    ];

    if (windows) {
      // .bat files need cmd.exe, but signing values are never expanded into
      // its command string. The only expansion is the temporary script path.
      this.runNativeCommand(
        process.env.ComSpec || 'cmd.exe',
        [
          '/d',
          '/v:off',
          '/s',
          '/c',
          'gradlew.bat --no-daemon --no-configuration-cache --no-build-cache ' +
            '--init-script "%TAON_ANDROID_GRADLE_INIT%" :app:bundleRelease',
        ],
        {
          cwd: androidDir,
          env,
          windowsVerbatimArguments: true,
          label: 'Android signed AAB build',
        },
      );
    } else {
      this.runNativeCommand('sh', [gradleWrapper, ...gradleArgs], {
        cwd: androidDir,
        env,
        label: 'Android signed AAB build',
      });
    }

    const bundleDir = path.join(appBuildDir, 'outputs', 'bundle', 'release');
    const bundle = this.findReleaseFile(bundleDir, '.aab');

    this.verifyAndroidSigning(signing, bundle);

    fse.mkdirSync(outputDir, { recursive: true, mode: 0o700 });
    fse.copyFileSync(bundle, path.join(outputDir, path.basename(bundle)));
    //#endregion
  }
  //#endregion

  //#region methods / release signing / iOS prepare
  protected async prepareIosRelease(
    buildOptions: EnvOptions,
    signingDir: string,
    cleanup: ReleaseCleanup,
  ): Promise<IosReleaseSigning> {
    //#region @backendFunc
    const originalEnv = fse.readFileSync(this.project.pathFor('env.ts'));
    const masterPassword = await this.project.secretEnv.getMasterPassword();
    const previous = await this.decodeReleaseConfig(
      buildOptions,
      IOS_SIGNING_KEYS,
      masterPassword,
    );
    const config = await this.resolveIosReleaseConfig(previous);

    const teamId = config.IOS_RELEASE_TEAM_ID.trim();
    if (!/^[A-Z0-9]{10}$/.test(teamId)) {
      throw new Error('Invalid IOS_RELEASE_TEAM_ID');
    }

    const certificatePath = path.join(signingDir, 'distribution.p12');
    const profilePath = path.join(signingDir, 'distribution.mobileprovision');
    const profilePlist = path.join(signingDir, 'profile.plist');
    const keychainPath = path.join(signingDir, 'signing.keychain-db');
    const keychainPassword = randomBytes(32).toString('hex');

    this.writeReleaseBase64(
      config.IOS_RELEASE_CERTIFICATE_BASE64,
      certificatePath,
      'IOS_RELEASE_CERTIFICATE_BASE64',
    );
    this.writeReleaseBase64(
      config.IOS_RELEASE_PROVISIONING_PROFILE_BASE64,
      profilePath,
      'IOS_RELEASE_PROVISIONING_PROFILE_BASE64',
    );

    const xcodeVersion = this.runNativeCommand('xcodebuild', ['-version'], {
      capture: true,
      label: 'Xcode version check',
    });
    const xcodeMajor = Number(/Xcode\s+(\d+)/.exec(xcodeVersion)?.[1]);

    if (!Number.isInteger(xcodeMajor) || xcodeMajor < 15) {
      throw new Error('iOS release signing requires Xcode 15 or newer');
    }

    const profileXml = this.runNativeCommand(
      'security',
      ['cms', '-D', '-i', profilePath],
      {
        capture: true,
        label: 'iOS provisioning profile validation',
      },
    );
    fse.writeFileSync(profilePlist, profileXml, { mode: 0o600 });

    const readProfile = (key: string): string =>
      this.runNativeCommand(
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
      this.runNativeCommand('security', args, { capture: true, label });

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

    const profileCertificatesXml = this.runNativeCommand(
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

    await this.persistReleaseConfig(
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
  protected buildIosRelease(
    signing: IosReleaseSigning,
    signingDir: string,
    outputDir: string,
    cleanup: ReleaseCleanup,
  ): void {
    //#region @backendFunc
    const iosDir = this.project.pathFor('native/ios/App');
    const workspace = path.join(iosDir, 'App.xcworkspace');
    const project = path.join(iosDir, 'App.xcodeproj');

    if (!fse.existsSync(workspace) && !fse.existsSync(project)) {
      throw new Error('iOS Xcode project not found. Run Capacitor init first.');
    }

    const archivePath = path.join(signingDir, 'App.xcarchive');
    const exportOptionsPath = path.join(signingDir, 'ExportOptions.plist');

    const projectArgs = fse.existsSync(workspace)
      ? ['-workspace', workspace]
      : ['-project', project];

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
      this.runNativeCommand(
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
    this.runNativeCommand(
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

    this.runNativeCommand(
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

    this.runNativeCommand(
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

    this.findReleaseFile(outputDir, '.ipa');
    //#endregion
  }
  //#endregion

  //#region methods / release signing / find release file
  protected findReleaseFile(directory: string, extension: string): string {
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

  //#region methods / run partial
  async runPartial(envOptions: EnvOptions): Promise<EnvOptions> {
    //#region @backendFunc
    await this.initPartial(envOptions);
    await this.project.capacitor.run(envOptions);

    return envOptions;
    //#endregion
  }
  //#endregion

  //#region methods / open partial
  async openPartial(envOptions: EnvOptions): Promise<EnvOptions> {
    //#region @backendFunc
    await this.initPartial(envOptions);
    await this.project.capacitor.open(envOptions);

    return envOptions;
    //#endregion
  }
  //#endregion

  //#region methods / release partial
  async releasePartial(
    releaseOptions: EnvOptions,
  ): Promise<ReleasePartialOutput> {
    //#region @backendFunc
    releaseOptions = this.updateResolvedVersion(releaseOptions);

    const projectsReposToPushAndTag: string[] = [this.project.location];
    const projectsReposToPush: string[] = [];

    // A release can never accidentally fall back to an unsigned build.
    const { mobileBuildOutputLocation } = await this.buildPartial(
      releaseOptions,
      true,
    );

    process.exit(0);
    return {
      releaseType: releaseOptions.release.releaseType,
      releaseProjPath: mobileBuildOutputLocation,
      projectsReposToPush,
      projectsReposToPushAndTag,
      resolvedNewVersion: releaseOptions.release.resolvedNewVersion,
      deploymentFunction: undefined,
    };
    //#endregion
  }
  //#endregion
}
