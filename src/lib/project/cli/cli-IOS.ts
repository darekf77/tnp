//#region imports
import { MagicRenamer } from 'magic-renamer/src';
import {
  child_process,
  config,
  CoreModels,
  fse,
  os,
  path,
  tnpPackageName,
  UtilsFilesFoldersSync,
} from 'tnp-core/src';
import { _, crossPlatformPath, UtilsTerminal } from 'tnp-core/src';
import { BasePackageJson, Helpers, HelpersTaon } from 'tnp-helpers/src';

import { capacitorConfigTs } from '../../constants';
import { ReleaseArtifactTaon, ReleaseType } from '../../options';
import { ArtifactMobileAppUtils } from '../abstract/artifacts/mobile-app/artifact-mobile-app.utils';

import { BaseCli } from './base-cli';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class $Ios extends BaseCli {
  //#region debug ios app
  async debug(): Promise<void> {
    //#region @websqlFunc
    //#region @backendFunc
    if (process.platform !== 'darwin') {
      Helpers.info('iOS debugging requires macOS.');
      return;
    }

    const bundleId = this.project.taonJson.appId?.replaceAll('-', '');

    if (!bundleId) {
      Helpers.warn('Missing appId in taon.json.');
      this._exit(1);
      return;
    }

    const deviceId = await this.selectIosDevice();

    if (!deviceId) {
      this._exit(1);
      return;
    }

    Helpers.info(`Starting iOS application: ${bundleId}`);
    Helpers.info(`Device ID: ${deviceId}`);
    Helpers.info('Listening for application logs...');

    const result = child_process.spawnSync(
      'xcrun',
      [
        'devicectl',
        'device',
        'process',
        'launch',
        '--device',
        deviceId,
        '--terminate-existing',
        '--console',
        bundleId,
      ],
      {
        stdio: 'inherit',
      },
    );

    if (result.error) {
      Helpers.warn(result.error.message);
    }

    this._exit(result.status ?? 1);
    //#endregion
    //#endregion
  }
  //#endregion

  //#region select ios device
  async selectIosDevice(): Promise<string | undefined> {
    //#region @websqlFunc
    //#region @backendFunc
    const tmpDir = fse.mkdtempSync(path.join(os.tmpdir(), 'taon-ios-'));
    const jsonPath = path.join(tmpDir, 'devices.json');

    try {
      child_process.execFileSync(
        'xcrun',
        ['devicectl', 'list', 'devices', '--json-output', jsonPath],
        {
          stdio: ['ignore', 'ignore', 'inherit'],
        },
      );

      const json = JSON.parse(fse.readFileSync(jsonPath, 'utf8'));

      const devices: {
        identifier: string;
        deviceProperties: {
          name: string;
          osVersionNumber?: string;
        };
        hardwareProperties: {
          marketingName?: string;
          platform?: string;
        };
        connectionProperties: {
          tunnelState?: string;
          pairingState?: string;
          transportType?: string;
        };
      }[] = json.result?.devices || [];

      const choices: Record<string, { name: string }> = {};

      for (const device of devices) {
        const {
          identifier,
          deviceProperties,
          hardwareProperties,
          connectionProperties,
        } = device;

        if (!identifier || !deviceProperties?.name) {
          continue;
        }

        if (hardwareProperties?.platform?.toLowerCase() !== 'ios') {
          continue;
        }

        const name = deviceProperties.name;
        const model = hardwareProperties.marketingName;
        const version = deviceProperties.osVersionNumber;
        const connection = connectionProperties?.transportType;
        const state = connectionProperties?.tunnelState;

        choices[identifier] = {
          name: [name, model, version && `iOS ${version}`, connection, state]
            .filter(Boolean)
            .join(' | '),
        };
      }

      if (_.isEmpty(choices)) {
        Helpers.warn('No iOS devices found. Connect and unlock your iPhone.');
        return;
      }

      return await UtilsTerminal.select<keyof typeof choices>({
        choices,
        question: 'Select iOS device',
      });
    } finally {
      fse.rmSync(tmpDir, { recursive: true, force: true });
    }
    //#endregion
    //#endregion
  }
  //#endregion

  async run() {
    //#region @websqlFunc
    //#region @backendFunc
    if (process.platform !== 'darwin') {
      Helpers.error('iOS build is only supported on macOS', false, true);
    }
    this.project.taonJson.useMobileNativeCapacitor = true;
    await this.project.artifactsManager.artifact.mobileApp.runPartial(
      this.params.clone({
        release: {
          targetMobile: 'ios',
        },
      }),
    );
    this._exit(0);
    //#endregion
    //#endregion
  }

  async teamId() {
    //#region @websqlFunc
    //#region @backendFunc
    const teamId =
      this.project.taonJson.appleDeveloperTeamId ||
      (process.platform === 'darwin'
        ? await ArtifactMobileAppUtils.getCurrentUserTeamId()
        : undefined);

    Helpers.info(`Team ID: ${teamId}`);
    this._exit();
    //#endregion
    //#endregion
  }

  //#region google oauth configuration
  async google(): Promise<void> {
    //#region @websqlFunc
    //#region @backendFunc
    const teamId =
      this.project.taonJson.appleDeveloperTeamId ||
      (process.platform === 'darwin'
        ? await ArtifactMobileAppUtils.getCurrentUserTeamId()
        : undefined);

    const bundleId = this.project.taonJson.appId?.replaceAll('-', '');

    if (!bundleId) {
      Helpers.warn('Missing appId in taon.json.');
      this._exit(1);
      return;
    }

    console.log('');
    Helpers.info('Google OAuth — iOS configuration');
    console.log('');

    console.log('Open:');
    console.log('https://console.cloud.google.com/auth/clients');
    console.log('');

    console.log('Application type (Typ aplikacji):');
    console.log('iOS');
    console.log('');

    console.log('Name (Nazwa):');
    console.log(`${this.project.name} iOS`);
    console.log('');

    console.log('Bundle ID (Identyfikator pakietu):');
    console.log(bundleId);
    console.log('');

    console.log('App Store ID (Identyfikator App Store):');
    console.log('Leave empty if not published yet.');
    console.log('');

    console.log('Team ID (Identyfikator zespołu):');
    console.log(teamId || 'Leave empty or provide Apple Team ID.');
    console.log('');

    console.log('Firebase App Check:');
    console.log('Leave unchecked.');
    console.log('');

    Helpers.info('Create the OAuth client and copy the generated Client ID.');

    console.log('');
    console.log('Save it in your Taon session configuration:');
    console.log('');
    console.log(
      `GOOGLE_LOGIN_CLIENT_ID_CAPACITOR_IOS: '<generated-ios-client-id>',`,
    );
    console.log('');

    this._exit(0);
    //#endregion
    //#endregion
  }
  //#endregion
}

export default {
  $Ios: HelpersTaon.CLIWRAP($Ios, '$Ios'),
};
