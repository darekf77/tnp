//#region imports
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';

import { child_process, decodeEnv, path, UtilsTerminal } from 'tnp-core/src';
import { Helpers, HelpersTaon, UtilsTypescript } from 'tnp-helpers/src';

import { EnvOptions } from '../../options';
import { ArtifactMobileAppUtils } from '../abstract/artifacts/mobile-app/artifact-mobile-app.utils';

import { BaseCli } from './base-cli';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class $Android extends BaseCli {
  //#region sha1
  /**
   * Display Android release certificate fingerprints.
   */
  async sha1(): Promise<void> {
    //#region @backendFunc
    const fingerprints =
      await this.project.nativeAndroid.getReleaseFingerprints();

    if (!fingerprints) {
      this._exit(1);
      return;
    }

    console.log('');
    Helpers.info('Android release certificate fingerprints');
    console.log('');

    console.log(`Alias:   ${fingerprints.alias}`);
    console.log(`SHA-1:   ${fingerprints.sha1}`);

    if (fingerprints.sha256) {
      console.log(`SHA-256: ${fingerprints.sha256}`);
    }

    console.log('');
    console.log('Google Cloud OAuth configuration:');
    console.log('https://console.cloud.google.com/auth/clients');
    console.log('');

    this._exit(0);
    //#endregion
  }
  //#endregion

  async run() {
    //#region @websqlFunc
    this.project.taonJson.useMobileNativeCapacitor = true;
    await this.project.artifactsManager.artifact.mobileApp.runPartial(
      this.params.clone({
        release: {
          targetMobile: 'android',
        },
      }),
    );
    this._exit(0);
    //#endregion
  }

  //#region google oauth configuration
  /**
   * Display Android Google OAuth client configuration.
   */
  async google(): Promise<void> {
    //#region @backendFunc
    const packageName = this.project.taonJson.appId?.replaceAll('-', '');

    if (!packageName) {
      Helpers.warn('Missing appId in taon.json.');
      this._exit(1);
      return;
    }

    const fingerprints =
      await this.project.nativeAndroid.getReleaseFingerprints();

    if (!fingerprints) {
      this._exit(1);
      return;
    }

    console.log('');
    Helpers.info('Google OAuth — Android configuration');
    console.log('');

    console.log('Open:');
    console.log('https://console.cloud.google.com/auth/clients');
    console.log('');

    console.log('Application type (Typ aplikacji):');
    console.log('Android');
    console.log('');

    console.log('Name (Nazwa):');
    console.log(`${this.project.name} Android`);
    console.log('');

    console.log('Package name (Nazwa pakietu):');
    console.log(packageName);
    console.log('');

    console.log('SHA-1 certificate fingerprint');
    console.log('(Odcisk cyfrowy certyfikatu SHA-1):');
    console.log(fingerprints.sha1);
    console.log('');

    if (fingerprints.sha256) {
      console.log('Additional information — SHA-256:');
      console.log(fingerprints.sha256);
      console.log('');
    }

    Helpers.info('Create the OAuth client and copy the generated Client ID.');

    console.log('');
    console.log('Save it in your Taon session configuration:');
    console.log('');
    console.log(
      `GOOGLE_LOGIN_CLIENT_ID_CAPACITOR_ANDROID: '<generated-android-client-id>',`,
    );

    Helpers.info(
      'For Google Play distribution, register an additional ' +
        'Android OAuth client using the Google Play app signing ' +
        'certificate SHA-1 if it differs from this certificate.',
    );

    console.log('');

    this._exit(0);
    //#endregion
  }
  //#endregion

  //#region debug
  async debug(): Promise<void> {
    //#region @backendFunc
    const devices = await ArtifactMobileAppUtils.getLocalDevices('android');

    const runningDevices = devices.filter(device => !!device.id);

    if (!runningDevices.length) {
      Helpers.info('No running Android devices found.');
      return;
    }

    const device = await UtilsTerminal.select({
      choices: runningDevices.map(device => ({
        name: device.name,
        value: device,
      })),
    });

    if (!device) {
      return;
    }

    child_process.spawnSync(
      'adb',
      [
        '-s',
        device.id,
        'logcat',
        '-v',
        'time',
        'AndroidRuntime:V',
        'ActivityManager:V',
        'ActivityTaskManager:V',
        'Capacitor:V',
        'Capacitor/Console:V',
        'SocialLogin:V',
        'chromium:V',
        '*:S',
      ],
      {
        stdio: 'inherit',
      },
    );
    //#endregion
  }
  //#endregion
}

export default {
  $Android: HelpersTaon.CLIWRAP($Android, '$Android'),
};
