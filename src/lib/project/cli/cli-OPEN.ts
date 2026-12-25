//#region imports
import {
  child_process,
  config,
  LibTypeEnum,
  UtilsOs,
  UtilsTempFolder,
  UtilsTerminal,
} from 'tnp-core/src';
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
import { ArtifactMobileAppUtils } from '../abstract/artifacts/mobile-app/artifact-mobile-app.utils';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class $Open extends BaseCli {
  //#region API /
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
  //#endregion

  //#region methods / temp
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
  //#endregion

  //#region methods / core container
  async CORE_CONTAINER() {
    if (!this.project?.framework?.coreContainer) {
      Helpers.error(`This is not taon project`);
    }
    await this.project?.framework?.coreContainer?.openInEditor();
    this._exit();
  }
  //#endregion

  //#region methods / core project
  async CORE_PROJECT() {
    if (!this.project?.framework?.coreProject) {
      Helpers.error(`This is not taon project`);
    }
    await this.project?.framework?.coreProject?.openInEditor();
    this._exit();
  }
  //#endregion

  //#region methods / tnp project
  async TNP_PROJECT() {
    if (!this.project?.ins?.Tnp) {
      Helpers.error(`This is not taon project`);
    }
    await this.project.ins.Tnp?.openInEditor();
    this._exit();
  }
  //#endregion

  //#region methods / unstage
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
  //#endregion

  //#region methods / device
  async device(): Promise<void> {
    //#region @backendFunc
    const devicesAndroid =
      await ArtifactMobileAppUtils.getLocalDevices('android');
    const devicesIos =
      process.platform === 'darwin'
        ? await ArtifactMobileAppUtils.getLocalDevices('ios')
        : [];

    const devices = [...devicesAndroid, ...devicesIos];

    const emulators = devices.filter(
      device =>
        device.kind === 'android-emulator' || device.kind === 'ios-simulator',
    );

    if (!emulators.length) {
      Helpers.info('No virtual devices found.');
      return;
    }

    const selected = await UtilsTerminal.select({
      choices: emulators.map(device => ({
        name: `${device.name} (${device.kind}, ${device.id})`,
        value: device,
      })),
    });

    if (!selected) {
      return;
    }

    await ArtifactMobileAppUtils.prepareLocalDevice(selected);

    this._exit();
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
