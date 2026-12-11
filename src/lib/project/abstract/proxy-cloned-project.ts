//#region imports
import {
  _,
  config,
  crossPlatformPath,
  Helpers,
  UtilsExecProc,
  UtilsTempFolder,
} from 'tnp-core/src';
import { BaseFeatureForProject } from 'tnp-helpers/src';

import { buildArgs } from '../../constants';

import { Project } from './project';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class ProxyClonedProject extends BaseFeatureForProject<Project> {
  get tempRoot(): string {
    return crossPlatformPath([
      UtilsTempFolder.getPathForNodeOnly({
        prefix: 'taon-proxy-cloned',
        deleteAfterDays: 1,
      }),
    ]);
  }

  get tempLocation(): string {
    return !this.project
      ? ''
      : crossPlatformPath([this.tempRoot, _.camelCase(this.project.location)]);
  }

  async execute(argsWithParams: string): Promise<void> {
    // console.log({
    //   argsWithParams,
    // });
    Helpers.removeSymlinks(this.tempLocation);
    Helpers.remove(this.tempLocation);

    await this.project.fileFoldersOperations.copyProjectTo(this.tempLocation);
    Helpers.info(`Done copying`);
    const proxyProjCwd = crossPlatformPath([
      this.tempLocation,
      this.project.name,
    ]);
    const firstArg = _.first(argsWithParams);
    const isBuildCommand = Object.values(buildArgs).some(command => {
      const shorthand = command
        .split(':')
        .map(part => part[0])
        .join('');

      return firstArg === command || firstArg === shorthand;
    });
    if (isBuildCommand) {
      const proxy = this.project.ins.From(proxyProjCwd);
      await proxy.init();
      await proxy.secretEnv.decodeTempEnv();
    }

    await UtilsExecProc.executeUntilEndOrThrow({
      command: `${config.frameworkName} ${argsWithParams}`,
      cwd: proxyProjCwd,
    });
  }
}
