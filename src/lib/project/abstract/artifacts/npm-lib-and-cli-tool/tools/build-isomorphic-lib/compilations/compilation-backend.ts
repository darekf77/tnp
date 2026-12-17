//#region imports
import {
  config,
  CoreModels,
  GlobalStorage,
  startAsync,
  taonActionFromParent,
  tnpPackageName,
} from 'tnp-core/src';
import { crossPlatformPath, fse, _, chalk } from 'tnp-core/src';
import { Helpers } from 'tnp-helpers/src';

import {
  COMPILATION_COMPLETE_TSC,
  COMPILATION_WATCHING_STARTED,
  distMainProject,
  distNoCutSrcMainProject,
  libFromSrc,
  prodSuffix,
  skipLightWeightWatcherFor_Cjs,
  srcMainProject,
  TaonCommands,
  tmpSourceDist,
  tmpSourceEsmDist,
  tsconfigBackendDistJson,
  tsconfigBackendDistJson_PROD,
  tsconfigBackendEsmDistJson,
  tsconfigJsonJsMapsMainProject,
} from '../../../../../../../constants';
import { Models } from '../../../../../../../models';
import { EnvOptions } from '../../../../../../../options';
import type { Project } from '../../../../../project';
import { DevMode } from '../../../../../taon-worker/dev-mode/dev-mode.models';
import { ProductionBuild } from '../../../../__helpers__/production-build';
import { TaonBuildObserver } from '../../taon-build-observer';
//#endregion

export class BackendCompilation {
  //#region static
  static counter = 1;
  //#endregion

  //#region fields & getters
  public isEnableCompilation = true;

  protected compilerName = 'Backend Compiler';

  //#endregion

  //#region constructor

  //#region @backend
  constructor(
    public buildOptions: EnvOptions,
    public project: Project,
    private taonBuildObserver: TaonBuildObserver,
  ) {}
  //#endregion

  //#endregion

  async runTask(): Promise<void> {
    //#region @backendFunc
    const outDistPath = this.project.pathFor(distMainProject);

    // Helpers.System.Operations.tryRemoveDir(outDistPath)
    try {
      fse.unlinkSync(outDistPath);
    } catch (error) {}
    if (!fse.existsSync(outDistPath)) {
      fse.mkdirpSync(outDistPath);
    }

    await this.libCompilation(this.buildOptions);
    //#endregion
  }

  //#region methods / lib compilation
  async libCompilation(buildOptions: EnvOptions): Promise<void> {
    //#region @backendFunc

    if (!this.isEnableCompilation) {
      Helpers.log(
        `Compilation disabled for ${_.startCase(BackendCompilation.name)}`,
      );
      return;
    }

    const tscTool = TaonCommands.NPM_RUN_TSC;
    // this.project.watcher.isTaonLightWatcherMode
    //   ? TaonCommands.NPM_RUN_TSCGO
    //   : TaonCommands.NPM_RUN_TSC;

    let watchModeCjs =
      buildOptions.build.watch && !this.project.watcher.isTaonLightWatcherMode;

    let watchModeESM =
      buildOptions.build.watch && !this.project.watcher.isTaonLightWatcherMode;

    if (skipLightWeightWatcherFor_Cjs) {
      watchModeCjs = buildOptions.build.watch;
    }

    let watchModeJsMaps =
      buildOptions.build.watch && !this.project.watcher.isTaonLightWatcherMode;

    const tsconfigBackendCjsPath = crossPlatformPath(
      this.project.pathFor(
        buildOptions.build.prod
          ? tsconfigBackendDistJson_PROD
          : tsconfigBackendDistJson,
      ),
    );

    const tsconfigBackendEsmPath = crossPlatformPath(
      this.project.pathFor(tsconfigBackendEsmDistJson),
    );

    const nocutsrcFolder = this.project.pathFor(
      distNoCutSrcMainProject + (buildOptions.build.prod ? prodSuffix : ''),
    );

    const common = ` --preserveWatchOutput  `;
    const commandCjs =
      `${tscTool} --outDir ${distMainProject + (buildOptions.build.prod ? prodSuffix : '')}  ` +
      ` --project ${tsconfigBackendCjsPath}  ${watchModeCjs ? '-w' : ''}  ${common}  ` +
      ` --mapRoot ${nocutsrcFolder} `;

    const commandJsEsm =
      `${tscTool}  ` +
      `  --project ${tsconfigBackendEsmPath}  ${watchModeESM ? '-w' : ''}  ${common} ` +
      ` --mapRoot ${nocutsrcFolder} `;

    const commandMaps =
      `${tscTool} --outDir ${nocutsrcFolder} ${watchModeJsMaps ? '-w' : ''}   ` +
      `  --project ${tsconfigJsonJsMapsMainProject} ${common} `;

    const taonActionFromParentName = GlobalStorage.get(taonActionFromParent);

    Helpers.getIsVerboseMode() &&
      console.log({
        'buildOptions.build.watch': buildOptions.build.watch,
        watchModeCjs,
        watchModeESM,
        watchModeJsMaps,
        commandCjs,
        commandMaps,
        commandJsEsm,
      });

    const backendCompilationTask = Helpers.actionStarted(
      `Starting (${buildOptions.build.watch ? 'watch' : 'normal'}) backend TypeScript build....`,
    );

    const cwd = this.project.location;
    const projectBasename = this.project.basename;

    await this.project.nodeModules.makeSureInstalled();
    const toCheckFull = [
      `/${crossPlatformPath([projectBasename, tmpSourceEsmDist])}/`,
      `/${crossPlatformPath([projectBasename, tmpSourceDist])}/`,
    ];
    const fullsrc = `/${crossPlatformPath([projectBasename, srcMainProject])}/`;

    //#region output line replace
    const additionalReplace = (line: string) => {
      // nothing to replace for now
      if (taonActionFromParentName && line.includes('./src/')) {
        line = line.replace('./src/', `./${taonActionFromParentName}/src/`);
      }

      if (line.includes('../src/lib/')) {
        line = line.replace('../src/lib/', './src/lib/');
      }
      for (const tempFull of toCheckFull) {
        if (line.includes(tempFull)) {
          line = line.replaceAll(tempFull, fullsrc);
        }
      }
      return line;
    };

    const outputLineReplace =
      (buildType: CoreModels.BuildType) =>
      (line: string): string => {
        //#region outputs replacement

        if (line.includes('error TS')) {
          this.project.framework.notifyObserver(buildOptions, buildType, line);
        }

        if (line.startsWith(`${tmpSourceDist + prodSuffix}/`)) {
          return additionalReplace(
            line.replace(
              `${tmpSourceDist + prodSuffix}/`,
              `./${srcMainProject}/`,
            ),
          );
        }

        if (line.startsWith(`${tmpSourceEsmDist + prodSuffix}/`)) {
          return additionalReplace(
            line.replace(
              `${tmpSourceEsmDist + prodSuffix}/`,
              `./${srcMainProject}/`,
            ),
          );
        }

        if (line.startsWith(`${tmpSourceDist}/`)) {
          return additionalReplace(
            line.replace(`${tmpSourceDist}/`, `./${srcMainProject}/`),
          );
        }

        if (line.startsWith(`${tmpSourceEsmDist}/`)) {
          return additionalReplace(
            line.replace(`${tmpSourceEsmDist}/`, `./${srcMainProject}/`),
          );
        }

        return additionalReplace(
          line
            .replace(
              `../${tmpSourceDist + prodSuffix}/`,
              `./${srcMainProject}/`,
            )
            .replace(`../${tmpSourceDist}/`, `./${srcMainProject}/`)
            .replace(
              `../${tmpSourceEsmDist + prodSuffix}/`,
              `./${srcMainProject}/`,
            )
            .replace(`../${tmpSourceEsmDist}/`, `./${srcMainProject}/`),
        );
        //#endregion
      };

    //#endregion

    //#region compilation commonjs backend
    const taskCjs = Helpers.actionStarted(`Typescript compilation (cjs)`);
    await startAsync(commandCjs, cwd, {
      uniqueName: `${tscTool} cjs`,
      prefix: true,
      similarProcessKey: `${tscTool}`,
      resolvePromiseMsgCallback_anystd: () => {
        this.taonBuildObserver.backendCjsState.set(
          DevMode.ProjectBuildStatus.DONE_BUILDING_SUCCESS,
        );
      },
      onExitCallback: async (code, resolve, reject) =>
        this.project.framework.handlExitError(
          buildOptions,
          code,
          resolve,
          reject,
          'backend-cjs',
          `Typescript compilation (backend commonjs) error`,
        ),
      outputLineReplace: (line: string) =>
        outputLineReplace('backend-cjs')(line),
      resolvePromiseMsg_stdout: [COMPILATION_COMPLETE_TSC],
      rebuildOnChange:
        this.project.watcher.isTaonLightWatcherMode &&
        !skipLightWeightWatcherFor_Cjs &&
        this.project.watcher.rebuildTriggerWatcher('backend-cjs'),
    });
    taskCjs.done();
    //#endregion

    await this.project.nodeModules.makeSureInstalled();

    //#region compilation esm backend
    if (!buildOptions.build.prod) {
      const taskJsEsm = Helpers.actionStarted(`Typescript compilation (ems)`);
      // in prod normal build is esm - not need for this
      await startAsync(commandJsEsm, cwd, {
        uniqueName: `${tscTool} esm`,
        prefix: true,
        similarProcessKey: `${tscTool}`,
        resolvePromiseMsgCallback_anystd: () => {
          this.taonBuildObserver.backendEsmState.set(
            DevMode.ProjectBuildStatus.DONE_BUILDING_SUCCESS,
          );
        },
        onExitCallback: async (code, resolve, reject) =>
          this.project.framework.handlExitError(
            buildOptions,
            code,
            resolve,
            reject,
            'backend-esm',
            `Typescript compilation (backend esm) error`,
          ),
        outputLineReplace: (line: string) =>
          outputLineReplace('backend-esm')(line),
        resolvePromiseMsg_stdout: [COMPILATION_COMPLETE_TSC],
        rebuildOnChange:
          this.project.watcher.isTaonLightWatcherMode &&
          this.project.watcher.rebuildTriggerWatcher('backend-esm'),
      });
      taskJsEsm.done();
    }
    //#endregion

    const taskJsMaps = Helpers.actionStarted(
      `Typescript compilation (js maps)`,
    );
    await this.project.nodeModules.makeSureInstalled();
    //#region compilation js maps backend
    await startAsync(commandMaps, cwd, {
      uniqueName: `${tscTool} js maps`,
      similarProcessKey: `${tscTool}`,
      prefix: true,
      hideOutput_stderr: true,
      hideOutput_stdout: true,
      resolvePromiseMsgCallback_anystd: () => {
        this.taonBuildObserver.backendJsMapsState.set(
          DevMode.ProjectBuildStatus.DONE_BUILDING_SUCCESS,
        );
      },
      onExitCallback: async (code, resolve, reject) => {
        resolve(); // TODO this is throwing tsocnfig errpr
      },
      resolvePromiseMsg_stdout: [COMPILATION_WATCHING_STARTED],
      rebuildOnChange:
        this.project.watcher.isTaonLightWatcherMode &&
        this.project.watcher.rebuildTriggerWatcher('backend-js-maps'),
    });
    //#endregion

    taskJsMaps.done();
    backendCompilationTask.done();

    if (buildOptions.build.watch) {
      // console.log(Helpers.terminalLine());
      Helpers.info(`

    ${chalk.bold('YOU CAN ATTACH YOUR CODE DEBUGGER NOW')}

    `);
      // console.log(Helpers.terminalLine());
    }
    //#endregion
  }
  //#endregion
}
