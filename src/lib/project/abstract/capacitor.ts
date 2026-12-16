//#region imports
import { RenameRule } from 'magic-renamer/src';
import {
  UtilsFilesFoldersSync,
  UtilsNetwork,
  _,
  crossPlatformPath,
  fse,
} from 'tnp-core/src';
import { BaseFeatureForProject, Helpers } from 'tnp-helpers/src';

import { capacitorConfigTs, nativeFolder } from '../../constants';

import { Project } from './project';
import { EnvOptions } from '../../options';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class Capacitor extends BaseFeatureForProject<Project> {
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
    // const localNativeFolder = this.project.pathFor(`native/${platform}`);
    // if (!Helpers.exists(localNativeFolder)) {
    //   this.project.run(`npm-run cap add ${platform}`).sync();
    // }
    this.copyNativeFiles();

    if (process.platform !== 'win32') {
      if (envOptions.release.targetMobile === 'android') {
        try {
          this.project.run('chmod +x ./native/android/gradlew').sync();
        } catch (error) {}
      }
    }
    this.project.run(`npm-run cap sync`).sync();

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
      throw new Error('Unable to detect local IPv4 address');
    }

    const serverOnline = await UtilsNetwork.checkIfServerOnline(host, port);

    if (!serverOnline) {
      throw new Error(
        `Angular development server is not running on ${host}:${port}`,
      );
    }

    const target = envOptions.release.targetMobile;
    const serverUrl = `http://${host}:${port}`;

    Helpers.info(`Starting Capacitor ${target}`);
    Helpers.info(`Development server: ${serverUrl}`);

    const envKey = 'TAON_CAPACITOR_DEV_SERVER_URL';
    const previousValue = process.env[envKey];

    try {
      process.env[envKey] = serverUrl;

      this.project.run(`npm-run cap run ${target}`).sync();
    } finally {
      if (previousValue === undefined) {
        delete process.env[envKey];
      } else {
        process.env[envKey] = previousValue;
      }
    }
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

    const files = UtilsFilesFoldersSync.getFilesFrom(capacitoConfig, {
      recursive: true,
      followSymlinks: false,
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
