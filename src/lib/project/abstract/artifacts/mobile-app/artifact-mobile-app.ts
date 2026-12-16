//#region imports
import { Helpers, UtilsFilesFoldersSync } from 'tnp-core/src';

import { EnvOptions, ReleaseArtifactTaon } from '../../../../options';

import type { Project } from '../../project';
import { BaseArtifact, ReleasePartialOutput } from '../base-artifact';
//#endregion

export class ArtifactMobileApp extends BaseArtifact<
  {
    mobileBuildOutputLocation: string;
  },
  ReleasePartialOutput
> {
  constructor(project: Project) {
    super(project, ReleaseArtifactTaon.MOBILE_APP);
  }

  async clearPartial(options: EnvOptions): Promise<void> {
    //#region @backendFunc
    return void 0; // TODO implement
    //#endregion
  }

  async initPartial(initOptions: EnvOptions): Promise<EnvOptions> {
    //#region @backendFunc
    if (!initOptions.release.targetArtifact) {
      initOptions.release.targetArtifact = ReleaseArtifactTaon.MOBILE_APP;
    }

    if (this.project.taonJson.useMobileNativeCapacitor) {
      await this.project.capacitor.init(initOptions);
    }

    return initOptions;
    //#endregion
  }

  async buildPartial(buildOptions: EnvOptions): Promise<{
    mobileBuildOutputLocation: string;
  }> {
    //#region @backendFunc
    const target = buildOptions.release.targetMobile;

    if (target !== 'android' && target !== 'ios') {
      throw new Error(`Unsupported mobile target: ${target}`);
    }

    if (target === 'ios' && process.platform !== 'darwin') {
      throw new Error('Building iOS applications requires macOS');
    }

    const envKey = 'TAON_CAPACITOR_DEV_SERVER_URL';
    const previousValue = process.env[envKey];

    try {
      // Make sure production uses bundled Angular assets.
      delete process.env[envKey];

      const { appDistOutBrowserAngularAbsPath } =
        await this.artifacts.angularNodeApp.buildPartial(
          buildOptions.clone({
            build: {
              ssr: false,
              pwa: {
                disableServiceWorker: true,
              },
              baseHref: './',
            },
            release: {
              targetArtifact: ReleaseArtifactTaon.ANGULAR_NODE_APP,
            },
          }),
        );

      const mobileDistLocation = this.project.capacitor.mobileDistLocation;

      // Remove outdated Angular assets.
      Helpers.remove(mobileDistLocation);

      UtilsFilesFoldersSync.copy(
        appDistOutBrowserAngularAbsPath,
        mobileDistLocation,
      );

      // Prepare native files and synchronize production assets.
      await this.project.capacitor.init(buildOptions);

      Helpers.info(`Building native ${target} application...`);

      if (target === 'android') {
        this.project
          .run('npm-run cap build android' + ' --androidreleasetype AAB')
          .sync();
      } else {
        this.project
          .run('npm-run cap build ios' + ' --configuration Release')
          .sync();
      }

      const mobileBuildOutputLocation = this.project.pathFor(
        target === 'android'
          ? 'native/android/app/build/outputs/bundle/release'
          : 'native/ios/App/build',
      );

      Helpers.info(`Mobile build output: ${mobileBuildOutputLocation}`);

      return {
        mobileBuildOutputLocation,
      };
    } finally {
      if (previousValue === undefined) {
        delete process.env[envKey];
      } else {
        process.env[envKey] = previousValue;
      }
    }
    //#endregion
  }

  async runPartial(envOptions: EnvOptions): Promise<EnvOptions> {
    //#region @backendFunc
    await this.initPartial(envOptions);
    await this.project.capacitor.run(envOptions);

    return envOptions;
    //#endregion
  }

  async releasePartial(
    releaseOptions: EnvOptions,
  ): Promise<ReleasePartialOutput> {
    //#region @backendFunc
    releaseOptions = this.updateResolvedVersion(releaseOptions);

    const projectsReposToPushAndTag: string[] = [this.project.location];

    const projectsReposToPush: string[] = [];

    const { mobileBuildOutputLocation } =
      await this.buildPartial(releaseOptions);

    return {
      releaseType: releaseOptions.release.releaseType,
      releaseProjPath: mobileBuildOutputLocation,
      projectsReposToPush,
      projectsReposToPushAndTag,
      resolvedNewVersion: releaseOptions.release.resolvedNewVersion,
      deploymentFunction: undefined,
    };
    //#endregion
  }
}
