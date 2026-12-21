//#region imports
import { config } from 'tnp-core/src';
import { CoreModels, _, UtilsTerminal, path, chalk } from 'tnp-core/src';
import { Helpers, HelpersTaon } from 'tnp-helpers/src';
import { BaseCommandLineFeature } from 'tnp-helpers/src';

import { friendlyNameForReleaseAutoConfigIsRequired } from '../../constants';
import { Models } from '../../models';
import {
  ReleaseArtifactTaon,
  EnvOptions,
  ReleaseType,
  ReleaseArtifactTaonNamesArr,
} from '../../options';
import { ArtifactMobileAppUtils } from '../abstract/artifacts/mobile-app/artifact-mobile-app.utils';
import type { Project } from '../abstract/project';

import { BaseCli } from './base-cli';
//#endregion

// @ts-ignore TODO weird inheritance problem
class $Release extends BaseCli {
  async __initialize__(): Promise<void> {
    await super.__initialize__();
    if (this.project.framework.isStandaloneProject) {
      await this.project.nodeModules.makeSureInstalled();
    }
  }

  //#region _
  public async _() {
    await this.project.releaseProcess.displayReleaseProcessMenu(this.params);
    // await this.patch();
    this._exit();
  }
  //#endregion

  //#region release process
  async _releaseProcess(
    envOptions: EnvOptions,
    releaseType: ReleaseType,
    artifact?: ReleaseArtifactTaon,
  ): Promise<void> {
    await this.project.releaseProcess.releaseByType(releaseType, envOptions);
    this._exit();
  }
  //#endregion

  //#region local
  async local(): Promise<void> {
    await this._releaseProcess(this.params, ReleaseType.LOCAL);
  }

  async localNpm(): Promise<void> {
    await this._releaseProcess(
      this.params,
      ReleaseType.LOCAL,
      ReleaseArtifactTaon.NPM_LIB_PKG_AND_CLI_TOOL,
    );
  }

  async localVscode(): Promise<void> {
    await this._releaseProcess(
      this.params,
      ReleaseType.LOCAL,
      ReleaseArtifactTaon.VSCODE_PLUGIN,
    );
  }

  async localElectron(): Promise<void> {
    await this._releaseProcess(
      this.params,
      ReleaseType.LOCAL,
      ReleaseArtifactTaon.ELECTRON_APP,
    );
  }
  //#endregion

  //#region cloud
  async cloud(): Promise<void> {
    await this._releaseProcess(this.params, ReleaseType.CLOUD_CI_TAON);
  }
  //#endregion

  //#region cloud
  async cloudflare(): Promise<void> {
    await this._releaseProcess(this.params, ReleaseType.CLOUD_CI_CLOUDFLARE);
  }
  //#endregion

  //#region manual
  async manual(): Promise<void> {
    await this._releaseProcess(this.params, ReleaseType.MANUAL_TAON);
  }
  //#endregion

  //#region static pages
  async staticPages(): Promise<void> {
    await this._releaseProcess(this.params, ReleaseType.MANUAL_STATIC_PAGES);
  }
  //#endregion

  //#region auto release

  //#region auto release / auto
  async auto(): Promise<void> {
    await this.project.release(
      this.params.clone({
        release: {
          autoReleaseUsingConfig: true,
          autoReleaseTaskName: this.firstArg,
          releaseVersionBumpType: 'patch',
          releaseType: ReleaseType.MANUAL_TAON,
        },
      }),
    );
    this._exit();
  }
  //#endregion

  //#region auto release / auto clear
  async autoClear(): Promise<void> {
    await this.project.clear();
    await this.project.release(
      this.params.clone({
        release: {
          autoReleaseUsingConfig: true,
          autoReleaseTaskName: this.firstArg,
          releaseVersionBumpType: 'patch',
          releaseType: ReleaseType.MANUAL_TAON,
        },
      }),
    );
    this._exit();
  }
  //#endregion

  //#region auto release / major
  async major(): Promise<void> {
    await this.project.release(
      this.params.clone({
        release: {
          autoReleaseUsingConfig: true,
          autoReleaseTaskName: this.firstArg,
          releaseVersionBumpType: 'major',
          releaseType: ReleaseType.MANUAL_TAON,
        },
      }),
    );
    this._exit();
  }
  //#endregion

  //#region auto release / minor
  async minor(): Promise<void> {
    await this.project.release(
      this.params.clone({
        release: {
          autoReleaseUsingConfig: true,
          autoReleaseTaskName: this.firstArg,
          releaseVersionBumpType: 'minor',
          releaseType: ReleaseType.MANUAL_TAON,
        },
      }),
    );
    this._exit();
  }
  //#endregion

  //#region auto release / patch
  async patch(): Promise<void> {
    await this.project.release(
      this.params.clone({
        release: {
          autoReleaseUsingConfig: true,
          autoReleaseTaskName: this.firstArg,
          releaseVersionBumpType: 'patch',
          releaseType: ReleaseType.MANUAL_TAON,
        },
      }),
    );
    this._exit();
  }
  //#endregion

  //#endregion

  async iosTeamId() {
    //#region @backendFunc
    const teamId = await ArtifactMobileAppUtils.getCurrentUserTeamId();
    console.log(`Team id = ${teamId}`);
    this._exit();
    //#endregion
  }
}

export default {
  $Release: HelpersTaon.CLIWRAP($Release, '$Release'),
};
