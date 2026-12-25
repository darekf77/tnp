//#region imports
import { MagicRenamer } from 'magic-renamer/src';
import {
  child_process,
  config,
  CoreModels,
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
    //#region @backendFunc
    if (process.platform !== 'darwin') {
      Helpers.info('iOS debugging requires macOS.');
      return;
    }

    child_process.spawnSync(
      'xcrun',
      [
        'simctl',
        'spawn',
        'booted',
        'log',
        'stream',
        '--level',
        'debug',
        '--style',
        'compact',
        '--predicate',
        'process == "App"',
      ],
      {
        stdio: 'inherit',
      },
    );
    //#endregion
  }
  //#endregion

  async teamId() {
    //#region @backendFunc
    const teamId =
      this.project.taonJson.appleDeveloperTeamId ||
      (process.platform === 'darwin'
        ? await ArtifactMobileAppUtils.getCurrentUserTeamId()
        : undefined);

    Helpers.info(`Team ID: ${teamId}`);
    this._exit();
    //#endregion
  }

  //#region google oauth configuration
  async google(): Promise<void> {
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
  }
  //#endregion
}

export default {
  $Ios: HelpersTaon.CLIWRAP($Ios, '$Ios'),
};
