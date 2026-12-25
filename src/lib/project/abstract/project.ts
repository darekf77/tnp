//#region imports
import { Observable, Subject } from 'rxjs';
import {
  config,
  dotTaonFolder,
  LibTypeEnum,
  tnpPackageName,
  Utils,
  UtilsFilesFoldersSync,
  UtilsProjects,
} from 'tnp-core/src';
import { chalk, fse, os, requiredForDev } from 'tnp-core/src';
import { child_process } from 'tnp-core/src';
import { _, crossPlatformPath, path, CoreModels } from 'tnp-core/src';
import { UtilsTerminal } from 'tnp-core/src';
import {
  Helpers,
  BaseProject,
  PushProcessOptions,
  HelpersTaon,
  UtilsGit,
} from 'tnp-helpers/src';

import {
  createShortName,
  filterChildren,
  lastTagToCheckoutForCurrentTaonCliVersion,
} from '../../app-utils';
import {
  assetsFromTempSrc,
  binMainProject,
  containerPrefix,
  distMainProject,
  docsMainProject,
  nodeModulesMainProject,
  packageJsonMainProject,
  packageJsonNpmLib,
  sourceLinkInNodeModules,
  srcMainProject,
  taonJsonMainProject,
  tmpAllAssetsLinked,
  tmpAlreadyStartedCopyManager,
  tmpSourceDist,
  tmpSrcAppDist,
  tmpSrcAppDistWebsql,
  tmpSrcDist,
  tmpSrcDistWebsql,
} from '../../constants';
import { EnvOptions, ReleaseType } from '../../options';

import type { EnvironmentConfig } from './artifacts/__helpers__/environment-config/environment-config';
import { ArtifactManager } from './artifacts/artifacts-manager';
import { DocsLibraryGenrator } from './artifacts/docs-webapp/docs-library-generator';
import { Capacitor } from './capacitor';
import { CheckEnv } from './check-env';
import { CliMigrations } from './cli-migrations';
import { CloudFlarePorjectsUtils } from './cloud-flare-projects/cloud-flare-projects.utils';
import { FileFoldersOperations } from './file-folders-operations';
import type { Framework } from './framework';
import { Git } from './git';
import { IgnoreHide } from './ignore-hide';
import { LibraryBuild } from './library-build';
import { LightWeightWatcher } from './lightweight-watcher';
import { LinkedProjects } from './linked-projects';
import { Linter } from './linter';
import { NativeAndroid } from './native-android';
import { NativeIOS } from './native-ios';
import { NodeModules } from './node-modules';
import { NpmHelpers } from './npm-helpers';
import { PackageJSON } from './package-json';
import { PackagesRecognition } from './packages-recognition';
import { TaonProjectResolve } from './project-resolve';
import type { ProxyClonedProject } from './proxy-cloned-project';
import { QuickFixes } from './quick-fixes';
import { Refactor } from './refactor';
import type { ReleaseProcess } from './release-process';
import type { SecretEnv } from './secret-env';
import { SubProject } from './sub-project';
import { DevBuildModels } from './taon-worker/dev-build/dev-build.models';
import { DevMode } from './taon-worker/dev-mode/dev-mode.models';
import { DevModeUtils } from './taon-worker/dev-mode/dev-mode.utils';
import { TaonJson } from './taonJson';
import { Vscode } from './vscode-helper';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class Project extends BaseProject<Project, CoreModels.LibType> {
  //#region static

  //#region static / instance of resolve
  static ins: TaonProjectResolve = new TaonProjectResolve(Project, () => {
    //#region @backendFunc
    return global.frameworkName;
    //#endregion
  });
  //#endregion

  //#endregion

  //#region fields
  // @ts-ignore TODO weird inheritance problem
  public readonly type: CoreModels.LibType;

  // @ts-ignore TODO weird inheritance problem
  public readonly vsCodeHelpers: Vscode;

  // @ts-ignore TODO weird inheritance problem
  public readonly releaseProcess: ReleaseProcess;

  // @ts-ignore TODO weird inheritance problem
  public readonly npmHelpers: NpmHelpers;

  public readonly subProject: SubProject;

  public readonly watcher: LightWeightWatcher;

  public readonly secretEnv: SecretEnv;

  public readonly checkEnv: CheckEnv;

  public readonly proxyCloned: ProxyClonedProject;

  get taonBuildObserver() {
    return this.artifactsManager.artifact.npmLibAndCliTool.taonBuildObserver;
  }

  get packageJson(): PackageJSON {
    return this.npmHelpers.packageJson as any;
  }

  // @ts-ignore TODO weird inheritance problem
  get nodeModules(): NodeModules {
    return this.npmHelpers.nodeModules as any;
  }

  // @ts-ignore TODO weird inheritance problem
  public readonly linter: Linter;

  public readonly framework: Framework;

  // @ts-ignore TODO weird inheritance problem
  public readonly quickFixes: QuickFixes;

  public readonly artifactsManager: ArtifactManager;

  // @ts-ignore TODO weird inheritance problem
  public readonly git: Git;

  // @ts-ignore TODO weird inheritance problem
  public readonly ignoreHide: IgnoreHide;

  public readonly taonJson: TaonJson;

  public readonly capacitor: Capacitor;

  public readonly nativeIos: NativeIOS;

  public readonly nativeAndroid: NativeAndroid;

  public readonly packagesRecognition: PackagesRecognition;

  public readonly environmentConfig: EnvironmentConfig;

  public readonly refactor: Refactor;

  public readonly docsGen: DocsLibraryGenrator;

  public readonly cliMigrations: CliMigrations;

  //#endregion

  //#region constructor

  //#region @backend
  constructor(location?: string) {
    super(crossPlatformPath(_.isString(location) ? location : ''));
    this.taonJson = new TaonJson(this);

    this.setType(this.taonJson.type || LibTypeEnum.UNKNOWN);

    this.framework = new (require('./framework').Framework as typeof Framework)(
      this as any,
    );

    this.git = new (require('./git').Git as typeof Git)(this as any);

    this.ignoreHide = new (require('./ignore-hide')
      .IgnoreHide as typeof IgnoreHide)(this as any);

    this.fileFoldersOperations = new (require('./file-folders-operations')
      .FileFoldersOperations as typeof FileFoldersOperations)(this as any);

    this.libraryBuild = new (require('./library-build')
      .LibraryBuild as typeof LibraryBuild)(this as any) as any;

    this.npmHelpers = new (require('./npm-helpers')
      .NpmHelpers as typeof NpmHelpers)(this);

    this.linkedProjects = new (require('./linked-projects')
      .LinkedProjects as typeof LinkedProjects)(this as any);

    this.vsCodeHelpers = new (require('./vscode-helper')
      .Vscode as typeof Vscode)(this);

    this.releaseProcess = new (require('./release-process')
      .ReleaseProcess as typeof ReleaseProcess)(this);

    this.quickFixes = new (require('./quick-fixes')
      .QuickFixes as typeof QuickFixes)(this);

    this.subProject = new (require('./sub-project')
      .SubProject as typeof SubProject)(this);

    this.secretEnv = new (require('./secret-env')
      .SecretEnv as typeof SecretEnv)(this);

    this.proxyCloned = new (require('./proxy-cloned-project')
      .ProxyClonedProject as typeof ProxyClonedProject)(this);

    this.watcher = new (require('./lightweight-watcher')
      .LightWeightWatcher as typeof LightWeightWatcher)(this);

    this.linter = new (require('./linter').Linter as typeof Linter)(this);

    this.packagesRecognition = new (require('./packages-recognition')
      .PackagesRecognition as typeof PackagesRecognition)(this);

    this.artifactsManager = ArtifactManager.for(this);

    this.environmentConfig =
      new (require('./artifacts/__helpers__/environment-config/environment-config')
        .EnvironmentConfig as typeof EnvironmentConfig)(this);

    this.checkEnv = new CheckEnv(this);

    this.refactor = new Refactor(this);

    this.capacitor = new Capacitor(this);

    this.nativeAndroid = new NativeAndroid(this);

    this.nativeIos = new NativeIOS(this);

    this.docsGen = new DocsLibraryGenrator(this);

    this.cliMigrations = new CliMigrations(this);

    Project.ins.add(this);
  }
  //#endregion

  //#endregion

  lastTagToCheckoutForCurrentTaonCliVersion(): string {
    return lastTagToCheckoutForCurrentTaonCliVersion(this.location, this.ins);
  }

  //#region api / struct
  async struct(initOptions?: EnvOptions): Promise<void> {
    initOptions = EnvOptions.from(initOptions);

    if (this.framework.isStandaloneProject) {
      await this.artifactsManager.struct(initOptions);
    }
    if (this.framework.isContainer) {
      await this.artifactsManager.struct(initOptions);
      await this.artifactsManager.structAllChildren(initOptions);
    }

    initOptions.finishCallback();
  }
  //#endregion

  //#region api / init
  async init(initOptions?: EnvOptions): Promise<void> {
    initOptions = EnvOptions.from(initOptions);

    if (this.framework.isStandaloneProject) {
      await this.artifactsManager.init(initOptions);
    }
    if (this.framework.isContainer) {
      await this.artifactsManager.init(initOptions);
      if (initOptions.recursiveAction) {
        await this.artifactsManager.initAllChildren(initOptions);
      }
    }

    if (!initOptions.build.watch) {
      initOptions.finishCallback();
    }
  }
  //#endregion

  //#region warn about not verified
  warnAboutNotVerifiedWhenProdBuild(buildOptions?: EnvOptions): void {
    //#region @backendFunc

    return; // TODO @UNCOMMENT make this relliable
    if (!buildOptions.build.prod) {
      return;
    }
    const allNotVerified =
      this.framework.notVerifiedIsomorphicPackagesBuildsInNodeModules;

    const deps = UtilsProjects.sortGroupOfProject<Project>({
      projects: this.nodeModules.getIsomorphicProjectsInDevMode(),
      resoveDepsArray: proj => proj.taonJson.watchBuildDependencies,
      projNameToCompare: proj => proj.nameForNpmPackage,
      projUniqueKeyToCompare: proj => proj.location,
    });
    const notVerfiedDeps = deps.filter(f =>
      allNotVerified.includes(f.nameForNpmPackage),
    );

    if (notVerfiedDeps.length > 0) {
      Helpers.error(
        `Please release/prod-build this dependency projects before
       building this project in production mode:

${notVerfiedDeps.map(c => `- ${c}`).join('\n')}


      `,
        false,
        true,
      );
    } else {
      Helpers.info(`

        ALL DEPENDENCY PROJECT VERIFIED/READY FOR PROD BUILD

        `);
    }

    //#endregion
  }
  //#endregion

  //#region api / build
  async build(buildOptions?: EnvOptions): Promise<void> {
    this.warnAboutNotVerifiedWhenProdBuild(buildOptions);
    buildOptions = EnvOptions.from(buildOptions);

    let skipProjectsNames = [] as string[];
    if (this.framework.isStandaloneProject) {
      await this.artifactsManager.build(buildOptions);
      skipProjectsNames = [this.nameForNpmPackage];
    }
    if (this.framework.isContainer && buildOptions.build.watch) {
      Helpers.error(`You can't run container in watch build mode`, false, true);
    }
    if (this.framework.isContainer) {
      buildOptions.build.watch = false; // there is no need to watch for container ever
      await this.artifactsManager.build(buildOptions);
      if (buildOptions.recursiveAction) {
        await this.artifactsManager.buildAllChildren(buildOptions);
      }
      skipProjectsNames = this.children.map(c => c.nameForNpmPackage);
    }
    if (this.watcher.isTaonLightWatcherMode) {
      if (this.framework.isStandaloneProject) {
        await this.taonBuildObserver.leader.takeLeadOfBuilding({
          skipProjectsNames,
        });
      }
      if (this.framework.isContainer) {
        // TODO @LAST trigger lead build of current lead project
      }
    }

    if (!buildOptions.build.watch && !!buildOptions.release.targetArtifact) {
      buildOptions.finishCallback();
    }
  }
  //#endregion

  //#region api / release
  public async release(releaseOptions: EnvOptions): Promise<void> {
    //#region @backendFunc
    releaseOptions = EnvOptions.from(releaseOptions);

    const endCallback = (): void => {
      releaseOptions.finishCallback && releaseOptions.finishCallback();
    };

    if (
      this.framework.isStandaloneProject &&
      !this.hasValidAutoReleaseConfig(releaseOptions)
    ) {
      endCallback();
      return;
    }

    await this.npmHelpers.checkProjectReadyForNpmRelease();
    if (
      releaseOptions.release.targetArtifact === 'npm-lib-and-cli-tool' &&
      releaseOptions.release.releaseType !== ReleaseType.LOCAL &&
      releaseOptions.release.releaseType !== ReleaseType.MANUAL_STATIC_PAGES
    ) {
      await this.npmHelpers.makeSureLoggedInToNpmRegistry();
    }

    if (!this.packageJson.exists) {
      await this.init();
    }

    const newVersion = this.packageJson.resolvePossibleNewVersion(
      releaseOptions.release.releaseVersionBumpType,
    );

    //#region prepare release children
    let children = releaseOptions.release.autoReleaseUsingConfig
      ? this.children.filter(
          f =>
            f.taonJson.autoReleaseConfigAllowedItems.length > 0 ||
            (f.framework.isContainer && f.taonJson.createOnlyTagWhenRelease),
        )
      : this.children;

    // console.log('before sorting ',children.map(c => c.name));

    if (this.framework.isContainer) {
      if (this.taonJson.createOnlyTagWhenRelease) {
        Helpers.warn(
          `Container project is set to only create git tag during release process.` +
            `No releases will be done inside children projects.`,
        );
        this.packageJson.setVersion(newVersion);

        // not need to encode env
        await UtilsGit.tagAndPushToGitRepo(this.location, {
          newVersion,
          skipAskingQuestionBeforePush:
            releaseOptions.release.autoReleaseUsingConfig,
          isCiProcess: releaseOptions.isCiProcess,
          skipTag: false,
          commitWhenEmpty: true,
        });
        endCallback();
        return;
      }

      children = filterChildren(this, children, releaseOptions, {
        isForRelease: true,
      });
    }

    // console.log('after sorting ',children.map(c => c.name));
    //#endregion

    //#region question about release
    if (!releaseOptions.isCiProcess) {
      Helpers.clearConsole();
    }

    //#region save package json before release check
    this.packageJson.saveToDisk('saving before release');
    for (const child of children) {
      child.packageJson.saveToDisk('saving before container release');
    }
    //#endregion

    if (
      !(await this.npmHelpers.shouldReleaseMessage({
        releaseVersionBumpType: releaseOptions.release.releaseVersionBumpType,
        versionToUse: newVersion,
        children: children as any,
        whatToRelease: {
          itself: this.framework.isStandaloneProject,
          children: this.framework.isContainer,
        },
        skipQuestionToUser:
          (this.framework.isStandaloneProject &&
            releaseOptions.release.autoReleaseUsingConfig) ||
          releaseOptions.release.skipReleaseQuestion,
        messagePrefix: `${releaseOptions.release.releaseType}-release`,
      }))
    ) {
      return;
    }
    //#endregion

    //#region resolve taon instances
    if (
      (
        [ReleaseType.MANUAL_TAON, ReleaseType.CLOUD_CI_TAON] as ReleaseType[]
      ).includes(releaseOptions.release.releaseType) &&
      releaseOptions.release.targetArtifact === 'angular-node-app'
    ) {
      if (releaseOptions.release.autoReleaseUsingConfig) {
        // use from config
      } else {
        const ctrl =
          await this.ins.taonProjectsWorker.instancesWorker.getRemoteControllerFor(
            {
              methodOptions: {
                calledFrom: 'Project.release',
              },
            },
          );

        const instances = (await ctrl.getEntities().request())?.body.json || [];
        const options = instances.map(i => ({
          name: `${i.name} (${i.ipAddress})`,
          value: i.ipAddress,
        }));
        releaseOptions.release.taonInstanceIp = await UtilsTerminal.select({
          choices: options,
          autocomplete: true,
          question: `[${releaseOptions.release.releaseType}-release] Select to what instance you want to release`,
        });
      }

      console.log(
        chalk.gray(
          `You selected to release to instance: ${releaseOptions.release.taonInstanceIp}`,
        ),
      );
    }
    //#endregion

    //#region resolve git changes

    if (!releaseOptions.release.skipTagGitPush) {
      if (!releaseOptions.isCiProcess) {
        Helpers.clearConsole();
      }
      if (this.framework.isStandaloneProject) {
        if (!releaseOptions.release.skipResolvingGitChanges) {
          await this.git.resolveLastChanges({
            tryAutomaticActionFirst:
              releaseOptions.release.autoReleaseUsingConfig,
          });
        }
      }
      if (this.framework.isContainer) {
        //#region resolve env keys
        // for (const child of children) {
        //   if (!releaseOptions.isCiProcess) {
        //     Helpers.clearConsole();
        //   }
        //   Helpers.info(
        //     `Checking if project has secrets to decode: ${child.name}`,
        //   );

        //   while (true) {
        //     const anyOrgFileWithSecretFn =
        //       await child.secretEnv.anyOrgFileWithSecretFn();

        //     if (!anyOrgFileWithSecretFn) {
        //       break;
        //     }

        //     try {
        //       await child.environmentConfig.recreateTmpEnv(releaseOptions);
        //     } catch (error) {
        //       config.frameworkName === tnpPackageName && console.log(error);
        //       await UtilsTerminal.pressAnyKeyToContinueAsync({
        //         message: `Try again decode secret vars in ${child.name}`,
        //       });
        //       continue;
        //     }

        // if (!(await child.secretEnv.everyTempVariableDecoded())) {
        //   continue;
        // }
        //     break;
        //   }
        // }
        //#endregion

        //#region resolve git changes
        if (!releaseOptions.release.skipResolvingGitChanges) {
          for (const child of children) {
            if (!releaseOptions.isCiProcess) {
              Helpers.clearConsole();
            }
            Helpers.info(
              `Checking if project has any unfinished/uncommitted git changes: ${child.name}`,
            );
            await child.git.resolveLastChanges({
              tryAutomaticActionFirst:
                releaseOptions.release.autoReleaseUsingConfig,
              projectNameAsOutputPrefix: child.name,
            });
          }
        }
        //#endregion
      }
    }
    if (!releaseOptions.isCiProcess) {
      Helpers.clearConsole();
    }
    //#endregion

    //#region actual release process

    if (this.framework.isStandaloneProject) {
      await this.artifactsManager.tryCatchWrapper(async () => {
        await this.artifactsManager.release(releaseOptions);
      }, 'release');
    }
    if (this.framework.isContainer) {
      await this.artifactsManager.releaseAllChildren(releaseOptions, children);
    }
    //#endregion

    endCallback();
    //#endregion
  }
  //#endregion

  //#region api / lint
  async lint(lintOptions?: PushProcessOptions) {
    // await this.linter.start()
  }
  //#endregion

  //#region api / clear
  public async clear(clearOptions?: Partial<EnvOptions>) {
    clearOptions = EnvOptions.from(clearOptions);
    await this.artifactsManager.clear(clearOptions as EnvOptions);
    if (clearOptions.recursiveAction) {
      await this.artifactsManager.clearAllChildren(clearOptions as EnvOptions);
    }
  }
  //#endregion

  //#region has valid auto release config
  hasValidAutoReleaseConfig(
    envOptions: EnvOptions,
    options?: {
      project?: Project;
      hideTaskErrors?: boolean;
    },
  ): boolean {
    //#region @backendFunc
    options = options || {};
    const project = options.project || this;

    if (!envOptions.release.autoReleaseUsingConfig) {
      return true;
    }

    if (
      envOptions.release.autoReleaseUsingConfig &&
      !envOptions.release.autoReleaseTaskName
    ) {
      Helpers.error(
        `When using auto releae config (from taon.json) you have to provide task name as argument.`,
        false,
        true,
      );
    }

    const task = project.taonJson.autoReleaseConfigAllowedItems.find(
      i => i.taskName === envOptions.release.autoReleaseTaskName,
    );
    const taskNames = project.taonJson.autoReleaseConfigAllowedItems
      .filter(f => f.taskName)
      .map(i => i.taskName);

    if (!task) {
      if (!options.hideTaskErrors) {
        Helpers.error(
          `Auto release task name: "${envOptions.release.autoReleaseTaskName}" is not ` +
            `present in project auto release configuration.` +
            ` Available task names are: ${taskNames.join(', ')}`,
          true,
          true,
        );
      }
      return false;
    }
    const regexContainerOnlySmallLettersAndDash = /^[a-z\-\:]+$/;
    if (regexContainerOnlySmallLettersAndDash.test(task.taskName) === false) {
      if (!options.hideTaskErrors) {
        Helpers.error(
          `

            invalid item ${chalk.bold(task.taskName)} in "autoReleaseConfigAllowedItems" in taon.json

            ${chalk.bold('taskName')} can contains only small letters and dash(-).

            Current value: "${chalk.bold(task.taskName)}"

            `,
          true,
          true,
        );
      }
      return false;
    }
    return true;

    //#endregion
  }
  //#endregion

  //#region branding

  get branding() {
    return this.artifactsManager.globalHelper.branding;
  }
  //#endregion

  //#region name
  /**
   * @overload
   */
  public get name(): string {
    //#region @backendFunc
    if (this.typeIs(LibTypeEnum.UNKNOWN_NPM_PROJECT)) {
      if (
        this.packageJson.name !== path.basename(this.location) &&
        path.basename(path.dirname(this.location)) === 'external'
      ) {
        return path.basename(this.location);
      }
    }
    return path.basename(this.location);
    //#endregion
  }
  //#endregion

  //#region short name
  public get shortName(): string {
    //#region @backendFunc
    const key = 'shortName';
    if (this.taonJson.overrideShortName) {
      return this.taonJson.overrideShortName;
    }
    if (!this.cache[key]) {
      this.cache[key] = createShortName(this.name, {
        optionalParentProjectName: this.parent?.name,
      });
    }
    return this.cache[key];
    //#endregion
  }
  //#endregion

  //#region name for cli
  get nameForCli(): string {
    if (this.taonJson.overrideNameForCli) {
      return this.taonJson.overrideNameForCli;
    }
    return this.name;
  }
  //#endregion

  //#region private method / data to request
  public dataToRequest(): DevMode.ProjectBuildNotificaiton {
    //#region @backendFunc
    const project: Project = this;
    const dataToRequest = DevMode.ProjectBuildNotificaiton.from({
      name: project.name,
      nameForNpmPackage: project.nameForNpmPackage,
      location: project.location,
      port: this.currentActionPort,
      watchBuildDependencies: project.taonJson.watchBuildDependencies,
      coreContainerVersion: project.taonJson.frameworkVersion,
    });

    return dataToRequest;
    //#endregion
  }
  //#endregion

  public readonly currentActionPort: number;

  async assignActionPort(): Promise<void> {
    if (!this.watcher.isTaonLightWatcherMode) {
      return;
    }
    const currentActionPort = await Utils.getFreePort({
      startFrom: DevBuildModels.START_PORT_BUID_PROCESS,
    });

    //@ts-expect-error
    this.currentActionPort = currentActionPort;
  }

  get nameForMobileApp(): string {
    return this.taonJson.overrideMobileAppName
      ? this.taonJson.overrideMobileAppName
      : this.name;
  }

  //#region name for npm package
  /**
   * @overload
   */
  get nameForNpmPackage(): string {
    //#region @backendFunc
    if (
      this.framework.isStandaloneProject &&
      this.parent?.framework?.isContainer &&
      this.parent?.taonJson.isOrganization
    ) {
      let nameWhenInOrganization = this.taonJson.nameWhenInsideOrganiation
        ? this.taonJson.nameWhenInsideOrganiation
        : this.name;

      nameWhenInOrganization = this.taonJson.overrideNpmName
        ? this.taonJson.overrideNpmName
        : nameWhenInOrganization;

      return `@${this.parent.name}/${nameWhenInOrganization}`;
    }
    return this.taonJson.overrideNpmName
      ? this.taonJson.overrideNpmName
      : this.name;
    //#endregion
  }
  //#endregion

  //#region info
  async info(): Promise<string> {
    //#region @backendFunc
    const children = (this.children || [])
      .map(c => '- ' + c.genericName)
      .join('\n');

    const linkedProjects = (this.linkedProjects.linkedProjects || [])
      .map(c => '- ' + c.relativeClonePath)
      .join('\n');

    const gitChildren = (this.git.gitChildren || [])
      .map(c => '- ' + c.genericName)
      .join('\n');

    return `

    name: ${this.name}
    basename: ${this.basename}
    nameForNpmPackage: ${this.nameForNpmPackage}
    has node_modules :${!this.nodeModules.empty}
    uses it own node_modules: ${this.taonJson.isUsingOwnNodeModulesInsteadCoreContainer}
    version: ${this.packageJson.version}
    private: ${this.packageJson?.isPrivate}
    monorepo: ${this.isMonorepo}
    parent: ${this.parent?.name}
    grandpa: ${this.grandpa?.name}
    children: ${this.children.length}
    core container location: ${this.framework.coreContainer?.location}
    core project location: ${this.framework.coreProject?.location}

    isStandaloneProject: ${this.framework.isStandaloneProject}
    isCoreProject: ${this.framework.isCoreProject}
    isContainer: ${this.framework.isContainer}
    isOrganization: ${this.taonJson.isOrganization}
    should dedupe packages ${this.nodeModules.shouldDedupePackages}

    genericName: ${this.genericName}

    frameworkVersion: ${this.framework.frameworkVersion}
    type: ${this.type}
    parent name: ${this.parent && this.parent.name}
    grandpa name: ${this.grandpa && this.grandpa.name}
    git origin: ${this.git.originURL}
    git branch name: ${this.git.currentBranchName}
    git commits number: ${this.git.countCommits()}

    location: ${this.location}

    children (${(this.children || []).length}):
${children}

    linked projects (${(this.linkedProjects.linkedProjects || []).length}):
${linkedProjects}

    git children (${(this.git.gitChildren || []).length}):
${gitChildren}

    `;

    //#endregion
  }
  //#endregion

  //#region ins
  /**
   * @overload
   */
  public get ins(): TaonProjectResolve {
    return Project.ins;
  }
  //#endregion

  //#region children
  /**
   * @overload
   */
  get children(): Project[] {
    //#region @backendFunc
    let location = this.location;
    const absExternalPathToChildren = this.pathFor([
      dotTaonFolder,
      CoreModels.pathToChildren,
    ]);
    let usingExternalLocation = false;
    if (Helpers.exists(absExternalPathToChildren)) {
      const externalLocation = UtilsFilesFoldersSync.readFile(
        absExternalPathToChildren,
      );
      if (externalLocation && Helpers.exists(externalLocation)) {
        location = externalLocation;
        usingExternalLocation = true;
      }
    }
    if (this.pathExists(taonJsonMainProject) || usingExternalLocation) {
      const folders = Helpers.foldersFrom(location).filter(
        f =>
          crossPlatformPath(f) !== crossPlatformPath(location) &&
          !path.basename(f).startsWith('.') &&
          !path.basename(f).startsWith('__') &&
          !path.basename(f).startsWith(distMainProject) &&
          !path.basename(f).startsWith(srcMainProject) &&
          !path.basename(f).startsWith(binMainProject) &&
          !path.basename(f).startsWith('tmp') &&
          ![nodeModulesMainProject].includes(path.basename(f)),
      );
      // console.log({ folders });
      const taonChildren = folders
        .map(f => this.ins.From(f) as Project)
        .filter(f => !!f);
      // console.log({
      //   taonChildren: taonChildren.map(c => c.location)
      // })
      return taonChildren;
    }
    return [];
    //#endregion
  }
  //#endregion

  //#region is monorepo
  get isMonorepo(): boolean {
    return this.taonJson?.isMonorepo;
  }
  //#endregion
}
