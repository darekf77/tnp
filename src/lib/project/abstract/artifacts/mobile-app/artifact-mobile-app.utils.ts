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
  UtilsFilesFoldersSync,
  UtilsSecretEnv,
  UtilsTerminal,
} from 'tnp-core/src';
import { BaseFeatureForProject, UtilsTypescript } from 'tnp-helpers/src';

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
      // console.log(`key=${key}, decoded=${decoded}`);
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
    projectLocation: string,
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
    file = path.resolve(projectLocation, file);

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
    envPath: string,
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
      // @ts-ignore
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

  //#region methods / local devices / Android SDK roots
  export function getAndroidSdkRoots(): string[] {
    //#region @backendFunc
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

    return [
      ...new Set(
        [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, defaultSdk]
          .filter((sdk): sdk is string => !!sdk)
          .map(sdk => path.resolve(sdk)),
      ),
    ].filter(sdk => fse.existsSync(sdk));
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
  //#region methods / local devices / Android tools
  export function getAndroidSdkTool(
    directory: 'platform-tools' | 'emulator' | 'cmdline-tools' | 'build-tools',
    name: 'adb' | 'emulator' | 'apkanalyzer' | 'aapt' | 'aapt2',
  ): string {
    //#region @backendFunc
    const executable =
      process.platform === 'win32'
        ? name === 'apkanalyzer'
          ? `${name}.bat`
          : `${name}.exe`
        : name;

    for (const sdk of getAndroidSdkRoots()) {
      const root = path.join(sdk, directory);

      if (!fse.existsSync(root)) {
        continue;
      }

      const candidates: string[] = [
        path.join(root, executable),
        path.join(root, 'bin', executable),
        path.join(root, 'latest', 'bin', executable),
      ];

      if (directory === 'build-tools' || directory === 'cmdline-tools') {
        const versions = fse
          .readdirSync(root, { withFileTypes: true })
          .filter(entry => entry.isDirectory())
          .map(entry => entry.name)
          .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

        for (const version of versions) {
          candidates.push(
            path.join(root, version, executable),
            path.join(root, version, 'bin', executable),
          );
        }
      }

      for (const candidate of candidates) {
        if (fse.existsSync(candidate) && fse.statSync(candidate).isFile()) {
          return candidate;
        }
      }
    }

    return executable;
    //#endregion
  }
  //#endregion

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

  //#region methods / get android apk package id
  export function getAndroidApkPackageId(apk: string): string {
    //#region @backendFunc
    apk = path.resolve(apk);

    if (!fse.existsSync(apk)) {
      throw new Error(`Android APK not found: ${apk}`);
    }

    const aapt2 = getAndroidSdkTool('build-tools', 'aapt2');

    const output = runNativeCommand(aapt2, ['dump', 'badging', apk], {
      capture: true,
      timeout: 15000,
      label: 'Read Android APK package ID',
    });

    const packageId = /^package:\s+name='([^']+)'/m.exec(output)?.[1];

    if (!packageId) {
      throw new Error(`Cannot extract Android APK package ID: ${apk}`);
    }

    return packageId;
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
