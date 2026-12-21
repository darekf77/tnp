//#region imports
import { _, chalk } from 'tnp-core/src';
import { Helpers, HelpersTaon } from 'tnp-helpers/src';

import { BaseCli } from './base-cli';
import { ArtifactMobileAppUtils } from '../abstract/artifacts/mobile-app/artifact-mobile-app.utils';
//#endregion

// @ts-ignore TODO weird inheritance problem

export class $Run extends BaseCli {
  //#region methods /
  _() {
    //#region @websqlFunc
    //#region @backendFunc
    Helpers.run(`node run.js`, {
      output: true,
      silence: false,
    }).sync();
    this._exit(0);
    //#endregion
    //#endregion
  }
  //#endregion

  //#region methods / ios
  async ios() {
    //#region @websqlFunc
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
  }
  //#endregion

  //#region methods / android
  async android() {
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
  //#endregion

  async devices() {
    //#region @backendFunc
    if (process.platform === 'darwin') {
      Helpers.info(chalk.bold(`iOS devices`));
      {
        const devices = await ArtifactMobileAppUtils.getLocalDevices('ios');
        Helpers.info(
          devices
            .map(c => chalk.green(`(${c.kind}) ${chalk.bold(c.name)} ${c.id}`))
            .join('\n'),
        );
      }
    }
    Helpers.info(chalk.bold(`Android devices`));
    {
      const devices = await ArtifactMobileAppUtils.getLocalDevices('android');
      Helpers.info(
        devices
          .map(c => chalk.magenta(`(${c.kind}) ${chalk.bold(c.name)} ${c.id}`))
          .join('\n'),
      );
    }
    this._exit(0);
    //#endregion
  }
}

export default {
  $Run: HelpersTaon.CLIWRAP($Run, 'Run'),
};
