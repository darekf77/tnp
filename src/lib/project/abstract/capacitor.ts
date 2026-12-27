//#region imports
import { RenameRule } from 'magic-renamer/src';
import {
  UtilsFilesFoldersSync,
  UtilsNetwork,
  _,
  child_process,
  crossPlatformPath,
  fse,
} from 'tnp-core/src';
import {
  BaseFeatureForProject,
  Helpers,
  UtilsTypescript,
} from 'tnp-helpers/src';

import { capacitorConfigTs, nativeFolder } from '../../constants';
import { EnvOptions } from '../../options';

import { Project } from './project';
import { ArtifactMobileAppUtils } from './artifacts/mobile-app/artifact-mobile-app.utils';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class Capacitor extends BaseFeatureForProject<Project> {
  public teamId: string;

  public get mobileDistLocation(): string {
    return this.project.pathFor(`.taon/release-manual/mobile-dist`);
  }

  public recreateMobileDist() {
    //#region make sure base files exists
    const mobileDist = this.mobileDistLocation;
    const mobileDistindexhtml = crossPlatformPath([mobileDist, 'index.html']);
    if (!Helpers.exists(mobileDist)) {
      try {
        fse.unlinkSync(mobileDist);
      } catch (error) {}
      Helpers.mkdirp(mobileDist);
    }
    if (!Helpers.exists(mobileDistindexhtml)) {
      Helpers.writeFile(
        mobileDistindexhtml,
        `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Taon Test Html</title>
</head>
<body>
  Taon Test Html
</body>
</html>

        `,
      );
    }
    //#endregion
  }

  async init(envOptions: EnvOptions): Promise<void> {
    //#region @websqlFunc
    const capacitoConfig =
      this.project.framework.coreProject.pathFor(capacitorConfigTs);

    const localCapacitorconifg = this.project.pathFor(capacitorConfigTs);

    this.recreateMobileDist();
    UtilsFilesFoldersSync.copyFile(capacitoConfig, localCapacitorconifg, {
      transformTextFn: (input): string => {
        return this.contentReplace(input);
      },
    });
    let includePlugins = this.project.framework.coreContainer.taonJson
      .getPackagesByTag('@capacitorPlugin')
      .filter(c => !!c.value)
      .map(c => c.name);

    if (
      !_.isNil(this.project.taonJson.includeOnlyCapacitorPlugins) &&
      Array.isArray(this.project.taonJson.includeOnlyCapacitorPlugins)
    ) {
      includePlugins = includePlugins.filter(f =>
        this.project.taonJson.includeOnlyCapacitorPlugins.includes(f),
      );
    }
    // console.log({ includePlugins });

    await UtilsTypescript.setValueToVariableInTsFile(
      localCapacitorconifg,
      'includePlugins',
      includePlugins,
      {
        objectPath: ['config'],
      },
    );

    //#region simlute domain
    // DOES NOT WORK
    // const domainToSimulate = envOptions.website.domain
    //   ?.replace('https://', '')
    //   ?.replace('http://', '');

    // await UtilsTypescript.setValueToVariableInTsFile(
    //   localCapacitorconifg,
    //   'hostname',
    //   domainToSimulate,
    //   {
    //     objectPath: ['config', 'server'],
    //   },
    // );
    //#endregion

    // const localNativeFolder = this.project.pathFor(`native/${platform}`);
    // if (!Helpers.exists(localNativeFolder)) {
    //   this.project.run(`npm-run cap add ${platform}`).sync();
    // }
    this.copyNativeFiles();
    // this.copyMobileIcons();
    if (process.platform !== 'win32') {
      if (envOptions.release.targetMobile === 'android') {
        try {
          this.project.run('chmod +x ./native/android/gradlew').sync();
        } catch (error) {}
      }
    }
    if (envOptions.release.targetMobile) {
      this.project.nativeAndroid.updateMainActivityAndroid();
      this.project.nativeAndroid.updateAndroidManifest();
      child_process.execSync('npm-run cap sync', {
        cwd: this.project.location,
        stdio: 'inherit',
        env: {
          ...process.env,
          TAON_CAPACITOR_INSTALL_LOCALLY: String(
            !!envOptions.release.installLocally,
          ),
        },
      });
    }

    await this.project.branding.generateMobileAssets();
    this.project.nativeIos.updatePlistGoogleLogin(envOptions);
    this.project.nativeIos.updateAppleLoginEntitlements();
    if (envOptions.release.targetMobile === 'android') {
      this.project.nativeAndroid.configureGradleMemory();
    }

    //#region inject team id for ios

    if (
      process.platform === 'darwin' &&
      !(
        envOptions.release.targetMobile === 'ios' &&
        envOptions.release.installLocally
      )
    ) {
      this.teamId = this.project.taonJson.appleDeveloperTeamId;
      if (!this.teamId) {
        this.teamId = await ArtifactMobileAppUtils.getCurrentUserTeamId();
      }

      if (this.teamId) {
        await this.project.nativeIos.injectTeamId(this.teamId);
      } else {
        Helpers.error(
          `Apple team id not available for current developer.`,
          false,
          true,
        );
      }
    }

    //#endregion

    //#endregion
  }

  async run(envOptions: EnvOptions): Promise<void> {
    //#region @backendFunc
    const port =
      await this.project.artifactsManager.artifact.angularNodeApp.appHostsRecreateHelper.APP_NG_SERVE_ARTIFACT_PORT_UNIQ_KEY(
        envOptions,
      );

    const host = await UtilsNetwork.getFirstIpV4LocalActiveIpAddress();

    if (!host) {
      Helpers.error('Unable to detect local IPv4 address', false, true);
      return;
    }

    const serverOnline = await UtilsNetwork.checkIfServerOnline(host, port);

    if (!serverOnline) {
      Helpers.error(
        `Angular development server is not running on ${host}:${port}`,
        false,
        true,
      );
      return;
    }

    const target = envOptions.release.targetMobile;
    const serverUrl = `http://${host}:${port}`;

    Helpers.info(`Starting Capacitor ${target}`);
    Helpers.info(`Development server: ${serverUrl}`);

    const command = `npm-run cap run ${target}`;

    const options = {
      cwd: this.project.location,
      stdio: 'inherit' as const,
      env: {
        ...process.env,
        TAON_CAPACITOR_DEV_SERVER_URL: serverUrl,
      },
    };

    if (target !== 'ios' || process.platform !== 'darwin') {
      child_process.execSync(command, options);
      return;
    }

    const tempDir = fse.mkdtempSync('/tmp/taon-capacitor-');
    const logFile = crossPlatformPath([tempDir, 'output.log']);
    const statusFile = crossPlatformPath([tempDir, 'status']);

    try {
      let executionError: unknown;

      try {
        child_process.execSync(
          `script -q "${logFile}" /bin/sh -c '${command}; echo $? > "${statusFile}"'`,
          options,
        );
      } catch (error) {
        executionError = error;
      }

      const status = fse.existsSync(statusFile)
        ? fse.readFileSync(statusFile, 'utf8').trim()
        : undefined;

      if (!executionError && status === '0') {
        return;
      }

      const output = fse.existsSync(logFile)
        ? fse
            .readFileSync(logFile, 'utf8')
            .replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')
            .replace(/\s+/g, ' ')
        : '';

      //#region ios developer mode
      if (/developer mode (?:is )?disabled/i.test(output)) {
        Helpers.error(
          [
            'Please enable Developer Mode on your iPhone or iPad.',
            '',
            'Settings → Privacy & Security → Developer Mode',
            '',
            'Restart your device and confirm "Turn On".',
          ].join('\n'),
          false,
          true,
        );
        return;
      }
      //#endregion

      //#region ios development team
      if (/requires a development team/i.test(output)) {
        Helpers.error(
          [
            'Please configure your Apple Development Team.',
            '',
            '1. Run npm-run cap open ios',
            '2. Select the App target in Xcode.',
            '3. Open Signing & Capabilities.',
            '4. Enable Automatically manage signing.',
            '5. Select your Apple Development Team.',
            '6. Run taon run:ios again.',
          ].join('\n'),
          false,
          true,
        );
        return;
      }
      //#endregion

      throw (
        executionError ??
        new Error(
          `Command failed: ${command} (exit code: ${status ?? 'unknown'})`,
        )
      );
    } finally {
      fse.removeSync(tempDir);
    }
    //#endregion
  }

  async open(envOptions: EnvOptions): Promise<void> {
    //#region @backendFunc
    this.project
      .run(`npm-run cap open ${envOptions.release.targetMobile}`)
      .sync();
    //#endregion
  }

  private copyMobileIcons(): void {
    //#region @backendFunc
    const project = this.project;
    const pwa = 'src/assets/generated/pwa';
    const android = 'native/android/app/src/main/res';
    const ios = 'native/ios/App/App/Assets.xcassets';

    //#region iOS
    UtilsFilesFoldersSync.copyFile(
      project.pathFor(`${pwa}/apple-touch-icon-1024x1024.png`),
      project.pathFor(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`),
    );
    //#endregion

    //#region Android
    const densities = {
      mdpi: 48,
      hdpi: 72,
      xhdpi: 96,
      xxhdpi: 144,
      xxxhdpi: 192,
    };

    for (const [density, size] of Object.entries(densities)) {
      const source = project.pathFor(
        `${pwa}/android-chrome-${size}x${size}.png`,
      );

      UtilsFilesFoldersSync.copyFile(
        source,
        project.pathFor(`${android}/mipmap-${density}/ic_launcher.png`),
      );

      UtilsFilesFoldersSync.copyFile(
        source,
        project.pathFor(`${android}/mipmap-${density}/ic_launcher_round.png`),
      );
    }
    //#endregion
    //#endregion
  }

  protected contentReplace(content: string): string {
    //#region @backendFunc
    (() => {
      const currentProjectName = this.project.taonJson.appId?.replaceAll(
        '-',
        '',
      );

      const coreProjectName =
        this.project.framework.coreProject.taonJson.appId?.replaceAll('-', '');

      const ruleStrAppId = `${coreProjectName} => ${currentProjectName}`;

      // console.log({ ruleStrAppId });
      const rules = RenameRule.from(ruleStrAppId);
      for (const rule of rules) {
        content = content
          .split('\n')
          .map(line => {
            return rule.replaceInString(line);
          })
          .join('\n');
      }
    })();

    (() => {
      const currentProjectName = _.kebabCase(this.project.nameForMobileApp);
      const coreProjectName = _.kebabCase(
        this.project.framework.coreProject.name,
      );

      const ruleStr = `${coreProjectName} => ${currentProjectName}`;

      // console.log({ ruleStr });
      const rules = RenameRule.from(ruleStr);
      for (const rule of rules) {
        content = content
          .split('\n')
          .map(line => {
            return rule.replaceInString(line);
          })
          .join('\n');
      }
    })();

    return content;
    //#endregion
  }

  copyNativeFiles(): void {
    //#region @backendFunc
    const capacitoConfig =
      this.project.framework.coreProject.pathFor(nativeFolder);

    const gitignoreIos = this.project.framework.coreProject
      .readFile([nativeFolder, 'ios', '.gitignore'])
      .split('\n')
      .map(f => f.trim())
      .filter(f => f && !f.startsWith('#'))
      .map(f => `ios/${f.replace(/^\//, '')}`);

    const gitignoreAndoid = this.project.framework.coreProject
      .readFile([nativeFolder, 'android', '.gitignore'])
      .split('\n')
      .map(f => f.trim())
      .filter(f => f && !f.startsWith('#'))
      .map(f => `android/${f.replace(/^\//, '')}`);

    const files = UtilsFilesFoldersSync.getFilesFrom(capacitoConfig, {
      recursive: true,
      followSymlinks: false,
      omitPatterns: [...gitignoreIos, ...gitignoreAndoid],
    });

    for (let index = 0; index < files.length; index++) {
      const fileAbsSource = files[index];
      const dest = this.project.pathFor(
        fileAbsSource.replace(
          this.project.framework.coreProject.location + '/',
          '',
        ),
      );

      UtilsFilesFoldersSync.copyFile(fileAbsSource, dest, {
        transformTextFn: content => {
          return this.contentReplace(content);
        },
      });
    }
    //#endregion
  }
}
