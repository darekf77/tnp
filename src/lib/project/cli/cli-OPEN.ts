//#region imports
import { config, LibTypeEnum, UtilsOs, UtilsTempFolder } from 'tnp-core/src';
import {
  CoreModels,
  _,
  crossPlatformPath,
  fse,
  glob,
  os,
  path,
} from 'tnp-core/src';
import { Helpers, HelpersTaon, UtilsVSCode } from 'tnp-helpers/src';
import { BaseCommandLineFeature } from 'tnp-helpers/src';

import {
  MESSAGES,
  packageJsonMainProject,
  taonJsonMainProject,
  TEMP_DOCS,
} from '../../constants';
import { EnvOptions } from '../../options';
import type { Project } from '../abstract/project';

import { BaseCli } from './base-cli';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class $Open extends BaseCli {
  public _() {
    Helpers.info('Opening folder...');
    let pathToFolder = this.firstArg;
    if (!pathToFolder) {
      pathToFolder = this.cwd;
    }
    if (!path.isAbsolute(pathToFolder)) {
      pathToFolder = this.project.pathFor(pathToFolder);
    }
    Helpers.openFolderInFileExplorer(pathToFolder);
    this._exit();
  }

  async temp() {
    //#region @backendFunc
    const editor = await this.ins.editor();
    const cwd = await UtilsTempFolder.getPath();
    Helpers.run(`${editor} .`, {
      cwd,
    }).sync();
    this._exit();
    //#endregion
  }

  async CORE_CONTAINER() {
    if (!this.project?.framework?.coreContainer) {
      Helpers.error(`This is not taon project`);
    }
    await this.project?.framework?.coreContainer?.openInEditor();
    this._exit();
  }

  async CORE_PROJECT() {
    if (!this.project?.framework?.coreProject) {
      Helpers.error(`This is not taon project`);
    }
    await this.project?.framework?.coreProject?.openInEditor();
    this._exit();
  }

  async TNP_PROJECT() {
    if (!this.project?.ins?.Tnp) {
      Helpers.error(`This is not taon project`);
    }
    await this.project.ins.Tnp?.openInEditor();
    this._exit();
  }

  async UNSTAGE() {
    const proj = this.project.ins.Current;
    const childrenThanAreLibs = proj.children.filter(c => {
      return c.typeIs(
        ...([LibTypeEnum.ISOMORPHIC_LIB] as CoreModels.LibType[]),
      );
    });
    const unstageProjects = childrenThanAreLibs.filter(f =>
      f.git.thereAreSomeUncommitedChangeExcept([
        packageJsonMainProject,
        taonJsonMainProject,
      ]),
    );
    for (const unstageProj of unstageProjects) {
      await unstageProj.openInEditor();
    }
    this._exit();
  }

  //#region methods / ios
  async ios() {
    //#region @websqlFunc
    if (process.platform !== 'darwin') {
      Helpers.error('iOS build is only supported on macOS', false, true);
    }
    this.project.taonJson.useMobileNativeCapacitor = true;
    await this.project.artifactsManager.artifact.mobileApp.openPartial(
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
    await this.project.artifactsManager.artifact.mobileApp.openPartial(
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
}

export default {
  $Open: HelpersTaon.CLIWRAP($Open, '$Open'),
};
