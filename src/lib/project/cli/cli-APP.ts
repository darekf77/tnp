//#region imports
import { MagicRenamer } from 'magic-renamer/src';
import {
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

import { BaseCli } from './base-cli';
//#endregion

// @ts-ignore TODO weird inheritance problem

export class $App extends BaseCli {
  //#region methods /
  async _() {
    //#region @backendFunc
    const choices = {
      startAppWatch: {
        name: 'Start ng serve app for watch NORMAL node',
      },
      startAppWatchWebsql: {
        name: 'Start ng serve app for watch WEBSQL mode',
      },
      startElectronWatch: {
        name: 'Start ng serve app for watch ELECTRON mode',
      },
      startCloudflare: {
        name: 'Start ng serve app for watch CLOUDFLARE mode',
      },
    };

    const chosen = this.params['websql']
      ? 'startAppWatchWebsql'
      : await UtilsTerminal.select<keyof typeof choices>({
          choices,
          question: 'Select app development start mode:',
        });

    await this._build({
      websql: chosen === 'startAppWatchWebsql',
      electron: chosen === 'startElectronWatch',
      cloudflare: chosen === 'startCloudflare',
    });
    //#endregion
  }
  //#endregion

  //#region methods / build
  private async _build({
    websql,
    electron,
    cloudflare,
  }: {
    websql?: boolean;
    electron?: boolean;
    cloudflare?: boolean;
  }): Promise<void> {
    Helpers.info(
      `Starting ${websql ? 'WEBSQL' : 'NORMAL'} APP in watch mode...`,
    );
    await this.project.build(
      this.params.clone({
        release: {
          targetArtifact: electron
            ? ReleaseArtifactTaon.ELECTRON_APP
            : ReleaseArtifactTaon.ANGULAR_NODE_APP,
        },
        build: {
          watch: true,
          websql,
          cloudflare,
        },
      }),
    );
  }
  //#endregion

  //#region methods / electron
  async electron() {
    await this._build({ websql: false, electron: true });
  }
  //#endregion

  //#region methods / el
  async el() {
    await this.electron();
  }
  //#endregion

  //#region methods / cf
  async cf() {
    await this.cloudflare();
  }
  //#endregion

  //#region methods / electron websql
  async electronWebsql() {
    await this._build({ websql: true, electron: true });
  }
  //#endregion

  //#region methods / websql
  async websql() {
    await this._build({ websql: true });
  }
  //#endregion

  //#region methods / cloudflare
  async cloudflare() {
    await this._build({ cloudflare: true });
  }
  //#endregion

  //#region methods / normal
  async normal() {
    await this._build({ websql: false });
  }
  //#endregion


}

export default {
  $App: HelpersTaon.CLIWRAP($App, '$App'),
};
