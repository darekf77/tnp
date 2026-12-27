//#region imports
import { spawn, spawnSync } from 'node:child_process'; // @backend
import { execFileSync } from 'node:child_process'; // @backend
import { createHash, randomBytes } from 'node:crypto'; // @backend
import { X509Certificate } from 'node:crypto'; // @backend

import { RenameRule } from 'magic-renamer/src';
import {
  UtilsFilesFoldersSync,
  UtilsNetwork,
  UtilsTerminal,
  _,
  child_process,
  crossPlatformPath,
  decodeEnv,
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

import { ArtifactMobileAppUtils } from './artifacts/mobile-app/artifact-mobile-app.utils';
import { Project } from './project';
import {
  ANDROID_SIGNING_KEYS,
  AndroidReleaseSigning,
} from './artifacts/mobile-app/artifact-mobile-app.models';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class NativeAndroid extends BaseFeatureForProject<Project> {
  //#region methods / release signing / Android prepare
  async prepareAndroidRelease(
    buildOptions: EnvOptions,
    signingDir: string,
  ): Promise<AndroidReleaseSigning> {
    //#region @backendFunc
    const originalEnv = fse.readFileSync(this.project.pathFor('env.ts'));
    const masterPassword = await this.project.secretEnv.getMasterPassword();
    const previous = await ArtifactMobileAppUtils.decodeReleaseConfig(
      buildOptions,
      ANDROID_SIGNING_KEYS,
      masterPassword,
    );
    const config = await ArtifactMobileAppUtils.resolveAndroidReleaseConfig(
      previous,
      signingDir,
    );

    const signing: AndroidReleaseSigning = {
      target: 'android',
      keystorePath: path.join(signingDir, 'release.keystore'),
      storePassword: config.ANDROID_RELEASE_KEYSTORE_PASSWORD,
      alias: config.ANDROID_RELEASE_KEYSTORE_ALIAS,
      keyPassword: config.ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD,
      validatorPath: path.join(signingDir, 'TaonAndroidSigningCheck.java'),
    };

    ArtifactMobileAppUtils.writeReleaseBase64(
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

    ArtifactMobileAppUtils.verifyAndroidSigning(signing);

    // Save the validated upload key BEFORE building Angular/Gradle. A failed
    // build or upload must not generate a different key on a subsequent retry.
    await ArtifactMobileAppUtils.persistReleaseConfig(
      this.project.pathFor('env.ts'),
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

  //#region methods / release signing / Android build
  buildAndroidRelease(
    signing: AndroidReleaseSigning,
    signingDir: string,
    outputDir: string,
    installLocally = false,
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
      ...(installLocally ? [':app:assembleRelease'] : []),
    ];

    if (windows) {
      // .bat files need cmd.exe, but signing values are never expanded into
      // its command string. The only expansion is the temporary script path.
      ArtifactMobileAppUtils.runNativeCommand(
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
      ArtifactMobileAppUtils.runNativeCommand(
        'sh',
        [gradleWrapper, ...gradleArgs],
        {
          cwd: androidDir,
          env,
          label: 'Android signed AAB build',
        },
      );
    }

    const bundleDir = path.join(appBuildDir, 'outputs', 'bundle', 'release');
    const bundle = ArtifactMobileAppUtils.findReleaseFile(bundleDir, '.aab');

    ArtifactMobileAppUtils.verifyAndroidSigning(signing, bundle);

    fse.mkdirSync(outputDir, { recursive: true, mode: 0o700 });
    fse.copyFileSync(bundle, path.join(outputDir, path.basename(bundle)));

    // AAB is for Google Play; an APK is needed by adb install.
    // assembleRelease uses the same signing configuration as bundleRelease.
    if (installLocally) {
      const apk = ArtifactMobileAppUtils.findReleaseFile(
        path.join(appBuildDir, 'outputs', 'apk', 'release'),
        '.apk',
      );
      fse.copyFileSync(apk, path.join(outputDir, path.basename(apk)));
    }
    //#endregion
  }
  //#endregion

  //#region methods / update main activity
  updateMainActivityAndroid(): void {
    //#region @backendFunc
    const currentProjectName = this.project.taonJson.appId?.replaceAll('-', '');

    const javaCode = `

package ${currentProjectName};

import android.os.Bundle;
import android.content.Intent;

import androidx.activity.EdgeToEdge;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;

import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;

public class MainActivity extends BridgeActivity
    implements ModifiedMainActivityForSocialLoginPlugin {

    // Edge-to-edge support
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    // Google native offline login support
    @Override
    public void onActivityResult(
        int requestCode,
        int resultCode,
        Intent data
    ) {
        super.onActivityResult(requestCode, resultCode, data);

        if (
            requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN &&
            requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX
        ) {
            PluginHandle handle = getBridge().getPlugin("SocialLogin");

            if (handle == null) {
                return;
            }

            Plugin plugin = handle.getInstance();

            if (plugin instanceof SocialLoginPlugin) {
                ((SocialLoginPlugin) plugin)
                    .handleGoogleLoginIntent(requestCode, data);
            }
        }
    }

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {}
}`;

    const mainActivityPath = UtilsFilesFoldersSync.getFilesFrom(
      this.project.pathFor('native/android/app/src'),
      {
        recursive: true,
        followSymlinks: false,
      },
    ).filter(f => path.basename(f) === 'MainActivity.java');

    UtilsFilesFoldersSync.writeFile(mainActivityPath, javaCode);
    //#endregion
  }
  //#endregion

  //#region methods / update android manifest
  updateAndroidManifest(): void {
    //#region @backendFunc
    const manifestPath = this.project.pathFor(
      'native/android/app/src/main/AndroidManifest.xml',
    );

    const content = this.project.readFile(
      'native/android/app/src/main/AndroidManifest.xml',
    );
    const cheerio = require('cheerio');
    const $ = cheerio.load(content, {
      xmlMode: true,
    });

    const mainActivity = $('application > activity').filter((_, el) => {
      const name = $(el).attr('android:name');
      return (
        name === '.MainActivity' || name?.endsWith('.MainActivity') === true
      );
    });

    if (mainActivity.length !== 1) {
      throw new Error(`Expected exactly one MainActivity in ${manifestPath}`);
    }

    mainActivity.attr('android:exported', 'true');
    mainActivity.attr('android:launchMode', 'singleTask');

    // Remove previously generated Apple login intent filter
    mainActivity
      .children('intent-filter')
      .filter((_, el) => {
        return $(el)
          .children('data')
          .toArray()
          .some(data => $(data).attr('android:host') === 'apple-auth');
      })
      .remove();

    // Register Apple login callback
    mainActivity.append(`
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data
                    android:scheme="\${applicationId}"
                    android:host="apple-auth" />
            </intent-filter>
        `);

    UtilsFilesFoldersSync.writeFile(manifestPath, $.xml());

    Helpers.info('Configured Android Apple Login deep link.');
    //#endregion
  }
  //#endregion

  //#region methods / local install / Android
  async installAndroidLocally(outputDir: string): Promise<boolean> {
    //#region @backendFunc
    const apk = ArtifactMobileAppUtils.findReleaseFile(outputDir, '.apk');
    const adb = ArtifactMobileAppUtils.getAndroidAdb();
    const devices = await ArtifactMobileAppUtils.selectDevices('android');

    if (!devices.length) {
      return false;
    }

    const packageId = ArtifactMobileAppUtils.getAndroidApkPackageId(apk);

    for (const device of devices) {
      const serial = await ArtifactMobileAppUtils.prepareLocalDevice(device);

      Helpers.info(`Installing ${path.basename(apk)} on ${device.name}...`);

      const result = spawnSync(adb, ['-s', serial, 'install', '-r', apk], {
        encoding: 'utf8',
        windowsHide: true,
      });

      const output = [result.stdout, result.stderr].filter(Boolean).join('\n');

      if (result.error || result.status !== 0) {
        if (
          !result.error &&
          output.includes('INSTALL_FAILED_UPDATE_INCOMPATIBLE')
        ) {
          Helpers.info(`Incompatible signature detected for ${packageId}.`);

          Helpers.info('Removing existing application and its local data...');

          ArtifactMobileAppUtils.runNativeCommand(
            adb,
            ['-s', serial, 'uninstall', packageId],
            {
              label: `Uninstall ${packageId}`,
            },
          );

          ArtifactMobileAppUtils.runNativeCommand(
            adb,
            ['-s', serial, 'install', '-r', apk],
            {
              label: `Reinstall ${packageId}`,
            },
          );
        } else {
          throw new Error(
            `Android installation failed: ${
              result.error?.message || output || result.status
            }`,
          );
        }
      }

      Helpers.info(`Installed on ${device.name}.`);

      ArtifactMobileAppUtils.runNativeCommand(
        adb,
        [
          '-s',
          serial,
          'shell',
          'monkey',
          '-p',
          packageId,
          '-c',
          'android.intent.category.LAUNCHER',
          '1',
        ],
        {
          label: `Launch ${packageId}`,
        },
      );

      Helpers.info(`Installed and launched on ${device.name}.`);
    }

    return true;
    //#endregion
  }
  //#endregion

  //#region get release fingerprints
  public async getReleaseFingerprints(): Promise<
    | {
        alias: string;
        sha1: string;
        sha256?: string;
      }
    | undefined
  > {
    //#region @backendFunc
    const pathToEnvTs = this.project.pathFor('env.ts');

    UtilsTypescript.clearRequireCacheRecursive(pathToEnvTs);

    const env: Partial<EnvOptions> = require(pathToEnvTs)?.default;

    let decodedKeystoreBase64: string;
    let decodedKeystorePassword: string;
    let decodedKeystoreAlias: string;
    let masterPassword: string;

    //#region decode from env.ts
    while (true) {
      masterPassword = await this.project.secretEnv.getMasterPassword();

      if (!masterPassword) {
        masterPassword = await this.project.secretEnv.getMasterPassword(true);
      }

      try {
        decodedKeystoreBase64 = await decodeEnv(
          env.config.ANDROID_RELEASE_KEYSTORE_BASE64(),
          masterPassword,
        );

        decodedKeystorePassword = await decodeEnv(
          env.config.ANDROID_RELEASE_KEYSTORE_PASSWORD(),
          masterPassword,
        );

        decodedKeystoreAlias = await decodeEnv(
          env.config.ANDROID_RELEASE_KEYSTORE_ALIAS(),
          masterPassword,
        );

        await this.project.secretEnv.tryToSaveGoodMasterPassword(
          masterPassword,
        );

        break;
      } catch (error) {
        const tryAgain =
          await UtilsTerminal.pressAnyKeyToTryAgainErrorOccurred(error);

        if (tryAgain) {
          continue;
        }

        return;
      }
    }
    //#endregion

    //#region extract release certificate fingerprint
    const tempDir = fse.mkdtempSync(
      path.join(os.tmpdir(), 'taon-android-signing-'),
    );

    const keystorePath = path.join(tempDir, 'release.keystore');

    const alias = decodedKeystoreAlias || 'upload';

    try {
      fse.writeFileSync(
        keystorePath,
        Buffer.from(decodedKeystoreBase64, 'base64'),
        {
          mode: 0o600,
        },
      );

      const output = execFileSync(
        'keytool',
        [
          '-J-Duser.language=en',
          '-J-Duser.country=US',
          '-list',
          '-v',
          '-keystore',
          keystorePath,
          '-alias',
          alias,
          '-storepass:env',
          'TAON_KEYSTORE_PASSWORD',
        ],
        {
          encoding: 'utf8',
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
          env: {
            ...process.env,
            TAON_KEYSTORE_PASSWORD: decodedKeystorePassword,
          },
        },
      );

      const sha1 = output
        .match(/SHA1:\s*((?:[A-F0-9]{2}:){19}[A-F0-9]{2})/i)?.[1]
        ?.toUpperCase();

      const sha256 = output
        .match(/SHA256:\s*((?:[A-F0-9]{2}:){31}[A-F0-9]{2})/i)?.[1]
        ?.toUpperCase();

      if (!sha1) {
        throw new Error('Unable to extract Android release SHA-1 fingerprint.');
      }

      return {
        alias,
        sha1,
        sha256,
      };
    } catch (error) {
      Helpers.warn(
        'Unable to read Android release keystore. ' +
          'Check your keystore credentials and Java installation.',
      );

      return;
    } finally {
      fse.rmSync(tempDir, {
        recursive: true,
        force: true,
      });
    }
    //#endregion
    //#endregion
  }
  //#endregion

  configureGradleMemory(): void {
    //#region @backendFunc
    const gradlePropertiesPath = this.project.pathFor(
      'native/android/gradle.properties',
    );

    const totalMemoryGb = os.totalmem() / 1024 ** 3;

    const heapGb = Math.max(2, Math.min(8, Math.floor(totalMemoryGb / 4)));

    const properties = {
      'org.gradle.jvmargs': `-Xmx${heapGb}g -XX:MaxMetaspaceSize=1g -Dfile.encoding=UTF-8`,
    };

    let content = fse.existsSync(gradlePropertiesPath)
      ? fse.readFileSync(gradlePropertiesPath, 'utf8')
      : '';

    for (const [key, value] of Object.entries(properties)) {
      const escapedKey = key.replace(/\./g, '\\.');
      const regex = new RegExp(`^\\s*${escapedKey}\\s*=.*$`, 'm');

      const line = `${key}=${value}`;

      if (regex.test(content)) {
        content = content.replace(regex, line);
      } else {
        content = `${content.trimEnd()}\n${line}\n`;
      }
    }

    fse.outputFileSync(gradlePropertiesPath, content);

    Helpers.info(`Android Gradle heap configured: ${heapGb} GB`);
    //#endregion
  }
}
