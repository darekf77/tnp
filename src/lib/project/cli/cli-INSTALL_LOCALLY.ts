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
import {
  EnvOptions,
  ReleaseArtifactTaon,
  ReleaseArtifactTaonNamesArr,
  ReleaseType,
} from '../../options';

import { BaseCli } from './base-cli';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class $InstallLocally extends BaseCli {
  //#region methods / install locally
  async _() {
    //#region @backendFunc

    //  const choices = {
    //   vscodePlugin: {
    //     name: 'VSCode Plugin',
    //   },
    //   iosApp: {
    //     name: 'iOS App',
    //   },
    //   androidAPp: {
    //     name: 'Android App',
    //   },
    //   exit: {
    //     name: 'Exit',
    //   },
    // };

    // const chosen = await UtilsTerminal.select<keyof typeof choices>({
    //   choices,
    //   question: 'Select what to install locally:',
    // });

    const allowedArtifacts: ReleaseArtifactTaon[] = [
      ReleaseArtifactTaon.VSCODE_PLUGIN,
      ReleaseArtifactTaon.NPM_LIB_PKG_AND_CLI_TOOL,
      ReleaseArtifactTaon.MOBILE_APP,
    ];

    const options = {
      ['_']: {
        name: '< Select artifact to build/install locally >',
      },
      ...ReleaseArtifactTaonNamesArr.reverse().reduce((a, b) => {
        return {
          ...a,
          ...{
            [b]: {
              disabled: !allowedArtifacts.includes(b as ReleaseArtifactTaon),
              name: b,
            },
          },
        };
      }, {}),
    };

    let option: ReleaseArtifactTaon;
    while (true) {
      option = await UtilsTerminal.select<ReleaseArtifactTaon>({
        choices: options,
        question: 'What you wanna build/install locally ?',
      });
      if (option && option !== ('_' as any)) {
        // console.log({ option });
        break;
      }
    }

    let skipLibBuild = false;

    if (option !== 'npm-lib-and-cli-tool') {
      skipLibBuild = await UtilsTerminal.confirm({
        message: 'Skip library build ?',
        defaultValue: true,
      });
    }

    if (option === 'vscode-plugin') {
      await this._installLocally(skipLibBuild, {
        targetArtifact: option,
      });
    }

    if (option === 'npm-lib-and-cli-tool') {
      skipLibBuild = true;
      await this._installLocally(skipLibBuild, {
        targetArtifact: option,
      });
    }

    this._exit();
    //#endregion
  }
  //#endregion

  //#region methods / install locally vscode plugin
  async vscodePlugin(): Promise<void> {
    await this._installLocally(true, {
      targetArtifact: ReleaseArtifactTaon.VSCODE_PLUGIN,
    });
    this._exit();
  }
  //#endregion

  //#region methods / install locally vscode plugin prod
  async vscodePluginProd(): Promise<void> {
    await this._installLocally(
      false,
      {
        targetArtifact: ReleaseArtifactTaon.VSCODE_PLUGIN,
      },
      true,
    );
    this._exit();
  }
  //#endregion

  //#region methods / install locally cli tool
  async cliTool(): Promise<void> {
    await this._installLocally(true, {
      targetArtifact: ReleaseArtifactTaon.NPM_LIB_PKG_AND_CLI_TOOL,
    });
    this._exit();
  }
  //#endregion

  //#region methods / install locally cli tool prod
  async ciToolProd(): Promise<void> {
    await this._installLocally(
      false,
      {
        targetArtifact: ReleaseArtifactTaon.NPM_LIB_PKG_AND_CLI_TOOL,
      },
      true,
    );
    this._exit();
  }
  //#endregion

  async iosApp() {
    await this._installLocally(
      false,
      {
        targetArtifact: ReleaseArtifactTaon.MOBILE_APP,
        targetMobile: 'ios',
      },
      true,
    );
    this._exit();
  }

  async androidApp() {
    await this._installLocally(
      false,
      {
        targetArtifact: ReleaseArtifactTaon.MOBILE_APP,
        targetMobile: 'android',
      },
      true,
    );
    this._exit();
  }

  //#region methods / install locally
  private async _installLocally(
    skipLibBuild: boolean,
    releaseOpt: Pick<
      EnvOptions['release'],
      | 'targetArtifact'
      | 'removeReleaseOutputAfterLocalInstall'
      | 'envName'
      | 'envNumber'
      | 'targetMobile'
    >,
    prod?: boolean,
  ): Promise<void> {
    await this.project.release(
      this.params.clone({
        build: {
          watch: false,
          prod,
        },
        release: {
          envName: releaseOpt.envName,
          envNumber: releaseOpt.envNumber,
          skipTagGitPush: true,
          useLocalReleaseBranch: false,
          pushToAllOriginsWhenLocalReleaseBranch: true,
          skipResolvingGitChanges: true,
          targetArtifact: releaseOpt.targetArtifact,
          removeReleaseOutputAfterLocalInstall:
            releaseOpt.removeReleaseOutputAfterLocalInstall,
          releaseType: ReleaseType.LOCAL,
          releaseVersionBumpType: 'patch',
          installLocally: true,
          askUserBeforeFinalAction: false,
          skipReleaseQuestion: skipLibBuild,
          skipBuildingArtifacts: skipLibBuild
            ? [ReleaseArtifactTaon.NPM_LIB_PKG_AND_CLI_TOOL]
            : [],
        },
      }),
    );
  }
  //#endregion
}

export default {
  $InstallLocally: HelpersTaon.CLIWRAP($InstallLocally, '$InstallLocally'),
};
