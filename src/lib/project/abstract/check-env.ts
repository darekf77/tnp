//#region imports
import {
  chalk,
  child_process,
  fse,
  Helpers,
  path,
  UtilsOs,
} from 'tnp-core/src';
import { BaseFeatureForProject } from 'tnp-helpers/src';

import type { Project } from './project';
//#endregion

type Status = 'pass' | 'warn' | 'fail';
type Check = { label: string; status: Status; detail: string };

function read(file: string): string {
  //#region @websqlFunc
  try {
    return fse.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
  //#endregion
}

function entries(dir: string): string[] {
  //#region @websqlFunc
  try {
    return fse
      .readdirSync(dir)
      .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  } catch {
    return [];
  }
  //#endregion
}

// Never run project scripts, start virtual devices or install missing packages.
function probe(file: string, ...args: string[]): Promise<string> {
  //#region @websqlFunc
  return new Promise(resolve => {
    child_process.execFile(
      file,
      args,
      { timeout: 12000, windowsHide: true, encoding: 'utf8' },
      (error, stdout, stderr) =>
        resolve(error ? '' : stdout.trim() || stderr.trim()),
    );
  });
  //#endregion
}

// @ts-ignore TODO weird inheritance problem
export class CheckEnv extends BaseFeatureForProject<Project> {
  //#region methods / start
  async start() {
    //#region @websqlFunc
    return this.checkMobileDev();
    //#endregion
  }
  //#endregion

  //#region methods / check mobile dev
  private async checkMobileDev() {
    //#region @websqlFunc
    const checks: Check[] = [];
    const { section, check } = reporter(checks);
    const mac = process.platform === 'darwin';
    const win = process.platform === 'win32';
    const root = this.project.location;
    const version = (pkg: string) => {
      let dir = root;
      while (true) {
        const json = read(
          path.join(dir, 'node_modules', '@capacitor', pkg, 'package.json'),
        );
        if (json) {
          try {
            return String(JSON.parse(json).version || '');
          } catch {
            return '';
          }
        }
        const parent = path.join(dir, '..');
        if (parent === dir) return '';
        dir = parent;
      }
    };

    section('Taon mobile · ' + process.platform + ' / ' + process.arch);
    check('Node.js', true, process.version, '');
    check('npm', await command('npm'), 'on PATH', 'Install npm or fix PATH');
    const core = version('core');
    for (const pkg of ['core', 'cli', 'android', ...(mac ? ['ios'] : [])]) {
      const v = version(pkg);
      check(
        '@capacitor/' + pkg,
        !!v && (!core || v.split('.')[0] === core.split('.')[0]),
        v,
        v
          ? 'Found ' + v + ', align major version with core ' + core
          : 'Install @capacitor/' + pkg,
      );
    }
    const config = ['ts', 'js', 'json'].find(ext =>
      exists(path.join(root, 'capacitor.config.' + ext)),
    );
    check(
      'Capacitor config',
      !!config,
      'capacitor.config.' + config,
      'Generate the mobile project with Taon',
      true,
    );

    if (win || mac || process.platform === 'linux') {
      await this.checkAndroid(root, { section, check });
    } else check('Host OS', false, '', 'Use Linux, Windows or macOS');

    if (mac) {
      await this.checkIos(root, { section, check });
    } else console.log(chalk.gray('\niOS local builds require macOS.'));

    const failed = checks.filter(c => c.status === 'fail').length;
    const warnings = checks.filter(c => c.status === 'warn').length;
    console.log(
      chalk.bold(
        '\n' +
          (checks.length - failed - warnings) +
          ' passed, ' +
          warnings +
          ' warnings, ' +
          failed +
          ' failed',
      ),
    );
    return { ok: failed === 0, failed, warnings, checks };
    //#endregion
  }
  //#endregion

  //#region methods / check android
  private async checkAndroid(root: string, { section, check }: Reporter) {
    //#region @websqlFunc
    const win = process.platform === 'win32';
    const mac = process.platform === 'darwin';
    const env = process.env;
    section('Android · build');
    const home = UtilsOs.getRealHomeDir(); // homedir();
    const studio = win
      ? [
          path.join(
            env.ProgramFiles || 'C:\\Program Files',
            'Android',
            'Android Studio',
          ),
        ]
      : mac
        ? [
            '/Applications/Android Studio.app/Contents',
            path.join(home, 'Applications/Android Studio.app/Contents'),
          ]
        : [
            '/opt/android-studio',
            path.join(home, 'android-studio'),
            '/snap/android-studio/current/android-studio',
          ];
    const ide = studio.find(exists);
    check(
      'Android Studio',
      !!ide,
      ide || '',
      'Default installation not found, CLI builds are supported',
      true,
    );
    const exe = (name: string) => name + (win ? '.exe' : '');
    const jbr = ide && path.join(ide, mac ? 'jbr/Contents/Home' : 'jbr');
    const javaHome = env.JAVA_HOME || '';
    const java = (name: string) =>
      javaHome ? path.join(javaHome, 'bin', exe(name)) : exe(name);
    const [runtime, compiler] = await Promise.all([
      probe(java('java'), '-version'),
      probe(java('javac'), '-version'),
    ]);
    const major = Number(compiler.match(/javac (\d+)/)?.[1]);
    check(
      'JDK 21+ (Taon target)',
      major >= 21 &&
        !!runtime &&
        new RegExp('"' + major + '[.+"-]').test(runtime),
      compiler + ' · ' + (javaHome || 'PATH'),
      'Check java and javac. Set JAVA_HOME to ' +
        (jbr && exists(jbr) ? jbr : 'a compatible JDK 21+'),
    );
    if (mac) {
      // Gradle can run on a newer JVM while plugins require javac 21.
      const registered = await probe(
        '/usr/libexec/java_home',
        '-F',
        '-v',
        '21',
      );
      const candidates = new Set([javaHome, registered, jbr]);
      let toolchain = '';
      for (const dir of candidates) {
        if (!dir || !path.isAbsolute(dir)) continue;
        const bin = path.join(dir, 'bin');
        if (!exists(path.join(bin, 'javac'))) continue;
        const [jdk, javac] = await Promise.all([
          probe(path.join(bin, 'java'), '-version'),
          probe(path.join(bin, 'javac'), '-version'),
        ]);
        if (/"21[.+"-]/.test(jdk) && /\bjavac 21(?:[.+-]|\s|$)/.test(javac)) {
          toolchain = dir;
          break;
        }
      }
      check(
        'JDK 21 toolchain (Android plugins)',
        !!toolchain,
        toolchain,
        'No JDK 21 found in JAVA_HOME, macOS registry or Android Studio. ' +
          'Run brew install --cask temurin@21 or set JAVA_HOME to a full JDK 21. ' +
          'Verify with /usr/libexec/java_home -V',
      );
    }
    check(
      'keytool',
      !!(await probe(java('keytool'), '-help')),
      'available',
      'Install a full JDK for signing',
      true,
    );

    const android = path.join(root, 'android');
    const local = read(path.join(android, 'local.properties'))
      .match(/^\s*sdk\.dir\s*=\s*(.+)$/m)?.[1]
      ?.trim()
      .replace(/\\([\\: ])/g, '$1');
    const fallback = win
      ? path.join(
          env.LOCALAPPDATA || path.join(home, 'AppData/Local'),
          'Android/sdk',
        )
      : path.join(home, mac ? 'Library/Android/sdk' : 'Android/Sdk');
    const sdk = local || env.ANDROID_HOME || env.ANDROID_SDK_ROOT || fallback;
    check(
      'SDK directory',
      exists(sdk),
      sdk,
      'Set ANDROID_HOME or fix sdk.dir (' + sdk + ')',
    );
    check(
      'ANDROID_HOME',
      !!env.ANDROID_HOME &&
        (!env.ANDROID_SDK_ROOT || env.ANDROID_SDK_ROOT === env.ANDROID_HOME),
      env.ANDROID_HOME || '',
      'Set ANDROID_HOME and remove conflicting ANDROID_SDK_ROOT',
      true,
    );

    const api = read(path.join(android, 'variables.gradle')).match(
      /^\s*(?:compileSdkVersion|compileSdk)\s*=\s*['"]?(\d+(?:\.\d+)?)['"]?(?=\s|;|$)/m,
    )?.[1];

    const platforms = entries(path.join(sdk, 'platforms')).filter(
      p =>
        /^android-\d+(?:\.\d+)?$/.test(p) &&
        exists(path.join(sdk, 'platforms', p, 'android.jar')),
    );

    // Treat android-37 and android-37.0 as equivalent.
    const normalizeApi = (version: string): string =>
      version.replace(/\.0$/, '');

    const hasRequiredPlatform = api
      ? platforms.some(p => normalizeApi(p) === 'android-' + normalizeApi(api))
      : platforms.length > 0;

    check(
      'SDK platform',
      hasRequiredPlatform,
      platforms.join(', '),
      `Install Android SDK Platform ${api || 'matching compileSdk'} ` +
        `(found ${platforms.join(', ') || 'none'})`,
    );

    const tools = path.join(sdk, 'cmdline-tools');
    for (const tool of ['sdkmanager', 'avdmanager']) {
      const found = entries(tools).some(v =>
        exists(path.join(tools, v, 'bin', tool + (win ? '.bat' : ''))),
      );
      check(
        tool,
        found || (await command(tool)),
        'installed',
        'Install Android SDK Command-line Tools',
        true,
      );
    }
    check(
      'SDK licenses',
      !!read(path.join(sdk, 'licenses/android-sdk-license')).trim(),
      'license file present',
      'Review sdkmanager --licenses',
      true,
    );
    if (exists(android)) {
      const wrapper = path.join(android, win ? 'gradlew.bat' : 'gradlew');
      let runnable = false;
      try {
        fse.accessSync(wrapper, win ? fse.constants.R_OK : fse.constants.X_OK);
        runnable = true;
      } catch {}
      check(
        'Gradle wrapper',
        runnable &&
          ['jar', 'properties'].every(ext =>
            exists(path.join(android, 'gradle/wrapper/gradle-wrapper.' + ext)),
          ),
        'ready',
        'Restore wrapper files' +
          (win ? '' : ' and run chmod +x android/gradlew'),
      );
    } else {
      check(
        'Android project',
        false,
        '',
        'Generate android/ before building',
        true,
      );
    }

    section('Android · devices');
    const binary = (dir: string, name: string) => {
      const file = path.join(sdk, dir, exe(name));
      return exists(file) ? file : exe(name);
    };
    const adb = binary('platform-tools', 'adb');
    const emulator = binary('emulator', 'emulator');
    const adbVersion = await probe(adb, 'version');
    check(
      'ADB',
      !!adbVersion,
      adbVersion.split('\n')[0],
      'Install SDK Platform-Tools',
    );
    const devices = adbVersion ? await probe(adb, 'devices') : '';
    const ready = devices
      .split('\n')
      .filter(line => /^\S+\s+device\s*$/.test(line)).length;
    check(
      'ADB devices',
      ready > 0,
      ready + ' online',
      /unauthorized/.test(devices)
        ? 'Authorize USB debugging on the device'
        : 'Connect a device or boot an emulator',
      true,
    );
    const emu = await probe(emulator, '-version');
    check(
      'Emulator',
      !!emu,
      emu.split('\n')[0],
      'Install Android Emulator for virtual devices',
      true,
    );
    if (emu) {
      const avds = await probe(emulator, '-list-avds');
      check(
        'Virtual devices',
        !!avds,
        avds.split(/\r?\n/).join(', '),
        'Create an AVD in Device Manager',
        true,
      );
      const accel = await probe(emulator, '-accel-check');
      check(
        'Hardware acceleration',
        /accel:\s*0\b/i.test(accel),
        'available',
        win
          ? 'Check virtualization and Windows Hypervisor Platform'
          : mac
            ? 'Check Hypervisor.framework'
            : 'Check KVM and /dev/kvm permissions',
        true,
      );
    }
    //#endregion
  }
  //#endregion

  //#region methods / check ios
  private async checkIos(root: string, { section, check }: Reporter) {
    //#region @websqlFunc
    section('iOS · Xcode');
    const developer = await probe('xcode-select', '-p');
    check(
      'Developer directory',
      !!developer && !developer.endsWith('/CommandLineTools'),
      developer,
      'Select full Xcode in Xcode Settings → Locations',
    );
    const xcode = await probe('xcodebuild', '-version');
    check(
      'Xcode',
      !!xcode,
      xcode.split('\n')[0],
      'Install and open Xcode to complete setup',
    );
    check(
      'First launch',
      await new Promise<boolean>(resolve =>
        child_process.execFile(
          'xcodebuild',
          ['-checkFirstLaunchStatus'],
          { timeout: 12000 },
          err => resolve(!err),
        ),
      ),
      'complete',
      'Open Xcode and finish first launch and license setup',
    );
    for (const sdk of ['iphoneos', 'iphonesimulator']) {
      const v = await probe('xcrun', '--sdk', sdk, '--show-sdk-version');
      check(
        sdk,
        !!v,
        v,
        'Install iOS support in Xcode',
        sdk === 'iphonesimulator',
      );
    }
    const sims = await probe('xcrun', 'simctl', 'list', 'devices', 'available');
    check(
      'iOS Simulator',
      /\b(iPhone|iPad).*\((Shutdown|Booted)\)/.test(sims),
      'available',
      'Install an iOS runtime and create a simulator',
      true,
    );
    const ios = path.join(root, 'ios/App');
    check(
      'iOS project',
      exists(path.join(ios, 'App.xcodeproj')),
      'found',
      'Generate ios/ before building',
      true,
    );
    if (exists(path.join(ios, 'Podfile'))) {
      const pod = await probe('pod', '--version');
      check('CocoaPods', !!pod, pod, 'Install CocoaPods for this Podfile');
    } else {
      const swift = await probe('xcrun', 'swift', 'package', '--version');
      check(
        'Swift Package Manager',
        !!swift,
        swift,
        'Check the Xcode Swift toolchain',
      );
    }
    const signing = await probe(
      'security',
      'find-identity',
      '-v',
      '-p',
      'codesigning',
    );
    check(
      'Apple development identity',
      /"(Apple Development|iPhone Developer):/.test(signing),
      'found',
      'Configure signing in Xcode for physical devices',
      true,
    );
    //#endregion
  }
  //#endregion
}

const exists = (p: string) => Helpers.exists(p);
const command = async (name: string) => {
  //#region @websqlFunc
  try {
    return !!(await UtilsOs.commandExistsAsync(name));
  } catch {
    return false;
  }
  //#endregion
};

type Reporter = ReturnType<typeof reporter>;

function reporter(checks: Check[]) {
  //#region @websqlFunc
  const section = (name: string) => console.log(chalk.bold('\n' + name));
  const check = (
    label: string,
    ok: boolean,
    value: string,
    fix: string,
    optional = false,
  ) => {
    const status: Status = ok ? 'pass' : optional ? 'warn' : 'fail';
    const detail = ok ? value : fix;
    checks.push({ label, status, detail });
    const color = ok ? chalk.green : optional ? chalk.yellow : chalk.red;
    console.log(
      '  ' +
        color(ok ? '[✓]' : optional ? '[!]' : '[✗]') +
        ' ' +
        label +
        ' — ' +
        detail,
    );
  };
  return { section, check };
  //#endregion
}
