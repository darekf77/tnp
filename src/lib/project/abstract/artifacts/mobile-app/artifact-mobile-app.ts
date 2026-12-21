//#region imports
import {
  crossPlatformPath,
  fse,
  Helpers,
  path,
  UtilsFilesFoldersSync,
} from 'tnp-core/src';

import { EnvOptions, ReleaseArtifactTaon } from '../../../../options';
import type { Project } from '../../project';
import { BaseArtifact, ReleasePartialOutput } from '../base-artifact';

import {
  ANDROID_SIGNING_KEYS,
  IOS_SIGNING_KEYS,
} from './artifact-mobile-app.models';
import type {
  MobileBuildOutput,
  MobileReleaseSigning,
  MobileTarget,
  ReleaseCleanup,
} from './artifact-mobile-app.models';
import { ArtifactMobileAppUtils } from './artifact-mobile-app.utils';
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

  //#region methods / clear partial
  async clearPartial(options: EnvOptions): Promise<void> {
    //#region @backendFunc
    Helpers.remove(this.project.pathFor('tmp-mobile-release'));
    //#endregion
  }
  //#endregion

  //#region methods / init partial
  async initPartial(initOptions: EnvOptions): Promise<EnvOptions> {
    //#region @backendFunc
    if (!initOptions.release.targetArtifact) {
      initOptions.release.targetArtifact = ReleaseArtifactTaon.MOBILE_APP;
    }

    if (this.project.taonJson.useMobileNativeCapacitor) {
      await this.project.capacitor.init(initOptions);

      //#region inject team id for ios
      if (process.platform === 'darwin') {
        let teamId = this.project.taonJson.appleDeveloperTeamId;
        if (!teamId) {
          teamId = await ArtifactMobileAppUtils.getCurrentUserTeamId();
        }

        if (teamId) {
          await ArtifactMobileAppUtils.injectTeamId(this.project, teamId);
        } else {
          Helpers.error(
            `Apple team id not available for current developer.`,
            false,
            true,
          );
        }
      }
      //#endregion
    }

    return initOptions;
    //#endregion
  }
  //#endregion

  //#region methods / build partial
  async buildPartial(
    buildOptions: EnvOptions,
    signRelease = false,
  ): Promise<MobileBuildOutput> {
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
    const cleanup: ReleaseCleanup = [];

    let releaseRoot: string | undefined;
    let signingDir: string | undefined;
    let releaseSucceeded = false;
    let signing: MobileReleaseSigning | undefined;

    try {
      // Production always uses bundled Angular assets.
      delete process.env[envKey];

      if (signRelease) {
        Helpers.info(`Validating ${target} release signing configuration...`);

        const tmpRoot = this.project.pathFor('tmp-mobile-release');
        fse.mkdirSync(tmpRoot, { recursive: true, mode: 0o700 });

        // Each release has its own files; failed builds cannot reuse old output.
        releaseRoot = fse.mkdtempSync(path.join(tmpRoot, `${target}-`));
        signingDir = path.join(releaseRoot, 'signing');
        fse.mkdirSync(signingDir, { mode: 0o700 });

        signing = await ArtifactMobileAppUtils.prepareReleaseSigning(
          this.project,
          target,
          buildOptions,
          signingDir,
          cleanup,
        );
      }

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

      Helpers.remove(mobileDistLocation);

      UtilsFilesFoldersSync.copy(
        crossPlatformPath([appDistOutBrowserAngularAbsPath, 'browser']),
        mobileDistLocation,
      );

      // Keep using Taon's existing Capacitor synchronization mechanism.
      await this.project.capacitor.init(buildOptions);

      Helpers.info(`Building native ${target} application...`);

      let mobileBuildOutputLocation: string;

      if (signing && releaseRoot && signingDir) {
        mobileBuildOutputLocation = path.join(releaseRoot, 'output');

        if (signing.target === 'android') {
          ArtifactMobileAppUtils.buildAndroidRelease(
            this.project,
            signing,
            signingDir,
            mobileBuildOutputLocation,
            !!buildOptions.release.installLocally,
          );
        } else {
          ArtifactMobileAppUtils.buildIosRelease(
            this.project,
            signing,
            signingDir,
            mobileBuildOutputLocation,
            cleanup,
          );
        }
      } else {
        // Preserve the existing behavior for regular, non-release builds.
        if (target === 'android') {
          this.project
            .run('npm-run cap build android --androidreleasetype AAB')
            .sync();
        } else {
          this.project
            .run('npm-run cap build ios --configuration Release')
            .sync();
        }

        mobileBuildOutputLocation = this.project.pathFor(
          target === 'android'
            ? 'native/android/app/build/outputs/bundle/release'
            : 'native/ios/App/build',
        );
      }

      Helpers.info(`Mobile build output: ${mobileBuildOutputLocation}`);

      releaseSucceeded = true;

      return {
        mobileBuildOutputLocation,
        iosTeamId: signing?.target === 'ios' ? signing.teamId : undefined,
      };
    } finally {
      // External resources (iOS profiles/keychains) must be cleaned up before
      // their backing files in the temporary project directory are removed.
      for (const dispose of cleanup.reverse()) {
        try {
          dispose();
        } catch {
          Helpers.info(
            'WARNING: Could not remove a temporary mobile signing resource. ' +
              'Check the macOS keychain and provisioning profile directories.',
          );
        }
      }

      try {
        if (signingDir) {
          fse.rmSync(signingDir, { recursive: true, force: true });
        }
        if (releaseRoot && !releaseSucceeded) {
          fse.rmSync(releaseRoot, { recursive: true, force: true });
        }
      } finally {
        if (previousValue === undefined) {
          delete process.env[envKey];
        } else {
          process.env[envKey] = previousValue;
        }
      }
    }
    //#endregion
  }
  //#endregion

  //#region methods / local install
  public async installLocally(
    target: MobileTarget,
    outputDir: string,
    iosTeamId?: string,
  ): Promise<boolean> {
    //#region @backendFunc
    return ArtifactMobileAppUtils.installLocally(
      this.project,
      target,
      outputDir,
      iosTeamId,
    );
    //#endregion
  }
  //#endregion

  //#region methods / release signing / public compatibility
  async resolveAndroidReleaseConfig(
    previous: Record<(typeof ANDROID_SIGNING_KEYS)[number], string>,
    signingDir: string,
  ): Promise<typeof previous> {
    //#region @backendFunc
    return ArtifactMobileAppUtils.resolveAndroidReleaseConfig(
      previous,
      signingDir,
    );
    //#endregion
  }

  async resolveIosReleaseConfig(
    previous: Record<(typeof IOS_SIGNING_KEYS)[number], string>,
  ): Promise<typeof previous> {
    //#region @backendFunc
    return ArtifactMobileAppUtils.resolveIosReleaseConfig(
      this.project,
      previous,
    );
    //#endregion
  }
  //#endregion

  //#region methods / run partial
  async runPartial(envOptions: EnvOptions): Promise<EnvOptions> {
    //#region @backendFunc
    await this.initPartial(envOptions);
    // The existing Capacitor run command owns its target picker.
    // Custom run implementations can use ArtifactMobileAppUtils.selectRunDevice
    // to share the local-install inventory and boot logic without a second prompt.
    await this.project.capacitor.run(envOptions);

    return envOptions;
    //#endregion
  }
  //#endregion

  //#region methods / open partial
  async openPartial(envOptions: EnvOptions): Promise<EnvOptions> {
    //#region @backendFunc
    await this.initPartial(envOptions);
    await this.project.capacitor.open(envOptions);

    return envOptions;
    //#endregion
  }
  //#endregion

  //#region methods / release partial
  async releasePartial(
    releaseOptions: EnvOptions,
  ): Promise<ReleasePartialOutput> {
    //#region @backendFunc
    releaseOptions = this.updateResolvedVersion(releaseOptions);

    const projectsReposToPushAndTag: string[] = [this.project.location];
    const projectsReposToPush: string[] = [];

    // A release can never accidentally fall back to an unsigned build.
    const { mobileBuildOutputLocation, iosTeamId } = await this.buildPartial(
      releaseOptions,
      true,
    );

    if (releaseOptions.release.installLocally) {
      const target = releaseOptions.release.targetMobile;

      if (target !== 'android' && target !== 'ios') {
        throw new Error('Unsupported mobile local installation target');
      }

      const installed = await this.installLocally(
        target,
        mobileBuildOutputLocation,
        iosTeamId,
      );

      // Keep the output if installation was skipped or failed.
      if (
        installed &&
        releaseOptions.release.removeReleaseOutputAfterLocalInstall
      ) {
        fse.rmSync(mobileBuildOutputLocation, { recursive: true, force: true });
      }
    }

    // Preserve the existing release command's exit behavior.
    process.exit(0);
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
  //#endregion
}
