//#region imports
import { Taon, TaonBaseContext } from 'taon/src';
import {
  chalk,
  config,
  dotTaonFolder,
  LibTypeEnum,
  taonContainers,
  taonPackageName,
  taonProjects,
  tnpPackageName,
  urlRepoTaonContainers,
  Utils,
  UtilsString,
  UtilsWaitNotifier,
} from 'tnp-core/src';
import { LibTypeArr } from 'tnp-core/src';
import {
  child_process,
  fse,
  os,
  requiredForDev,
  UtilsCliClassMethod,
} from 'tnp-core/src';
import { _, crossPlatformPath, path, CoreModels } from 'tnp-core/src';
import { CLI, UtilsOs } from 'tnp-core/src';
import { fileName } from 'tnp-core/src';
import { taonRepoPathUserInUserDirFn } from 'tnp-core/src';
import { Helpers, BaseProjectResolver, HelpersTaon } from 'tnp-helpers/src';

import { lastTagToCheckoutForCurrentTaonCliVersion } from '../../app-utils';
import {
  CURRENT_PACKAGE_TAON_VERSION,
  CURRENT_PACKAGE_VERSION,
} from '../../build-info._auto-generated_';
import {
  containerPrefix,
  DEFAULT_FRAMEWORK_VERSION,
  distMainProject,
  dotVscodeMainProject,
  nodeModulesMainProject,
  packageJsonMainProject,
  skipCoreCheck,
  taonJsonMainProject,
} from '../../constants';
import { EnvOptions } from '../../options';

import type { Project } from './project';
import { DevBuildController } from './taon-worker/dev-build';
import { DevBuildContext } from './taon-worker/dev-build/dev-build.abstract.context';
import { DevBuildRepository } from './taon-worker/dev-build/dev-build.repository';
import { DevBuildUtils } from './taon-worker/dev-build/dev-build.utils';
import { DevMode } from './taon-worker/dev-mode/dev-mode.models';
import { TaonProjectsWorker } from './taon-worker/taon.worker';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class TaonProjectResolve extends BaseProjectResolver<Project> {
  //#region fields
  taonProjectsWorker: TaonProjectsWorker;

  public readonly devBuildRepository: DevBuildRepository;

  public readonly currentActionPort: number;

  public readonly packagesFromWorker = new Map<
    CoreModels.FrameworkVersion,
    string[]
  >();

  private hasResolveCoreDepsAndFolder = false;

  private detected = new Map<string, string>();

  public notifierIsomorphicPackages = UtilsWaitNotifier.getNotifier({
    // max 3 minutes to finish build part
    exitTimeoutMs: 30 * 1000,
  });

  //#endregion

  //#region constructor
  constructor(
    protected classFn: typeof Project,
    public cliToolNameFn: () => string,
  ) {
    super(classFn, cliToolNameFn);

    // TODO $Global not available here
    // const commandStartWorker = `${cliToolName} ${UtilsCliClassMethod.getFrom(
    //   $Global.prototype.startCliServiceTaonProjectsWorker,
    //   { globalMethod: true, argsToParse: { skipCoreCheck: true } },
    // )}`;

    // const commandStartWorker = `${cliToolName} ${
    //   'startCliServiceTaonProjectsWorker ${SKIP_CORE_CHECK_PARAM}'
    //   // as keyof $Global
    // }`;

    this.taonProjectsWorker = new TaonProjectsWorker(
      taonProjects,
      () =>
        `${cliToolNameFn()} ${
          `startCliServiceTaonProjectsWorker ${skipCoreCheck}`
          // as keyof $Global
        }`,
      this,
    );
  }
  //#endregion

  //#region methods / type from
  typeFrom(location: string): CoreModels.LibType {
    //#region @backendFunc
    location = crossPlatformPath(location);
    if (!fse.existsSync(location)) {
      return void 0;
    }

    const taonJson = Helpers.readJsonC([location, taonJsonMainProject]);
    if (!_.isObject(taonJson) || !taonJson.type) {
      return Helpers.exists([location, packageJsonMainProject])
        ? LibTypeEnum.UNKNOWN_NPM_PROJECT
        : LibTypeEnum.UNKNOWN;
    }
    const type = taonJson.type;
    return type;
    //#endregion
  }
  //#endregion

  //#region methods / from
  /**
   * TODO use base resolve
   */
  From(locationOfProj: string | string[]): Project {
    //#region @backendFunc
    if (Array.isArray(locationOfProj)) {
      locationOfProj = locationOfProj.join('/');
    }
    if (!locationOfProj) {
      return;
    }
    let location = locationOfProj.replace(/\/\//g, '/');

    if (!_.isString(location)) {
      Helpers.warn(`[project.from] location is not a string`);
      return;
    }
    if (path.basename(location) === distMainProject) {
      location = path.dirname(location);
    }
    location = crossPlatformPath(path.resolve(location));
    if (this.emptyLocations.includes(location)) {
      if (location.search(`/${distMainProject}`) === -1) {
        Helpers.log(`[project.from] empty location ${location}`, 2);
        return;
      }
    }

    const alreadyExist = this.projects.find(
      l => l.location.trim() === location.trim(),
    );
    if (alreadyExist) {
      return alreadyExist as any;
    }
    if (!fse.existsSync(location)) {
      Helpers.log(
        `[taon/project][project.from] Cannot find project in location: ${location}`,
        1,
      );
      this.emptyLocations.push(location);
      return;
    }

    let type = this.typeFrom(location);

    // console.log(`type ${type} for location ${location}`);

    let resultProject: Project;
    if (type === LibTypeEnum.ISOMORPHIC_LIB) {
      resultProject = new this.classFn(location);
    }
    if (type === LibTypeEnum.CONTAINER) {
      resultProject = new this.classFn(location);
    }
    if (type === LibTypeEnum.UNKNOWN_NPM_PROJECT) {
      resultProject = new this.classFn(location);
    }

    return resultProject as any;
    //#endregion
  }
  //#endregion

  //#region methods / nearest to
  nearestTo<T = Project>(
    absoluteLocation: string,
    options?: {
      type?: CoreModels.LibType;
      findGitRoot?: boolean;
      onlyOutSideNodeModules?: boolean;
    },
  ): T {
    //#region @backendFunc

    options = options || {};
    const { type, findGitRoot, onlyOutSideNodeModules } = options;

    if (_.isString(type) && !LibTypeArr.includes(type)) {
      Helpers.error(
        `[taon/project][project.nearestTo] wrong type: ${type}`,
        false,
        true,
      );
    }
    if (fse.existsSync(absoluteLocation)) {
      absoluteLocation = fse.realpathSync(absoluteLocation);
    }
    if (
      fse.existsSync(absoluteLocation) &&
      !fse.lstatSync(absoluteLocation).isDirectory()
    ) {
      absoluteLocation = path.dirname(absoluteLocation);
    }

    let project: Project;
    let previousLocation: string;
    while (true) {
      if (
        onlyOutSideNodeModules &&
        path.basename(path.dirname(absoluteLocation)) === nodeModulesMainProject
      ) {
        absoluteLocation = path.dirname(path.dirname(absoluteLocation));
      }
      project = this.From(absoluteLocation);
      if (_.isString(type)) {
        if (project?.typeIs(type)) {
          if (findGitRoot) {
            if (project.git.isGitRoot) {
              break;
            }
          } else {
            break;
          }
        }
      } else {
        if (project) {
          if (findGitRoot) {
            if (project.git.isGitRoot) {
              break;
            }
          } else {
            break;
          }
        }
      }

      previousLocation = absoluteLocation;
      const newAbsLocation = path.join(absoluteLocation, '..');
      if (!path.isAbsolute(newAbsLocation)) {
        return;
      }
      absoluteLocation = crossPlatformPath(path.resolve(newAbsLocation));
      if (
        !fse.existsSync(absoluteLocation) &&
        absoluteLocation.split('/').length < 2
      ) {
        return;
      }
      if (previousLocation === absoluteLocation) {
        return;
      }
    }
    return project as any;
    //#endregion
  }
  //#endregion

  //#region methods / resovle framework location for

  private resolveFor(frameworkName: string, skipError = false): Project {
    //#region @backendFunc

    const cachedLocation = this.detected.get(frameworkName);

    if (cachedLocation) {
      const cachedProject = this.From(cachedLocation);

      if (cachedProject) {
        return cachedProject;
      }

      this.detected.delete(frameworkName);
    }

    const candidates = new Set<string>();

    let resolvedTnpPath: string;
    let resolvedRealTnpPath: string;
    let rootForTnp: string;

    const addCandidate = (...parts: string[]): void => {
      if (!parts.length || parts.some(part => !part)) {
        return;
      }

      candidates.add(crossPlatformPath(path.join(...parts)));
    };

    const addFromExecutable = (executable: string): void => {
      if (!executable) {
        return;
      }

      executable = executable.trim().replace(/^["']|["']$/g, '');

      const executableDir = path.dirname(executable);

      // Windows npm installation layout
      addCandidate(executableDir, 'node_modules', frameworkName);

      // Linux/macOS npm installation layout
      addCandidate(executableDir, '..', 'lib', 'node_modules', frameworkName);

      // Resolve executable directory junctions,
      // especially for NVM for Windows.
      try {
        const realDir = fse.realpathSync(executableDir);

        addCandidate(realDir, 'node_modules', frameworkName);

        addCandidate(realDir, '..', 'lib', 'node_modules', frameworkName);
      } catch {}

      // Unix global executable symbolic link.
      try {
        const realExecutable = fse.realpathSync(executable);

        addCandidate(path.dirname(path.dirname(realExecutable)));
      } catch {}
    };

    //#region resolve from global executable

    try {
      resolvedTnpPath = UtilsOs.whichOrWherePackageLocated(frameworkName);

      for (const executable of (resolvedTnpPath || '').split(/\r?\n/)) {
        addFromExecutable(executable);
      }
    } catch {}

    //#endregion

    //#region resolve using where.exe on Windows

    if (process.platform === 'win32') {
      try {
        const output = child_process.execFileSync(
          'where.exe',
          [frameworkName],
          {
            encoding: 'utf8',
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'ignore'],
          },
        );

        for (const executable of output.split(/\r?\n/)) {
          addFromExecutable(executable);
        }
      } catch {}
    }

    //#endregion

    //#region resolve from current Node.js installation

    addFromExecutable(process.execPath);

    //#endregion

    //#region resolve from Windows environment variables

    if (process.platform === 'win32') {
      // NVM for Windows active Node.js installation.
      addCandidate(process.env.NVM_SYMLINK, 'node_modules', frameworkName);

      // NVM for Windows physical Node.js installation.
      addCandidate(
        process.env.NVM_HOME,
        process.version,
        'node_modules',
        frameworkName,
      );

      // Standard per-user npm global installation.
      addCandidate(process.env.APPDATA, 'npm', 'node_modules', frameworkName);

      // Standard system-wide Node.js installation.
      addCandidate(
        process.env.ProgramFiles,
        'nodejs',
        'node_modules',
        frameworkName,
      );
    }

    //#endregion

    //#region resolve from npm environment

    addCandidate(
      process.env.npm_config_prefix || process.env.NPM_CONFIG_PREFIX,
      'node_modules',
      frameworkName,
    );

    addCandidate(
      process.env.npm_config_prefix || process.env.NPM_CONFIG_PREFIX,
      'lib',
      'node_modules',
      frameworkName,
    );

    //#endregion

    //#region resolve candidates

    const resolveCandidates = (): Project | undefined => {
      for (const candidate of candidates) {
        try {
          if (!fse.existsSync(candidate)) {
            continue;
          }

          const realPath = crossPlatformPath(fse.realpathSync(candidate));

          const packageJsonPath = path.join(realPath, 'package.json');

          if (!fse.existsSync(packageJsonPath)) {
            continue;
          }

          const packageJson = fse.readJsonSync(packageJsonPath);

          if (packageJson.name !== frameworkName) {
            continue;
          }

          resolvedRealTnpPath = realPath;
          rootForTnp = realPath;

          const project = this.From(rootForTnp);

          if (project?.location) {
            this.detected.set(frameworkName, project.location);

            return project;
          }
        } catch {
          // Invalid candidate - try the next one.
        }
      }

      return undefined;
    };

    let project = resolveCandidates();

    //#endregion

    //#region fallback to npm root -g

    if (!project) {
      try {
        const npmRoot = (
          process.platform === 'win32'
            ? child_process.execFileSync(
                process.env.ComSpec || 'cmd.exe',
                ['/d', '/s', '/c', 'npm root -g'],
                {
                  encoding: 'utf8',
                  windowsHide: true,
                  stdio: ['ignore', 'pipe', 'ignore'],
                },
              )
            : child_process.execFileSync('npm', ['root', '-g'], {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
              })
        ).trim();

        addCandidate(npmRoot, frameworkName);

        project = resolveCandidates();
      } catch {}
    }

    //#endregion

    if (!project && !skipError && !global.globalSystemToolMode) {
      Helpers.error(
        `
Something wrong with ${frameworkName} npm global link.

Please run in tnp project:

  taon link:global

Platform: ${process.platform}
Node executable: ${process.execPath}
Node version: ${process.version}

resolvedTnpPath: ${resolvedTnpPath}
resolvedRealTnpPath: ${resolvedRealTnpPath}
rootForTnp: ${rootForTnp}

Checked locations:

${Array.from(candidates)
  .map(candidate => `  - ${candidate}`)
  .join('\n')}
      `,
        false,
        true,
      );
    }

    return project;

    //#endregion
  }
  //#endregion

  //#region methods / tnp
  /**
   * Project resovle from npm global link
   */
  get Tnp(): Project {
    return this.resolveFor('tnp', config.frameworkName !== 'tnp');
  }
  //#endregion

  //#region methods / taon
  /**
   * Project resovle from npm global link
   */
  get Taon(): Project {
    return this.resolveFor('taon', true);
  }
  //#endregion

  //#region by
  public by(
    libraryType: CoreModels.NewFactoryType,

    //#region @backend
    version: CoreModels.FrameworkVersion = DEFAULT_FRAMEWORK_VERSION,
    //#endregion
  ): Project {
    //#region @backendFunc

    // console.log({ libraryType, version });

    if (libraryType === LibTypeEnum.CONTAINER) {
      const pathToContainer = this.resolveCoreProjectsPathes(version).container;
      // console.log({ pathToContainer });
      const containerProject = this.From(pathToContainer);
      return containerProject as any;
    }
    if (libraryType !== LibTypeEnum.ISOMORPHIC_LIB) {
      return void 0;
    }

    const projectPath =
      this.resolveCoreProjectsPathes(version).projectByType(libraryType);

    // console.log({ projectPath });

    if (!fse.existsSync(projectPath)) {
      Helpers.error(
        `
    path: ${crossPlatformPath(projectPath)}

     [taon/project] Bad library type "${libraryType}" for this framework version "${version}"

     `,
        false,
        false,
      );
    }
    return this.From(projectPath);
    //#endregion
  }
  //#endregion

  //#region projects in user folder
  private get projectsInUserFolder() {
    //#region @backendFunc
    const projectsInUserFolder = crossPlatformPath([
      UtilsOs.getRealHomeDir(),
      dotTaonFolder,
      taonContainers,
    ]);
    return projectsInUserFolder;
    //#endregion
  }
  //#endregion

  //#region sync core project
  /**
   * taon sync command
   */
  sync({ syncFromCommand }: { syncFromCommand?: boolean } = {}): void {
    //#region @backendFunc
    const cwd = taonRepoPathUserInUserDirFn();

    const oldTaonFolder = crossPlatformPath([
      path.dirname(cwd),
      taonPackageName,
    ]);

    if (Helpers.exists(oldTaonFolder)) {
      Helpers.taskStarted(`Removing old taon folder: ${oldTaonFolder}`);
      Helpers.removeSymlinks(oldTaonFolder);
      Helpers.remove(oldTaonFolder);
      Helpers.taskDone('Old taon folder removed');
    }

    Helpers.info(`Syncing... Fetching git data... `);
    CLI.installEnvironment(requiredForDev);

    //#region reset origin of taon repo
    try {
      // ! TODO this can cause error when (link is committed in git repo)
      // $ git clean -df or git reset --hard
      //warning: could not open directory 'projects/container-v18/isomorphic-lib
      // -v18/docs-config.schema.json/': Function not implemented
      // this may be temporary
      Helpers.run(`git reset --hard && git clean -df && git fetch`, {
        cwd,
        output: false,
      }).sync();
    } catch (error) {
      Helpers.error(
        `[${config.frameworkName} Not able to reset origin of taon repo: ${urlRepoTaonContainers} in: ${cwd}`,
        false,
        true,
      );
    }
    //#endregion

    //#region checkout master
    try {
      Helpers.run(`git checkout master`, { cwd, output: false }).sync();
      Helpers.log('DONE CHECKING OUT MASTER');
    } catch (error) {
      Helpers.log(error);
      Helpers.error(
        `[${config.frameworkName} Not able to checkout master branch for :${urlRepoTaonContainers} in: ${cwd}`,
        false,
        true,
      );
    }
    //#endregion

    //#region pull master with tags
    try {
      HelpersTaon.git.meltActionCommits(cwd);
    } catch (error) {}
    try {
      Helpers.run(
        `git reset --hard HEAD~2 && git reset --hard && git clean -df && git pull --tags origin master`,
        { cwd, output: false },
      ).sync();
      Helpers.log('DONE PULLING MASTER');
    } catch (error) {
      Helpers.log(error);
      Helpers.error(
        `[${config.frameworkName} Not able to pull master branch for :` +
          `${urlRepoTaonContainers} in: ${crossPlatformPath(cwd)}`,
        false,
        true,
      );
    }
    try {
      HelpersTaon.git.meltActionCommits(cwd);
    } catch (error) {}
    try {
      Helpers.run(`git reset --hard`, { cwd, output: false }).sync();
    } catch (error) {}
    //#endregion

    //#region checkout lastest tag
    // TODO remove ? taon-containers gonna be constantly update and
    // no need for checking out specific tag

    const tagToCheckout = lastTagToCheckoutForCurrentTaonCliVersion(cwd, this);
    const currentBranch = HelpersTaon.git.currentBranchName(cwd);

    Helpers.taskStarted(
      `Checking out latest tag ${tagToCheckout} for taon framework...`,
    );
    if (currentBranch !== tagToCheckout) {
      try {
        Helpers.run(
          `git reset --hard && git clean -df && git checkout ${tagToCheckout}`,
          { cwd },
        ).sync();
      } catch (error) {
        console.log(error);
        Helpers.warn(
          `[${config.frameworkName} ERROR Not able to checkout latest tag of taon framework: ${urlRepoTaonContainers} in: ${cwd}`,
          false,
        );
      }
    }
    //#endregion

    //#region pull latest tag
    try {
      Helpers.run(`git pull origin ${tagToCheckout}`, { cwd }).sync();
    } catch (error) {
      console.log(error);
      Helpers.warn(
        `[${config.frameworkName}] ERROR Not able to pull latest tag of taon framework: ${urlRepoTaonContainers} in: ${cwd}`,
        false,
      );
    }
    //#endregion

    //#region remove vscode folder
    try {
      Helpers.run(`rimraf ${dotVscodeMainProject}`, { cwd }).sync();
    } catch (error) {}
    //#endregion

    if (syncFromCommand) {
      // const command =
      //   `${config.frameworkName} ` +
      //   `${UtilsCliClassMethod.getFrom(
      //     $Global.prototype.reinstallCoreContainers,
      //     { globalMethod: true, argsToParse: { skipCoreCheck: true } },
      //   )}`;
      // Helpers.run(command).sync();
      Helpers.run(
        // $Global.prototype.reinstallCoreContainers.name
        `${config.frameworkName} ${'reinstallCoreContainers'} ${skipCoreCheck}`,
      ).sync();
    }

    Helpers.success('taon framework synced ok');
    //#endregion
  }
  //#endregion

  //#region set from worker
  /**
   * TODO @LAST
   * I am not building different pacakges version not - BUT MAYBE IN FUTURE
   */
  public setFromWorker(
    packagesFromWorker: string[],
    frameworkVersion: CoreModels.FrameworkVersion,
  ): void {
    let current = this.packagesFromWorker.get(frameworkVersion) || [];
    const info = UtilsString.listDiff(current, packagesFromWorker);

    Helpers.info(
      `Updating (${packagesFromWorker.length}) isomorpihic packages from worker ...
      framework version = ${frameworkVersion}
      `,
    );
    info.infoMessage();
    if (info.added.length > 0) {
      // TODO QUICK_FIX adding only new for now
      current = Utils.uniqArray(current.concat(info.added));
    }

    Helpers.logInfo(`From backend: ` + packagesFromWorker.join(','));
    this.packagesFromWorker.set(frameworkVersion, current);
  }
  //#endregion

  //#region notify main worker that in dev mode
  async notifyMainWorkerThatDevMode(
    project: Project,
    envOptions: EnvOptions,
    reason: string,
  ): Promise<void> {
    //#region @backendFunc
    const obj = await DevBuildUtils.startAcionWorker(project);
    Object.assign(this, obj);
    UtilsOs.safeExitProgramCleanUp(obj.exitProgramCleaningFn);

    this.devBuildRepository.setProject({
      project,
      buildType: envOptions.build.watch ? 'watch' : 'normal',
      port: obj.currentActionPort,
    });
    this.devBuildRepository.setEnvOptions(envOptions);

    const alreadyINPool =
      await this.devBuildRepository.checkIfProjectAlreadyInBuildPool();

    if (alreadyINPool) {
      Helpers.error(
        `Build already in progress for ${this.devBuildRepository.dataToRequest().uniqueKey} try:

      ${chalk.bold(`${config.frameworkName} kill`)} # to kill other build

        `,
        false,
        true,
      );
    }

    await project.taonBuildObserver.updateAction({
      info: {
        // isomorphic: DevMode.ProjectBuildStatus.BUILDING,
        // 'copy-manager': DevMode.ProjectBuildStatus.BUILDING,
        'backend-cjs': DevMode.ProjectBuildStatus.BUILDING,
        'backend-esm': DevMode.ProjectBuildStatus.BUILDING,
        'backend-js-maps': DevMode.ProjectBuildStatus.BUILDING,
        browser: DevMode.ProjectBuildStatus.BUILDING,
        websql: DevMode.ProjectBuildStatus.BUILDING,
        'backend-watcher-error': '',
        'browser-watcher-error': '',
        'websql-watcher-error': '',
      },
      reason,
    });
    //#endregion
  }
  //#endregion

  //#region initial check
  public initialCheck(): void {
    //#region @backendFunc
    if (this.hasResolveCoreDepsAndFolder) {
      return;
    }
    const taonRepoPathUserInUserDir = taonRepoPathUserInUserDirFn();
    const morhiVscode = crossPlatformPath([
      path.dirname(taonRepoPathUserInUserDir),
      `${taonProjects}/${dotVscodeMainProject}`,
    ]);

    if (!fse.existsSync(taonRepoPathUserInUserDir) && !global.skipCoreCheck) {
      if (!fse.existsSync(path.dirname(taonRepoPathUserInUserDir))) {
        fse.mkdirpSync(path.dirname(taonRepoPathUserInUserDir));
      }

      CLI.installEnvironment(requiredForDev);

      // const commandEnvInstall = `${config.frameworkName} ${UtilsCliClassMethod.getFrom(
      //   $Global.prototype.ENV_INSTALL,
      //   {
      //     globalMethod: true,
      //     argsToParse: { skipCoreCheck: true },
      //   },
      // )}`;
      // child_process.execSync(commandEnvInstall, { stdio: [0, 1, 2] });
      try {
        child_process.execSync(
          //$Global.prototype.ENV_INSTALL.name
          `${config.frameworkName}  ${'ENV_INSTALL'} ${skipCoreCheck}`,
          { stdio: [0, 1, 2] },
        );
      } catch (error) {
        Helpers.error(
          `[${config.frameworkName}][config] Not able to install local global environment`,
          false,
          true,
        );
      }

      try {
        child_process.execSync(`git clone ${urlRepoTaonContainers}`, {
          cwd: path.dirname(taonRepoPathUserInUserDir),
          stdio: [0, 1, 2],
        });
        Helpers.remove(morhiVscode);
      } catch (error) {
        Helpers.error(
          `[${config.frameworkName}][config] Not able to clone repository: ${urlRepoTaonContainers} in:
       ${taonRepoPathUserInUserDir}`,
          false,
          true,
        );
      }

      this.sync();

      this.hasResolveCoreDepsAndFolder = true;
    }

    //#endregion
  }
  //#endregion

  //#region home dir core container
  public homeDirCoreContainer(
    frameworkVersion: CoreModels.FrameworkVersion,
  ): Project {
    //#region @backendFunc

    // if (Number(frameworkVersion.replace('v', '')) < 18) {
    //   Helpers.warn(
    //     `[taon/project] ${frameworkVersion} is not supported anymore.. use v19 instead`,
    //   );
    // }

    const pathToStandardTaonContainer = crossPlatformPath([
      UtilsOs.getRealHomeDir(),
      `.${taonPackageName}`,
      'taon-containers',
      `container-${frameworkVersion}`,
    ]);

    const standardTaonContainer = this.From(pathToStandardTaonContainer);
    return standardTaonContainer;
    //#endregion
  }
  //#endregion

  //#region resolve core projects paths
  private resolveCoreProjectsPathes(version?: CoreModels.FrameworkVersion) {
    //#region @backendFunc

    if (Number(version.replace('v', '')) < 18) {
      Helpers.warn(
        `[taon/project] ${version} is not supported anymore.. use v19 instead`,
      );
    }

    version = !version || version === 'v1' ? ('' as any) : version;

    // console.log(({ dirnameForTnp: config.dirnameForTnp, taonProjectsRelative: this.taonProjectsRelative, version }));

    const coreContainerPath = this.homeDirCoreContainer(version);

    const result = {
      container: coreContainerPath.location,
      projectByType: (libType: CoreModels.NewFactoryType): string => {
        return crossPlatformPath([
          coreContainerPath.location,
          `${libType}-${version}`,
        ]);
      },
    };
    return result;
    //#endregion
  }
  //#endregion
}
