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
export class $Check extends BaseCli {
  //#region methods /
  async _() {
    //#region @backendFunc
    if (!this.project) {
      Helpers.error(
        `Please run this command inside taon project.`,
        false,
        true,
      );
    }
    await this.project.checkEnv.start();
    this._exit();
    //#endregion
  }
  //#endregion
}

export default {
  $Check: HelpersTaon.CLIWRAP($Check, '$Check'),
};
