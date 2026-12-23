import { walk } from 'lodash-walk-object/src';
import {
  chalk,
  config,
  LibTypeEnum,
  UtilsEnv,
  UtilsTerminal,
} from 'tnp-core/src';
import { Helpers } from 'tnp-core/src';
import { CoreModels, _, crossPlatformPath } from 'tnp-core/src';

import { DOCKER_TEMPLATES } from './constants';
import { Models } from './models';
import { EnvOptionsRequiredKeys } from './options-required-keys';
import type { MobileTarget } from './project/abstract/artifacts/mobile-app/artifact-mobile-app.models';
import type { Project } from './project/abstract/project';

//#region release artifact taon
/**
 * All possible release types for taon
 * for MANUAL/CLOUD release
 */
export enum ReleaseArtifactTaon {
  /**
   * Npm lib package and global cli tool
   */
  NPM_LIB_PKG_AND_CLI_TOOL = 'npm-lib-and-cli-tool',

  /**
   * Angular frontend webapp (pwa) + nodejs backend inside docker
   */
  ANGULAR_NODE_APP = 'angular-node-app',
  /**
   * Angular + Electron app
   */
  ELECTRON_APP = 'electron-app',
  /**
   * Angular + Capacitor
   */
  MOBILE_APP = 'mobile-app',
  /**
   * Visual Studio Code extension/plugin
   */
  VSCODE_PLUGIN = 'vscode-plugin',
  /**
   * Documentation (MkDocs + compodoc + storybook)
   * webapp (pwa) inside docker
   */
  DOCS_DOCS_WEBAPP = 'docs-webapp',
}

export const ReleaseArtifactTaonNamesArr: ReleaseArtifactTaon[] = [
  ReleaseArtifactTaon.NPM_LIB_PKG_AND_CLI_TOOL,
  ReleaseArtifactTaon.ANGULAR_NODE_APP,
  ReleaseArtifactTaon.ELECTRON_APP,
  ReleaseArtifactTaon.MOBILE_APP,
  ReleaseArtifactTaon.VSCODE_PLUGIN,
  // ReleaseArtifactTaon.DOCS_DOCS_WEBAPP,
];
//#endregion

//#region release type
export enum ReleaseType {
  /**
   * Manual release (happen physically on local machine)
   */
  MANUAL_TAON = 'manual-taon',
  /**
   * Releases artifact to local repository <project-location>/local_release/<artifact-name>/<release build files>
   */
  LOCAL = 'local',
  /**
   * Trigger cloud release (happen on cloud server)
   * Cloud release actually start "Manual" release process on cloud server
   */
  CLOUD_CI_TAON = 'cloud-ci-taon',
  /**
   * Trigger cloud release (happen on cloud server)
   * Cloud release actually start "Manual" release process on cloud server
   */
  MANUAL_STATIC_PAGES = 'manual-static-pages',
  /**
   * Trigger cloud release (happen on cloud server)
   * Cloud release actually start "Manual" release process on cloud server
   */
  CLOUD_CI_STATIC_PAGES = 'cloud-ci-static-pages',
  /**
   * Manuall release cloudflare
   */
  MANUAL_CLOUDFLARE = 'manual-cloudflare',
  /**
   * Manuall release cloudflare
   */
  CLOUD_CI_CLOUDFLARE = 'cloud-ci-cloudflare',
}

export const ReleaseTypeArr: ReleaseType[] = [
  ReleaseType.MANUAL_TAON,
  ReleaseType.CLOUD_CI_TAON,
  ReleaseType.MANUAL_CLOUDFLARE,
  ReleaseType.CLOUD_CI_CLOUDFLARE,
  ReleaseType.MANUAL_STATIC_PAGES,
  ReleaseType.CLOUD_CI_STATIC_PAGES,
  ReleaseType.LOCAL,
];

export const ReleaseTypeLabels = {
  [ReleaseType.MANUAL_TAON]: 'Manual (Taon Cloud)',
  [ReleaseType.CLOUD_CI_TAON]: 'Cloud CI (Taon Cloud)',
  [ReleaseType.MANUAL_CLOUDFLARE]: 'Manual (Cloudflare)',
  [ReleaseType.CLOUD_CI_CLOUDFLARE]: 'Cloud CI (Cloudflare)',
  [ReleaseType.MANUAL_STATIC_PAGES]: 'Manual (Static Pages)',
  [ReleaseType.CLOUD_CI_STATIC_PAGES]: 'Cloud CI (Static Pages)',
  [ReleaseType.LOCAL]: 'Local',
};

export const Development = 'development';
export const ReleaseTypeWithDevelopmentArr: (ReleaseType | 'development')[] = [
  ...ReleaseTypeArr,
  Development,
];

//#endregion

//#region env options

//#region env options / build

//#region env options / build / pwa
class EnvOptionsBuildPwa {
  declare disableServiceWorker: boolean;

  declare name?: string;

  declare short_name?: string;

  declare start_url?: string;
  // theme_color?: string;
  // background_color?: string;
  // display?: string;
  // scope?: string;
}
//#endregion

//#region env options / build / electron
class EnvOptionsBuildElectron {
  declare showDevTools: boolean;
}
//#endregion

//#region env options / build / cli
class EnvOptionsBuildCli {
  /**
   * using esbuild (default false)
   */
  declare minify: boolean;

  /**
   *  using esbuild (default false)
   */
  declare includeNodeModules: boolean;

  /**
   * using uglifyjs
   */
  declare uglify: boolean;

  /**
   * using only works with uglify = true
   */
  declare compress: boolean;

  /**
   * using  obscurejs
   */
  declare obscure: boolean;
}
//#endregion

class EnvOptionsNodeBackendApp {
  /**
   * using esbuild
   */
  declare minify: boolean;
}

//#region env options / build / cli
class EnvOptionsBuildLib {
  declare removeDts: boolean;

  declare uglifyFileByFile: boolean;

  declare obscureFileByFile: boolean;

  declare includeSourceMaps: boolean;

  declare compress: boolean;

  /**
   * skip include lib files (only cli.js + bin stays)
   * Perfect for just releasing cli tool
   */
  declare doNotIncludeLibFiles: boolean;
}
//#endregion

class EnvOptionsRun {}

class EnvOptionsBuild {
  /**
   * override output path
   * for combined/bundled build artifact
   */
  declare overrideOutputPath: string;

  /**
   * base-href -> is a part of lib code build
   *
   * overwrite base href for app deployment.
   * Must be at least equal: '/'
   *
   * default: /
   * default for github pages standalone project: '/<project-name-or-overwritten>/'
   * default for organizaion main target: '/<project-name-or-overwritten>/'
   * default for organizaion main other targets: '/<project-name-or-overwritten>/-/<other-target-name>/'
   */
  declare baseHref: string;

  declare websql: boolean;

  declare cloudflare: boolean;

  /**
   * Taon production release mode:
   * - splitting namespaces
   * - all possible optimization
   */
  declare prod?: boolean;

  /**
   * watch build
   */
  declare watch: boolean;

  /**
   * true by default
   */
  declare ssr: boolean;
  // declare angularSsr: boolean;

  /**
   * show electron dev tools
   */
  declare electron: Partial<EnvOptionsBuildElectron>;
  // declare angularSsr: boolean;

  /**
   * Do not generate backend code
   */
  declare genOnlyClientCode: boolean;

  declare pwa: Partial<EnvOptionsBuildPwa>;
}
//#endregion

//#region env options / docker

export const dockerBackendAppNode = {
  name: 'backend-app-node',
  skipStartInDevMode: true,
  pathToProjectWithDockerfile: (project: Project) => {
    //#region @backendFunc
    return project.ins
      .by(LibTypeEnum.ISOMORPHIC_LIB)
      .pathFor([DOCKER_TEMPLATES, 'backend-app-node']);
    //#endregion
  },
} as TaonDockerContainerConfig;

export const dockerFrontendNginx = {
  name: 'frontend-app-node',
  skipStartInDevMode: true,
  pathToProjectWithDockerfile: (project: Project) => {
    //#region @backendFunc
    return project.ins
      .by(LibTypeEnum.ISOMORPHIC_LIB)
      .pathFor([DOCKER_TEMPLATES, 'frontend-app-node']);
    //#endregion
  },
} as TaonDockerContainerConfig;

export const dockerDatabaseMysql = {
  name: 'database-mysql',
  pathToProjectWithDockerfile: (project: Project) => {
    //#region @backendFunc
    return project.ins
      .by(LibTypeEnum.ISOMORPHIC_LIB)
      .pathFor([DOCKER_TEMPLATES, 'database-mysql']);
    //#endregion
  },
  healthCheck: async ({ env }) => {
    //#region @backendFunc
    const res = await fetch(`http://localhost:${env.HEALTH_PORT}/health`);

    if (!res.ok) {
      return false;
    }

    return (await res.text()) === 'OK';
    //#endregion
  },
} as TaonDockerContainerConfig<{
  MYSQL_ROOT_PASSWORD: string;
  MYSQL_DATABASE: string;
  MYSQL_USER: string;
  MYSQL_PASSWORD: string;
  readonly HEALTH_PORT: number;
}>;

const taonBuiltinDockerImages = {
  'backend-app-node': dockerBackendAppNode,
  'frontend-app': dockerFrontendNginx,
  'database-mysql': dockerDatabaseMysql,
};

export const taonBuildInImages = Object.values(
  taonBuiltinDockerImages,
) as TaonDockerContainerConfig[];

export interface TaonDockerContainerConfig<ENV = {}> {
  /**
   * name for container - should be unique
   */
  name: string;
  /**
   * based on image name or function that return path to dockerfile
   */
  pathToProjectWithDockerfile?: (opt?: {
    project?: Project;
    env?: ENV;
  }) => string;
  /**
   * if true container wont start in dev mode
   * (ng serve, debug js mode on localhost etc.)
   */
  skipStartInDevMode?: boolean;
  /**
   * if wait unit healthy is true
   * then healthCheck function is required
   * and it will be called to check if container is healthy
   */
  healthCheck?: (opt?: { project?: Project; env?: ENV }) => Promise<boolean>;
  waitUnitHealthy?: boolean;
  overrideDotEnv?: { [key in keyof ENV]: string | number | boolean };
}

/**
 * Each taon context will get mysql mariadb instead
 * sqljs file database when using docker
 */
class EnvOptionsDocker {
  declare skipStartInOrder?: boolean;

  /**
   * each taon context will use sql.js file database
   */
  declare skipUsingMysqlDb?: boolean;

  declare additionalContainer: (
    | Partial<TaonDockerContainerConfig<any>>
    | keyof typeof taonBuiltinDockerImages
  )[];
}
//#endregion

//#region env options / ports
class EnvOptionsPorts {
  // TODO not needed ?
  // /**
  //  * override port for angular ng serve in normal mode
  //  */
  // declare ngNormalAppPort?: number;
  // /**
  //  * override port for angular ng serve in websql mode
  //  */
  // declare ngWebsqlAppPort?: number;
  // /**
  //  * override port for angular ng serve in normal mode
  //  */
  // declare ngNormalElectronPort?: number;
  // /**
  //  * override port for angular ng serve in websql mode
  //  */
  // declare ngWebsqlElectronPort?: number;
  // /**
  //  * override port for nodejs backend server
  //  */
  // declare nodeBeAppPort?: number;
}
//#endregion

//#region env options / loading

//#region env options / loading / pre-angular-bootstrap
class EnvOptionsLoadingPreAngularBootstrap {
  /**
   * loder path to image or
   * build in loader config
   */
  declare loader?: string | Models.TaonLoaderConfig;

  /**
   * background body
   */
  declare background?: string;
}
//#endregion

//#region env options / loading / after-angular-bootstrap
class EnvOptionsLoadingAfterAngularBootstrapConfig {
  /**
   * loder path to image or
   * build in loader config
   */
  declare loader?: string | Models.TaonLoaderConfig;

  declare background?: string;
}
//#endregion

class EnvOptionsLoading {
  /**
   * this is presented before bootstrapping of angular
   * at the beginning of first index.html fetch
   */
  declare preAngularBootstrap?: Partial<EnvOptionsLoadingPreAngularBootstrap>;

  /**
   * this loader is presented when
   * taon app data is being loader
   * (right after *preAngularBootstrap*)
   */
  // declare afterAngularBootstrap?: Partial<EnvOptionsLoadingAfterAngularBootstrapConfig>;
}
//#endregion

//#region env options / release
class EnvOptionsRelease {
  declare taonInstanceIp?: string;

  declare targetMobile?: MobileTarget;

  /**
   * new version resolve at the beginning of release process
   * and is used for all artifacts
   */
  declare readonly resolvedNewVersion: string;

  /**
   * skip npm publish
   */
  declare skipDeploy?: boolean;

  declare clearDb?: boolean;

  /**
   * skip npm publish
   */
  declare skipNpmPublish?: boolean;

  /**
   * skip git commit
   */
  declare skipTagGitPush?: boolean;

  /**
   * skip release question
   */
  declare skipReleaseQuestion?: boolean;

  /**
   * Useful if you just want to release static pages
   * without any versioning
   */
  declare skipStaticPagesVersioning?: boolean;

  /**
   * skip git commit
   */
  declare skipResolvingGitChanges?: boolean;

  /**
   * skip cuting @ n o t F o r N p m tags
   */
  declare skipCodeCutting?: boolean;

  /**
   * release artifact name
   * for example: "angular-node-app"
   */
  declare targetArtifact: ReleaseArtifactTaon;

  /**
   * true - skip all artifacts build
   * or array of artifacts to skip
   */
  declare skipBuildingArtifacts?: ReleaseArtifactTaon[] | boolean;

  /**
   * undefined  - means it is development build
   */
  declare releaseType?: ReleaseType | undefined;
  /**
   * process that is running in CI (no questions for user)
   */

  declare releaseVersionBumpType: CoreModels.ReleaseVersionType;

  /**
   * quick automatic release of lib
   */
  declare autoReleaseUsingConfig: boolean;

  /**
   * ask before deployment to taon cloud
   */
  declare askUserBeforeFinalAction: boolean;

  /**
   * ask before deployment to taon cloud
   */
  declare workerName: string;

  /**
   * Task of auto release from config
   */
  declare autoReleaseTaskName: string;

  /**
   * Tell when to override (html,js,css) static pages files
   * when releasing new version
   * Example:
   * - for docs on "static pages" you just want one docs version for major release
   * - for electron apps on "static pages" you want to have an version for each minor or patch release
   */
  declare overrideStaticPagesReleaseType: CoreModels.ReleaseVersionType;

  /**
   * Separated repository for static pages releases
   */
  declare staticPagesCustomRepoUrl?: string;

  declare envName: UtilsEnv.EnvironmentNameTaon;

  /**
   * undefined - prod
   * number   -  prod1
   */
  declare envNumber: number | undefined;

  declare skipMinifyCloudflare?: boolean;

  declare cli: Partial<EnvOptionsBuildCli>;

  declare nodeBackendApp: Partial<EnvOptionsNodeBackendApp>;

  declare lib: Partial<EnvOptionsBuildLib>;

  /**
   * after release install locally
   * - vscode plugin -> to Local VSCode
   * - npm lib -> to Local NPM
   * - angular-node-app -> to Local docker
   * - electron-app -> to current os
   * - mobile-app -> to current connected device
   * - docs-webapp -> as offline pwa app installed in current os
   */
  declare installLocally: boolean;

  /**
   * after local install remove release output
   * (for quick local test releases)
   */
  declare removeReleaseOutputAfterLocalInstall?: boolean;

  /**
   * Local release to special branch
   */
  declare pushToAllOriginsWhenLocalReleaseBranch?: boolean;

  /**
   * Local release to special branch
   */
  declare useLocalReleaseBranch?: boolean;

  fixStaticPagesCustomRepoUrl(project?: Project): void {
    if (this?.staticPagesCustomRepoUrl?.startsWith('-')) {
      this.staticPagesCustomRepoUrl = `${project.git.originURL.replace(
        '.git',
        '',
      )}${this.staticPagesCustomRepoUrl.replace('.git', '')}.git`;
    }
  }
}
//#endregion

//#region env options / init
class EnvOptionsInit {
  /**
   * init only structure without external deps
   */
  declare struct: boolean;

  declare branding: boolean;
}
//#endregion

//#region env options / copy to manager
class EnvOptionsCopyToManager {
  declare skip: boolean;

  declare beforeCopyHook: () => void | Promise<void>;

  declare copyToLocations: string[];

  declare copyToProjects: string[];
}
//#endregion

//#region env options / website
class EnvOptionsWebsite {
  declare title: string;

  declare domain: string;
  /**
   * Where taon should allow doamin use in this project.
   *
   * Not using domain ( useDomain = false ) means:
   * -> github pages generated domain
   * -> ip address as domain
   */

  declare useDomain: boolean;
}
//#endregion

//#region env options / container
class EnvOptionsContainer {
  /**
   * start release on project
   */
  declare start?: string;

  /**
   * release only specified projects
   */
  declare only?: string | string[];

  /**
   * skip specified projects
   */
  declare skip?: string | string[];

  /**
   * end release on project
   */
  declare end?: string;

  /**
   * skip just released projects (last commit starts with 'release: ')
   * and only release projects with new changes
   */
  declare skipReleased?: boolean;
}
//#endregion

export class EnvOptions<
  ENV_CONFIG extends EnvOptionsRequiredKeys = EnvOptionsRequiredKeys,
> {
  //#region static / from

  static async releaseSkipMenu(
    options: EnvOptions,
    opt?: {
      selectDefaultValues?: boolean;
      args?: string[];
    },
  ): Promise<EnvOptions> {
    const args = opt?.args || [];
    opt = opt || {};
    const defaultSelected = [
      'skipBuildingArtifactsNpmLibAndCliTool',
      'skipReleaseQuestion',
    ] as (keyof typeof choices)[];

    const choices = {
      skipDeploy: {
        name: 'Skip deploy',
      },
      skipNpmPublish: {
        name: 'Skip npm publish',
      },
      skipTagGitPush: {
        name: 'Skip git tag & push',
      },
      skipReleaseQuestion: {
        name: 'Skip release questions',
      },
      skipResolvingGitChanges: {
        name: 'Skip resolving git changes',
      },
      askUserBeforeFinalAction: {
        name: 'Ask before deployment',
      },
      skipBuildingArtifactsNpmLibAndCliTool: {
        name: 'Skip building artifact: npm-lib-and-cli-tool',
      },
      skipBuildingArtifactsAngularNodeApp: {
        name: 'Skip building artifact: angular-node-app',
      },
    };

    const optionsToSet = opt.selectDefaultValues
      ? defaultSelected
      : await UtilsTerminal.multiselect({
          question: 'Select options to skip during release:',
          choices,
          defaultSelected,
          autocomplete: true,
        });

    if (optionsToSet.includes('skipDeploy')) {
      options.release.skipDeploy = true;
    }
    if (optionsToSet.includes('skipNpmPublish')) {
      options.release.skipNpmPublish = true;
    }
    if (optionsToSet.includes('skipTagGitPush')) {
      options.release.skipTagGitPush = true;
    }
    if (optionsToSet.includes('skipReleaseQuestion')) {
      options.release.skipReleaseQuestion = true;
    }
    if (optionsToSet.includes('skipResolvingGitChanges')) {
      options.release.skipResolvingGitChanges = true;
    }

    options.release.skipBuildingArtifacts =
      options.release.skipBuildingArtifacts || [];

    if (optionsToSet.includes('skipBuildingArtifactsNpmLibAndCliTool')) {
      (options.release.skipBuildingArtifacts as string[]).push(
        ReleaseArtifactTaon.NPM_LIB_PKG_AND_CLI_TOOL,
      );
    }
    if (optionsToSet.includes('skipBuildingArtifactsAngularNodeApp')) {
      (options.release.skipBuildingArtifacts as string[]).push(
        ReleaseArtifactTaon.ANGULAR_NODE_APP,
      );
    }

    Helpers.info(`

      Your command:

${chalk.bold(options.toStringCommand(args.join(' ')))}

      `);
    await UtilsTerminal.pressAnyKeyToContinueAsync();

    return options;
  }

  public static from(options: Partial<EnvOptions>): EnvOptions {
    return new EnvOptions().clone(options);
  }

  toStringCommand(taonCommand?: string): string {
    let paramsCommand = '';
    const alreadySetParams: string[] = [`--skipMenu true`, '--skipMenu'];
    for (const element of alreadySetParams) {
      taonCommand = taonCommand?.replace(element, '');
    }

    walk.Object(
      this,
      (value, lodashPath) => {
        if (_.isNil(value) || _.isFunction(value)) {
          // skipping
        } else {
          // _.set(destination, lodashPath, value);
          if (_.isBoolean(value)) {
            value = value ? 'true' : 'false';
          }
          if (_.isArray(value) || lodashPath.includes('[')) {
            if (_.isArray(value)) {
              for (const val of value) {
                const newParam = `--${lodashPath.split('[')[0]} ${val}`;
                if (!alreadySetParams.includes(newParam)) {
                  paramsCommand = `${paramsCommand} ${newParam} `;
                  alreadySetParams.push(newParam);
                }
              }
            } else {
              const newParam = `--${lodashPath.split('[')[0]} ${value}`;
              if (!alreadySetParams.includes(newParam)) {
                paramsCommand = `${paramsCommand} ${newParam} `;
                alreadySetParams.push(newParam);
              }
            }
          } else {
            if (_.isObject(value)) {
              // skip object
            } else {
              const newParam = `--${lodashPath} ${value}`;
              if (!alreadySetParams.includes(newParam)) {
                paramsCommand = `${paramsCommand} ${newParam} `;
                alreadySetParams.push(newParam);
              }
            }
          }
        }
      },
      {
        walkGetters: false,
      },
    );

    return `${config.frameworkName} ${taonCommand || ''} ${paramsCommand}`.trim();
  }

  /**
   * override existed/proper fields from "override" object
   * inside "destination" object
   */
  static merge(destination, override): EnvOptions {
    walk.Object(
      override || {},
      (value, lodashPath) => {
        if (_.isNil(value) || (_.isObject(value) && !_.isFunction(value))) {
          // skipping
        } else {
          _.set(destination, lodashPath, value);
        }
      },
      {
        walkGetters: false,
        walkPropsWithFunction: true,
      },
    );
    return destination;
  }

  public static saveToFile(
    options: Partial<EnvOptions>,
    absFilePath: string,
  ): void {
    //#region @backendFunc
    Helpers.writeJson(absFilePath, options);
    //#endregion
  }

  public static loadFromFile(absFilePath: string): EnvOptions {
    //#region @backendFunc
    const options = Helpers.readJson(absFilePath);
    return EnvOptions.from(options);
    //#endregion
  }

  public static getParamsString(options: Partial<EnvOptions>): string {
    //#region @backendFunc
    const env = EnvOptions.from(options);
    let pathWithParams = '';
    walk.Object(
      env,
      (value, lodashPath) => {
        if (_.isNil(value) || _.isFunction(value) || _.isObject(value)) {
          // skipping
        } else {
          if (Array.isArray(value)) {
            for (const val of value) {
              if (_.isBoolean(value)) {
                pathWithParams += ` --${lodashPath}=${val ? 'true' : 'false'} `;
              } else {
                pathWithParams += ` --${lodashPath}=${val} `;
              }
            }
          } else {
            const val = value;
            if (_.isBoolean(value)) {
              pathWithParams += ` --${lodashPath}=${val ? 'true' : 'false'} `;
            } else {
              pathWithParams += ` --${lodashPath}=${val} `;
            }
          }
        }
      },
      { walkGetters: false },
    );
    return pathWithParams ? ` ${pathWithParams.trim()} ` : ' ';
    //#endregion
  }

  //#endregion

  //#region fields
  declare finishCallback: () => any;

  declare config?: ENV_CONFIG;

  declare purpose?: string;

  /**
   * action is recursive
   */
  declare recursiveAction?: boolean;

  declare isCiProcess?: boolean;

  declare container: Partial<EnvOptionsContainer>;

  /**
   * @deprecated everything automatically handled by taon
   */
  declare ports: Partial<EnvOptionsPorts>;

  declare docker: Partial<EnvOptionsDocker>;

  declare release: Partial<EnvOptionsRelease>;

  declare init: Partial<EnvOptionsInit>;

  declare build: Partial<EnvOptionsBuild>;

  declare run: Partial<EnvOptionsRun>;

  /**
   * Use this only when you are not using SSR
   */
  declare loading: Partial<EnvOptionsLoading>;

  declare copyToManager: Partial<EnvOptionsCopyToManager>;

  declare website: Partial<EnvOptionsWebsite>;

  //#region generated fields
  declare readonly name?: UtilsEnv.EnvironmentNameTaon; // generated

  declare readonly currentProjectName?: string;

  declare readonly currentProjectType?: CoreModels.LibType;

  declare readonly appId?: string;

  declare readonly buildInfo?: {
    // number?: number; // count commits takes time
    hash?: string;
    date?: Date;
  };
  //#endregion

  //#endregion

  //#region constructor
  protected constructor(options: Partial<EnvOptions> = {}) {
    this.applyFieldsFrom(options);
  }
  //#endregion

  //#region apply fields
  public applyFieldsFrom(override?: Partial<EnvOptions>): void {
    override = override || {};
    EnvOptions.merge(this, override);

    this.config = this.config || ({} as any);

    this.config = _.merge(this.config, _.cloneDeep(override.config));

    this.container = _.merge(new EnvOptionsContainer(), this.container);
    if (_.isString(this.container.only) && this.container.only.includes(',')) {
      this.container.only = this.container.only.split(',');
    }
    this.container.only =
      (_.isString(this.container.only)
        ? [this.container.only]
        : this.container.only) || [];

    if (!_.isArray(this.container.only)) {
      this.container.only = [];
    }

    if (_.isString(this.container.skip) && this.container.skip.includes(',')) {
      this.container.skip = this.container.skip.split(',');
    }
    this.container.skip =
      (_.isString(this.container.skip)
        ? [this.container.skip]
        : this.container.skip) || [];

    if (!_.isArray(this.container.skip)) {
      this.container.skip = [];
    }

    this.ports = _.merge(new EnvOptionsPorts(), this.ports);
    this.init = _.merge(new EnvOptionsInit(), this.init);

    this.run = _.merge(new EnvOptionsRun(), this.run);

    this.build = this.build || ({} as any);
    this.build.pwa = _.merge(new EnvOptionsBuildPwa(), this.build?.pwa);
    this.build.electron = _.merge(
      new EnvOptionsBuildElectron(),
      this.build?.electron,
    );
    this.build = _.merge(new EnvOptionsBuild(), this.build);

    if (
      _.isString(this['base-href']) &&
      this['base-href'] &&
      this['base-href'] !== '/'
    ) {
      // QUICK FIX
      this.build.baseHref = this['base-href'];
      delete this['base-href'];
      delete override['base-href'];
    }

    if (_.isString(this.build.baseHref)) {
      this.build.baseHref = crossPlatformPath(this.build.baseHref);
      if (!this.build.baseHref.startsWith('/')) {
        this.build.baseHref = `/${this.build.baseHref}`;
      }
      if (!this.build.baseHref.endsWith('/')) {
        this.build.baseHref = `${this.build.baseHref}/`;
      }
    }

    if (_.isBoolean(this['websql'])) {
      // QUICK FIX
      this.build.websql = this['websql'];
      delete this['websql'];
      delete override['websql'];
    }

    if (_.isBoolean(this['ssr'])) {
      // QUICK FIX
      this.build.ssr = this['ssr'];
      delete this['ssr'];
      delete override['ssr'];
    }

    this.loading = this.loading || ({} as any);

    this.loading.preAngularBootstrap = _.merge(
      new EnvOptionsLoadingPreAngularBootstrap(),
      this.loading?.preAngularBootstrap,
    );
    // this.loading.afterAngularBootstrap = _.merge(
    //   new EnvOptionsLoadingAfterAngularBootstrapConfig(),
    //   this.loading?.afterAngularBootstrap,
    // );
    this.loading = _.merge(new EnvOptionsLoading(), this.loading);

    this.release = this.release || ({} as any);

    this.release.cli = _.merge(new EnvOptionsBuildCli(), this.release?.cli);
    this.release.nodeBackendApp = _.merge(
      new EnvOptionsNodeBackendApp(),
      this.release?.nodeBackendApp,
    );
    this.release.lib = _.merge(new EnvOptionsBuildLib(), this.release?.lib);
    this.release = _.merge(new EnvOptionsRelease(), this.release);

    this.copyToManager = _.merge(
      new EnvOptionsCopyToManager(),
      this.copyToManager,
    );

    this.website = _.merge(new EnvOptionsWebsite(), this.website);

    // fields fixes, prevent incorrect values
    if (_.isString(this.website.domain)) {
      this.website.domain = this.website.domain.replace(/\/$/, '');
      this.website.domain = this.website.domain.replace(/^https?:\/\//, '');
    }

    if (_.isString(this.release.skipBuildingArtifacts)) {
      if (this.release.skipBuildingArtifacts.includes(',')) {
        this.release.skipBuildingArtifacts = this.release.skipBuildingArtifacts
          .split(',')
          .map(v => v.trim()) as ReleaseArtifactTaon[];
      } else {
        this.release.skipBuildingArtifacts = [
          this.release.skipBuildingArtifacts as ReleaseArtifactTaon,
        ];
      }
    }
    if (this.build.watch && this.build.prod) {
      this.build.prod = false; // QUICK_FIX no prod for development
    }
    if (this.build.prod && this.release.lib.doNotIncludeLibFiles) {
      this.build.prod = false; // QUICK_FIX no prod for development
    }
  }
  //#endregion

  //#region save to file
  public saveToFile(absFilePath: string): void {
    //#region @backendFunc
    EnvOptions.saveToFile(this as any, absFilePath);
    //#endregion
  }
  //#endregion

  //#region load from file
  public loadFromFile(absFilePath: string): void {
    //#region @backendFunc
    const data = EnvOptions.loadFromFile(absFilePath);
    this.applyFieldsFrom(data);
    //#endregion
  }
  //#endregion

  //#region clone
  public clone(
    override?: Partial<EnvOptions>,
    options?: {
      skipPreservingFinishCallback?: boolean;
    },
  ): EnvOptions<ENV_CONFIG> {
    //#region @backendFunc
    options = options || {};
    override = override || {};
    const orgFinishCallback = override?.finishCallback;
    const beforeCopyHookOverride = override?.copyToManager?.beforeCopyHook;
    const beforeCopyHookThis = this?.copyToManager?.beforeCopyHook;
    const toClone = _.cloneDeep(this);
    EnvOptions.merge(toClone, override);
    const result = new EnvOptions(toClone as any);
    if (!options.skipPreservingFinishCallback) {
      if (orgFinishCallback) {
        result.finishCallback = orgFinishCallback;
      } else {
        result.finishCallback = () => {};
      }
    }
    if (beforeCopyHookOverride || beforeCopyHookThis) {
      if (beforeCopyHookOverride) {
        result.copyToManager.beforeCopyHook = beforeCopyHookOverride;
      } else if (beforeCopyHookThis) {
        result.copyToManager.beforeCopyHook = beforeCopyHookThis;
      }
    }
    return result as any;
    //#endregion
  }
  //#endregion
}
//#endregion

//#region dummy for generating environments
/**
 * Purpose of this dummy is to have all properties
 * when generating environments
 */
export const EnvOptionsDummyWithAllProps = EnvOptions.from({
  config: {},
  purpose: '-' as any,
  recursiveAction: '-' as any,
  isCiProcess: '-' as any,
  container: {
    end: '-' as any,
    only: '-' as any,
    start: '-' as any,
    skipReleased: '-' as any,
  },
  ports: {},
  release: {
    resolvedNewVersion: '-' as any,
    targetArtifact: '-' as any,
    releaseVersionBumpType: '-' as any,
    envName: '-' as any,
    envNumber: '-' as any,
    clearDb: '-' as any,
    installLocally: '-' as any,
    removeReleaseOutputAfterLocalInstall: '-' as any,
    cli: {
      minify: '-' as any,
      includeNodeModules: '-' as any,
      uglify: '-' as any,
      obscure: '-' as any,
      compress: '-' as any,
    },
    skipMinifyCloudflare: '-' as any,
    nodeBackendApp: {
      minify: '-' as any,
    },
    releaseType: '-' as any,
    lib: {
      removeDts: '-' as any,
      obscureFileByFile: '-' as any,
      uglifyFileByFile: '-' as any,
      includeSourceMaps: '-' as any,
      compress: '-' as any,
      doNotIncludeLibFiles: '-' as any,
    },
    autoReleaseUsingConfig: '-' as any,
    autoReleaseTaskName: '-' as any,
    taonInstanceIp: '-' as any,
    skipNpmPublish: '-' as any,
    skipDeploy: '-' as any,
    skipTagGitPush: '-' as any,
    skipReleaseQuestion: '-' as any,
    skipResolvingGitChanges: '-' as any,
    skipCodeCutting: '-' as any,
    skipBuildingArtifacts: '-' as any,
    pushToAllOriginsWhenLocalReleaseBranch: '-' as any,
    useLocalReleaseBranch: '-' as any,
  },
  init: {
    branding: '-' as any,
    struct: '-' as any,
  },
  docker: {
    additionalContainer: '-' as any,
    skipStartInOrder: '-' as any,
    skipUsingMysqlDb: '-' as any,
  },
  run: {
    target: '_' as any,
  },
  build: {
    ssr: '-' as any,
    // angularSsr: '-' as any,
    websql: '-' as any,
    prod: '-' as any,
    electron: {
      showDevTools: '-' as any,
    },
    pwa: {
      disableServiceWorker: '-' as any,
      name: '-' as any,
      short_name: '-' as any,
      start_url: '-' as any,
    },
    overrideOutputPath: '-' as any,
    baseHref: '-' as any,
    watch: '-' as any,
    genOnlyClientCode: '-' as any,
  },
  loading: {
    // afterAngularBootstrap: {
    //   loader: '-' as any,
    //   background: '-' as any,
    // },
    preAngularBootstrap: {
      loader: '-' as any,
      background: '-' as any,
    },
  },
  copyToManager: {
    beforeCopyHook: '-' as any,
    copyToLocations: '-' as any,
    copyToProjects: '-' as any,
    skip: '-' as any,
  },
  website: {
    domain: '-' as any,
    title: '-' as any,
    useDomain: '-' as any,
  },
});

const allPathsEnvConfig: string[] = [];

walk.Object(
  EnvOptionsDummyWithAllProps,
  (value, lodashPath) => {
    if (Array.isArray(value)) {
      allPathsEnvConfig.push(lodashPath);
    } else {
      if (
        !_.isObject(value) &&
        !_.isFunction(value) &&
        !lodashPath.includes('[') // it is array
      ) {
        allPathsEnvConfig.push(lodashPath);
      }
    }
  },
  { walkGetters: false },
);

export { allPathsEnvConfig };

//#endregion
