//#region imports
import anymatch from 'anymatch';
import {
  IncrementalWatcherOptions,
  incrementalWatcher,
} from 'incremental-compiler/src';
import { walk } from 'lodash-walk-object/src';
import * as semver from 'semver';
import {
  child_process,
  config,
  dotTaonFolder,
  LibTypeEnum,
  taonContainers,
  taonPackageName,
  tnpPackageName,
  UtilsEnv,
  UtilsExecProc,
  UtilsFilesFoldersSync,
  UtilsMdDocs,
  UtilsProjects,
  UtilsTime,
} from 'tnp-core/src';
import { psList, UtilsEtcHosts, UtilsJson, UtilsOs } from 'tnp-core/src';
import {
  chokidar,
  dateformat,
  requiredForDev,
  UtilsProcess,
} from 'tnp-core/src';
import {
  crossPlatformPath,
  path,
  _,
  UtilsProgress,
  chalk,
  os,
  fse,
  CoreModels,
  Utils,
} from 'tnp-core/src';
import { CLI } from 'tnp-core/src';
import { UtilsTerminal } from 'tnp-core/src';
import { FilePathMetaData } from 'tnp-core/src';
import { UtilsCliClassMethod } from 'tnp-core/src';
import { UtilsNetwork } from 'tnp-core/src';
import {
  Helpers,
  BaseGlobalCommandLine,
  UtilsNpm,
  UtilsTypescript,
  HelpersTaon,
  TypeOfMsgPrefixArr,
  BaseNodeModules,
  UtilsGit,
} from 'tnp-helpers/src';
import { BaseCLiWorkerStartMode } from 'tnp-helpers/src';
import {
  Config,
  createGenerator,
  SchemaGenerator,
} from 'ts-json-schema-generator';

import {
  filterChildren,
  oldFiles,
  somethingWasDevelopSinceLastRelease,
} from '../../app-utils';
import { CURRENT_PACKAGE_VERSION } from '../../build-info._auto-generated_';
import {
  containerPrefix,
  globalSpinner,
  keysMap,
  nodeModulesMainProject,
  packageJsonMainProject,
  readmeMdMainProject,
  result_packages_json,
  srcMainProject,
  taonConfigSchema,
  taonJsonMainProject,
  tmpIsomorphicPackagesJson,
  tsconfigForSchemaJson,
} from '../../constants';
import { Models } from '../../models';
import { EnvOptions, ReleaseArtifactTaon, ReleaseType } from '../../options';
import { CloudFlarePorjectsUtils } from '../abstract/cloud-flare-projects/cloud-flare-projects.utils';
import { Project } from '../abstract/project';
import type { TaonProjectResolve } from '../abstract/project-resolve';
//#endregion

export class $Global extends BaseGlobalCommandLine<
  {
    watch?: boolean;
    force?: boolean;
    w?: boolean;
  },
  // @ts-ignore TODO weird inheritance problem
  Project,
  TaonProjectResolve
> {
  public async _() {
    //#region @backendFunc
    Helpers.warn('Command has not been recognized. ');
    process.exit(0);
    // await this.ins.taonProjectsWorker.terminalUI.infoScreen();
    //#endregion
  }

  async hasSudoCommand(): Promise<void> {
    //#region @backendFunc
    const hasSudo = await UtilsOs.commandExistsAsync('sudo');
    console.log(`Your os has sudo: ${hasSudo}`);
    this._exit();
    //#endregion
  }

  async updateDepsFrom() {
    //#region @backendFunc
    await this.project.packageJson.updateDepsFromArgs(this.cwd, this.args);
    if (
      this.project.framework.isCoreProject &&
      this.project.framework.isContainer
    ) {
      this.project.taonJson.updateDepsFromArgs(this.cwd, this.args);
    }
    this._exit();
    //#endregion
  }

  anymatch() {
    //#region @backendFunc
    // const anymatch = require('anymatch');
    // const f = '/home/dfilipiak/projects/npm/taon-dev/taon/tmp-all-assets-linked';
    // const exclude = anymatch([
    //   '/home/dfilipiak/projects/npm/taon-dev/taon/tmp-*/**',
    //   '/home/dfilipiak/projects/npm/taon-dev/taon/tmp-*',
    //   '/home/dfilipiak/projects/npm/taon-dev/taon/tmp-all-assets-linked',
    // ], path.basename(f));
    // Helpers.info(`
    //           exclude folder ${f} : ${exclude}`);
    // this._exit();
    //#endregion
  }

  //#region add etc hosts entry
  @UtilsCliClassMethod.decoratorMethod('addEtcHostsEntry')
  addEtcHostsEntry(): void {
    //#region @backendFunc
    const [ip, domain, comment] = this.args || [];
    UtilsNetwork.setEtcHost(domain, ip, comment);
    Helpers.info(
      `Added entry: ${chalk.bold(`${ip} ${domain}`)} to ${UtilsEtcHosts.getPath()} `,
    );
    this._exit();
    //#endregion
  }
  //#endregion

  //#region simulate domain
  simulateDomain(): Promise<void> {
    //#region @backendFunc
    if (this.project?.framework?.isStandaloneProject) {
      const domain =
        this.project.environmentConfig.getEnvMain()?.website?.domain;
      if (domain) {
        this.args = [domain, ...this.args];
        return super.simulateDomain();
      }
    }
    super.simulateDomain();
    //#endregion
  }
  //#endregion

  //#region detect packages
  async detectPackages() {
    //#region @backendFunc

    let packages = [];
    UtilsTime.mesureExecutionTimeSync(
      'Isomorphic packages.. detecting..',
      () => {
        packages = this.project.nodeModules.getIsomorphicPackagesNames();
      },
    );
    console.log(`Found ${packages.length} packages. ${packages.join(',')}`);

    // this.project.removeFile(tmpIsomorphicPackagesJson);
    // await this.project.packagesRecognition.start('detecting packages');
    // console.log(this.project.framework.a)
    this._exit();
    //#endregion
  }
  //#endregion

  //#region kill process on port
  async killonport() {
    //#region @backendFunc
    const port = parseInt(this.firstArg);
    await UtilsProcess.killProcessOnPort(port);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region kill process on port
  async killonportparent() {
    //#region @backendFunc
    const port = parseInt(this.firstArg);
    await UtilsProcess.killProcessOnPort(port, true);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region kill all node processes
  killAllNode() {
    //#region @backendFunc
    HelpersTaon.killAllNode();
    this._exit();
    //#endregion
  }
  //#endregion

  //#region kill all java
  async killAllJava() {
    //#region @backendFunc
    debugger;
    Helpers.info('Killing all java processes...');
    await UtilsProcess.killAllJava();
    Helpers.info('DONE KILL ALL JAVA PROCESSES');
    this._exit();
    //#endregion
  }
  //#endregion

  //#region fork
  async fork() {
    //#region @backendFunc
    Helpers.error(`Not implemented yet`, false, true);
    return; // TODO
    const argv = this.args;
    const githubUrl = _.first(argv);
    let projectName = _.last(githubUrl.replace('.git', '').split('/'));
    if (argv.length > 1) {
      projectName = argv[1];
    }
    Helpers.info(`Forking ${githubUrl} with name ${projectName}`);
    await this.project.git.clone(githubUrl, projectName);
    let newProj = this.ins.From(
      path.join(this.project.location, projectName),
    ) as Project;
    HelpersTaon.setValueToJSON(
      path.join(newProj.location, packageJsonMainProject),
      'name',
      projectName,
    );
    HelpersTaon.setValueToJSON(
      path.join(newProj.location, packageJsonMainProject),
      'version',
      '0.0.0',
    );

    Helpers.writeFile(
      newProj.pathFor(readmeMdMainProject),
      `
  # ${projectName}

  based on ${githubUrl}

    `,
    );
    Helpers.run(`${await this.ins.editor()} ${newProj.location}`).sync();
    Helpers.info(`Done`);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region watcher linux
  watchers() {
    //#region @backendFunc
    if (process.platform === 'darwin' || process.platform === 'win32') {
      Helpers.error(`Watchers command is only for linux`, false, true);
    }
    Helpers.run(
      `find /proc/*/fd -user "$USER" -lname anon_inode:inotify -printf '%hinfo/%f\n' 2>/dev/null | xargs cat | grep -c '^inotify'`,
    ).sync();
    this._exit();
    //#endregion
  }
  //#endregion

  //#region code instal ext
  async code() {
    //#region @backendFunc
    this.project.run(`${await this.ins.editor()} .`).sync();
    this._exit();
    //#endregion
  }
  //#endregion

  //#region fix dts type for
  fixDtsTypes() {
    this.project.quickFixes.fixDtsTypesForContainer();
    this._exit();
  }
  //#endregion

  //#region proper watcher test
  async PROPERWATCHERTEST(engine: string) {
    //#region @backendFunc
    // const proj = this.project as Project;
    const cwd = this.cwd;
    const watchLocation = crossPlatformPath([cwd, srcMainProject]);
    const symlinkCatalog = crossPlatformPath([cwd, 'symlinkCatalog']);
    const symlinkCatalogInWatch = crossPlatformPath([watchLocation, 'symlink']);
    const symlinkCatalogFile = crossPlatformPath([
      cwd,
      'symlinkCatalog',
      'aaa.txt',
    ]);
    const options: IncrementalWatcherOptions = {
      name: `[taon]  properwatchtest (testing only)`,
      // ignoreInitial: true,
      followSymlinks: false,
    };

    Helpers.remove(watchLocation);
    Helpers.remove(symlinkCatalog);
    Helpers.writeFile(symlinkCatalogFile, 'hello aaa');
    Helpers.writeFile(
      crossPlatformPath([watchLocation, 'a1', 'aa']),
      'asdasdasdhello aaa',
    );
    Helpers.writeFile(
      crossPlatformPath([watchLocation, 'a2', 'ccc']),
      'heasdasdllo asdasd',
    );
    Helpers.createSymLink(symlinkCatalog, symlinkCatalogInWatch);

    incrementalWatcher([watchLocation], { ...options, engine: 'chokidar' }).on(
      'all',
      (a, b) => {
        console.log('CHOKIDAR', a, b);
      },
    );

    incrementalWatcher([watchLocation], {
      ...options,
      engine: '@parcel/watcher',
    }).on('all', (a, b) => {
      console.log('PARCEL', a, b);
    });

    //#endregion
  }
  //#endregion

  //#region add import src
  /**
   * @deprecated
   */
  ADD_IMPORT_SRC() {
    //#region @backendFunc
    const project = this.project as Project;

    const regexEndGlobal = /from\s+(\'|\").+(\'|\")/g;
    const regexEndNormal = /from\s+(\'|\").+(\'|\")/;
    const singleLineImportNormal = /import\((\'|\"|\`).+(\'|\"|\`)\)/;
    const singleLineImportGlobal = /import\((\'|\"|\`).+(\'|\"|\`)\)/g;
    const singleLineRequireNormal = /require\((\'|\"|\`).+(\'|\"|\`)\)/;
    const singleLineRequireGlobal = /require\((\'|\"|\`).+(\'|\"|\`)\)/g;
    const srcEnd = /\/src(\'|\"|\`)/;
    const betweenApos = /(\'|\"|\`).+(\'|\"|\`)/g;

    const commentMultilieStart = /^\/\*/;
    const commentSingleLineStart = /^\/\//;

    const processAddSrcAtEnd = (
      regexEnd: RegExp,
      line: string,
      packages: string[],
      matchType: 'from_import_export' | 'imports' | 'require',
    ): string => {
      const matches = line.match(regexEnd);
      const firstMatch = _.first(matches) as string;
      const importMatch = (
        _.first(firstMatch.match(betweenApos)) as string
      ).replace(/(\'|\"|\`)/g, '');
      const isOrg = importMatch.startsWith('@');
      const packageName = importMatch
        .split('/')
        .slice(0, isOrg ? 2 : 1)
        .join('/');
      if (packages.includes(packageName) && !srcEnd.test(firstMatch)) {
        let clean: string;
        if (matchType === 'require' || matchType === 'imports') {
          const endCharacters = firstMatch.slice(-2);
          clean =
            firstMatch.slice(0, firstMatch.length - 2) + '/src' + endCharacters;
        } else {
          let endCharacters = firstMatch.slice(-1);
          clean =
            firstMatch.slice(0, firstMatch.length - 1) + '/src' + endCharacters;
        }

        return line.replace(firstMatch, clean);
      }
      return line;
    };

    const changeImport = (content: string, packages: string[]) => {
      return (
        content
          .split(/\r?\n/)
          .map((line, index) => {
            const trimedLine = line.trimStart();
            if (
              commentMultilieStart.test(trimedLine) ||
              commentSingleLineStart.test(trimedLine)
            ) {
              return line;
            }
            if (regexEndNormal.test(line)) {
              return processAddSrcAtEnd(
                regexEndGlobal,
                line,
                packages,
                'from_import_export',
              );
            }
            if (singleLineImportNormal.test(line)) {
              return processAddSrcAtEnd(
                singleLineImportGlobal,
                line,
                packages,
                'imports',
              );
            }
            if (singleLineImportNormal.test(line)) {
              return processAddSrcAtEnd(
                singleLineRequireGlobal,
                line,
                packages,
                'require',
              );
            }
            return line;
          })
          .join('\n') + '\n'
      );
    };

    const addImportSrc = (proj: Project) => {
      const pacakges = [
        ...proj.packagesRecognition.allIsomorphicPackagesFromMemory,
      ];
      // console.log(pacakges)

      const files = Helpers.filesFrom(proj.pathFor('src'), true).filter(f =>
        f.endsWith('.ts'),
      );

      for (const file of files) {
        const originalContent = Helpers.readFile(file);
        const changed = changeImport(originalContent, pacakges);
        if (
          originalContent &&
          changed &&
          originalContent?.trim().replace(/\s/g, '') !==
            changed?.trim().replace(/\s/g, '')
        ) {
          Helpers.writeFile(file, changed);
        }
      }
    };

    if (project.framework.isStandaloneProject) {
      addImportSrc(project);
    } else if (project.framework.isContainer) {
      for (const child of project.children) {
        addImportSrc(child);
      }
    }

    this._exit();
    //#endregion
  }
  //#endregion

  //#region move js to ts
  $MOVE_JS_TO_TS(args) {
    //#region @backendFunc
    Helpers.filesFrom(crossPlatformPath([this.cwd, args]), true).forEach(f => {
      if (path.extname(f) === '.js') {
        HelpersTaon.move(
          f,
          crossPlatformPath([
            path.dirname(f),
            path.basename(f).replace('.js', '.ts'),
          ]),
        );
      }
    });
    Helpers.info('DONE');
    this._exit();
    //#endregion
  }
  //#endregion

  //#region show messages
  ASYNC_PROC = async args => {
    //#region @backendFunc

    let p = Helpers.run(`${config.frameworkName} show:loop ${args}`, {
      output: false,
      cwd: this.cwd,
    }).async();
    p.stdout.on('data', chunk => {
      console.log('prod:' + chunk);
    });
    p.on('exit', c => {
      console.log('process exited with code: ' + c);
      this._exit();
    });
    //#endregion
  };

  SYNC_PROC = async args => {
    //#region @backendFunc

    try {
      let p = Helpers.run(`${config.frameworkName} show:loop ${args}`, {
        output: false,
        cwd: this.cwd,
      }).sync();
      this._exit();
    } catch (err) {
      console.log('Erroroejk');
      this._exit(1);
    }
    //#endregion
  };

  async SHOW_RANDOM_HAMSTERS() {
    //#region @backendFunc
    while (true) {
      const arr = ['Pluszla', 'Łapczuch', 'Misia', 'Chrupka'];
      console.log(arr[HelpersTaon.randomInteger(0, arr.length - 1)]);
      await Utils.wait(1);
    }
    //#endregion
  }

  @UtilsCliClassMethod.decoratorMethod('showRandomHamstersTypes')
  async showRandomHamstersTypes(): Promise<void> {
    //#region @backendFunc
    while (true) {
      const arr = [
        chalk.red('djungarian'),
        chalk.magenta('syrian golden'),
        chalk.bold('syrian teddy bear'),
        chalk.red('dwarf roborowski'),
        chalk.underline('dwarf russian'),
        'dwarf winter white',
        'chinese hamster',
      ];
      console.log(arr[HelpersTaon.randomInteger(0, arr.length - 1)]);
      await Utils.wait(1);
    }
    //#endregion
  }

  SHOW_LOOP_MESSAGES(args) {
    //#region @backendFunc
    console.log(`

    platform: ${process.platform}
    terminal: ${UtilsProcess.getBashOrShellName()}

    `);

    console.log('process pid', process.pid);
    console.log('process ppid', process.ppid);
    // process.on('SIGTERM', () => {
    //   this._exit()
    // })
    this._SHOW_LOOP_MESSAGES();
    //#endregion
  }

  async newTermMessages() {
    //#region @backendFunc
    UtilsProcess.startInNewTerminalWindow(`tnp showloopmessages 10`);
    this._exit();
    //#endregion
  }

  _SHOW_LOOP(c = 0 as any, maximum = Infinity, errExit = false) {
    //#region @backendFunc
    if (_.isString(c)) {
      var { max = Infinity, err = false } = require('minimist')(c.split(' '));
      maximum = max;
      errExit = err;
      // console.log('max',max)
      // console.log('err',err)
      c = 0;
    }
    if (c === maximum) {
      this._exit(errExit ? 1 : 0);
    }
    console.log(`counter: ${c}`);
    setTimeout(() => {
      this._SHOW_LOOP(++c, maximum, errExit);
    }, 1000);
    //#endregion
  }

  _SHOW_LOOP_MESSAGES(
    c = 0 as any,
    maximum = Infinity,
    errExit = false,
    throwErr = false,
  ) {
    //#region @backendFunc
    if (_.isString(c)) {
      const obj = require('minimist')(c.split(' '));
      var { max = Infinity, err = false } = obj;
      maximum = _.isNumber(max) ? max : Infinity;
      errExit = err;
      throwErr = obj.throw;
      // console.log('max',max)
      // console.log('err',err)
      c = 0;
    }
    if (c === maximum) {
      if (throwErr) {
        throw new Error('Custom error!');
      }
      if (errExit) {
        this._exit(1);
      }
      this._exit();
    }
    console.log(`counter: ${c}`);
    UtilsProgress.emitProgress({ message: `counter: ${c}`, value: c * 7 });
    setTimeout(() => {
      this._SHOW_LOOP_MESSAGES(++c, maximum, errExit, throwErr);
    }, 2000);
    //#endregion
  }
  //#endregion

  //#region dedupe

  dedupecore() {
    //#region @backendFunc
    const coreProject = Project.ins.by(LibTypeEnum.CONTAINER) as Project;
    coreProject.nodeModules.dedupe(
      this.args.join(' ').trim() === '' ? void 0 : this.args,
    );
    this._exit();
    //#endregion
  }

  dedupecorefake() {
    //#region @backendFunc
    const coreProject = Project.ins.by(LibTypeEnum.CONTAINER) as Project;
    coreProject.nodeModules.dedupe(
      this.args.join(' ').trim() === '' ? void 0 : this.args,
      true,
    );
    this._exit();
    //#endregion
  }

  DEDUPE() {
    //#region @backendFunc
    this.project.nodeModules.dedupe(
      this.args.join(' ').trim() === '' ? void 0 : this.args,
    );
    this._exit();
    //#endregion
  }

  DEDUPE_FAKE() {
    //#region @backendFunc
    this.project.nodeModules.dedupe(
      this.args.join(' ').trim() === '' ? void 0 : this.args,
      true,
    );
    this._exit();
    //#endregion
  }

  DEDUPE_COUNT() {
    //#region @backendFunc
    this.project.nodeModules.dedupeCount(this.args);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region deps

  /**
   * generate deps json
   */
  DEPS_JSON() {
    //#region @backendFunc
    const node_moduels = crossPlatformPath([this.cwd, nodeModulesMainProject]);
    const result = {};
    Helpers.foldersFrom(node_moduels)
      .filter(f => path.basename(f) !== '.bin')
      .forEach(f => {
        const packageName = path.basename(f);
        if (packageName.startsWith('@')) {
          const orgPackageRootName = packageName;
          Helpers.foldersFrom(f).forEach(f2 => {
            try {
              result[`${orgPackageRootName}/${path.basename(f2)}`] =
                HelpersTaon.readValueFromJson(
                  path.join(f2, packageJsonMainProject),
                  'version',
                  '',
                );
            } catch (error) {}
          });
        } else {
          try {
            result[packageName] = HelpersTaon.readValueFromJson(
              path.join(f, packageJsonMainProject),
              'version',
              '',
            );
          } catch (error) {}
        }
      });
    Helpers.writeJson(path.join(this.cwd, result_packages_json), result);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region reinstall
  async reinstall() {
    //#region @backendFunc
    Helpers.taskStarted(`Reinstalling ${this.project.genericName}...`);
    if (!this.project) {
      Helpers.error(`Project not found in ${this.cwd}`, true, false);
      this._exit();
    }
    await this.project?.nodeModules?.reinstall();
    Helpers.info(`Done reinstalling ${this.project.genericName}`);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region reinstall core containers
  @UtilsCliClassMethod.decoratorMethod('reinstallCoreContainers')
  async reinstallCoreContainers(): Promise<void> {
    //#region @backendFunc
    const toReinstallCoreContainers = crossPlatformPath([
      Project.ins.by(LibTypeEnum.CONTAINER).location,
      '..',
    ]);

    const ommitedVersion = ['v20'] as CoreModels.FrameworkVersion[];
    const foldersAbsPaths = Helpers.foldersFrom(toReinstallCoreContainers, {
      recursive: false,
    })
      .filter(f => path.basename(f).startsWith(LibTypeEnum.CONTAINER))
      .filter(f => {
        const project = this.ins.From(f) as Project;
        return (
          project &&
          project.framework.frameworkVersionAtLeast(
            `v${_.first(CURRENT_PACKAGE_VERSION.split('.'))}` as any,
          ) &&
          !ommitedVersion.includes(project.framework.frameworkVersion)
        );
      });

    const projectsFoldersAbsPaths =
      foldersAbsPaths.length === 1
        ? foldersAbsPaths
        : await UtilsTerminal.multiselect({
            question: `Select core containers to reinstall`,
            choices: foldersAbsPaths.map(absFolderPath => {
              return {
                name: path.basename(absFolderPath),
                value: absFolderPath,
              };
            }),
          });

    for (let index = 0; index < projectsFoldersAbsPaths.length; index++) {
      const project = this.ins.From(projectsFoldersAbsPaths[index]) as Project;
      await project.nodeModules.reinstall({
        onnxruntimeNodeInstallCudaSkip: true,
      });
    }
    Helpers.info(`Done reinstalling core containers`);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region file info
  FILEINFO = args => {
    //#region @backendFunc
    console.log(
      HelpersTaon.getMostRecentFilesNames(crossPlatformPath(this.cwd)),
    );

    this._exit();
    //#endregion
  };
  //#endregion

  //#region versions
  VERSIONS() {
    //#region @backendFunc
    const children = this.project.children;

    for (let index = 0; index < children.length; index++) {
      const child = children[index] as Project;
      Helpers.info(`v${child.packageJson.version}\t - ${child.genericName}`);
    }

    this._exit();
    //#endregion
  }
  //#endregion

  //#region path
  path() {
    //#region @backendFunc
    console.log(this.ins.Tnp.location);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region env
  ENV_CHECK(args) {
    //#region @backendFunc
    HelpersTaon.checkEnvironment();
    this._exit();
    //#endregion
  }

  @UtilsCliClassMethod.decoratorMethod('ENV_INSTALL')
  ENV_INSTALL() {
    //#region @backendFunc
    CLI.installEnvironment(requiredForDev);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region throw error
  THROW_ERR() {
    //#region @backendFunc
    Helpers.error(`Erororoororo here`, false, true);
    //#endregion
  }
  //#endregion

  //#region brew
  BREW(args) {
    //#region @backendFunc
    const isM1MacOS = os.cpus()[0].model.includes('Apple M1');
    if (process.platform === 'darwin') {
      if (isM1MacOS) {
        Helpers.run(`arch -x86_64 brew ${args}`).sync();
      } else {
        Helpers.run(`brew ${args}`).sync();
      }
    }
    this._exit();
    //#endregion
  }
  //#endregion

  //#region ps info
  async PSINFO(args: string) {
    //#region @backendFunc
    const pid = Number(args);

    let ps: Models.PsListInfo[] = await psList();

    let psinfo = ps.find(p => p.pid == pid);
    if (!psinfo) {
      Helpers.error(`No process found with pid: ${args}`, false, true);
    }
    console.log(psinfo);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region sync core repositories

  get absPathToLocalTaonContainers(): string | undefined {
    //#region @backendFunc
    if (!this.project) {
      return;
    }
    const localTaonRepoPath = crossPlatformPath([
      this.project.location,
      `../${taonContainers}`,
    ]);
    return localTaonRepoPath;
    //#endregion
  }

  async TNP_SYNC() {
    //#region @backendFunc
    Helpers.error(`Not suported anymore`, false, true);
    this._exit();
    const currentFrameworkVersion = this.project.taonJson.frameworkVersion;
    const pathToTaonContainerNodeModules = crossPlatformPath([
      UtilsOs.getRealHomeDir(),
      dotTaonFolder,
      taonContainers,
      `${containerPrefix}${currentFrameworkVersion}`,
      nodeModulesMainProject,
    ]);
    Helpers.taskStarted(`Syncing node_modules from taon container to tnp...`);

    //#region copy from .taon to tnp
    await HelpersTaon.copyFolderOsNative(
      pathToTaonContainerNodeModules,
      this.project.nodeModules.path,
      { removeDestination: true },
    );
    HelpersTaon.copyFile(
      crossPlatformPath([
        pathToTaonContainerNodeModules,
        `../${tmpIsomorphicPackagesJson}`,
      ]),
      this.project.pathFor(tmpIsomorphicPackagesJson),
    );
    //#endregion

    Helpers.taskDone(`Done syncing node_modules from container to tnp...`);
    Helpers.taskStarted(
      `Syncing node_modules from tnp to ../taon-container...`,
    );

    //#region copy from tnp to ../taon
    await HelpersTaon.copyFolderOsNative(
      this.project.nodeModules.path,
      crossPlatformPath(
        `${this.absPathToLocalTaonContainers}/${containerPrefix}${currentFrameworkVersion}/${nodeModulesMainProject}`,
      ),
      { removeDestination: true },
    );

    HelpersTaon.copyFile(
      this.project.pathFor(tmpIsomorphicPackagesJson),
      crossPlatformPath(
        `${this.absPathToLocalTaonContainers}/${containerPrefix}${currentFrameworkVersion}/${tmpIsomorphicPackagesJson}`,
      ),
    );

    //#endregion

    Helpers.taskDone(
      `Done syncing node_modules from tnp to ../${taonContainers} ...`,
    );
    this._exit();
    //#endregion
  }

  async SYNC() {
    //#region @backendFunc
    if (config.frameworkName === tnpPackageName) {
      Helpers.error(`This method is only for taon cli.`, false, true);
    }
    // const isInsideTnpAndTaonDev =
    //   this.project?.name === 'tnp' &&
    //   this.project?.parent.name === 'taon-dev' &&
    //   Helpers.exists(this.absPathToLocalTaonContainers);

    // if (isInsideTnpAndTaonDev) {
    //   Helpers.info(`

    //     You are inside taon-dev/tnp project.

    //     `);
    // }

    // const updateTnpAndLocalTona =
    //   isInsideTnpAndTaonDev &&
    //   (await UtilsTerminal.confirm({
    //     message: `Would you like to update tnp and ../${taonContainers} (after sync command) ?`,
    //     defaultValue: true,
    //   }));

    this.ins.sync({ syncFromCommand: true });
    // if (updateTnpAndLocalTona) {
    //   await this.TNP_SYNC();
    // }
    this._exit();
    //#endregion
  }
  //#endregion

  //#region clear
  async CLEAN() {
    //#region @backendFunc
    await this.project.artifactsManager.clear(
      EnvOptions.from(this.params as any),
    );
    this._exit();
    //#endregion
  }

  CLEAR() {
    //#region @backendFunc
    this.CLEAN();
    //#endregion
  }

  CL() {
    //#region @backendFunc
    this.CLEAN();
    //#endregion
  }
  //#endregion

  //#region show git in progress
  inprogress() {
    //#region @backendFunc
    Helpers.info(`
    In progress
${this.project.children
  .filter(f =>
    f.git
      .lastCommitMessage()
      .startsWith(UtilsGit.getACTION_MSG_RESET_GIT_HARD_COMMIT()),
  )
  .map((c, index) => `${index + 1}. ${c.genericName}`)}

    `);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region update deps for core container

  async depsupdate(): Promise<void> {
    await this.updatedeps();
  }

  async updatedeps(): Promise<void> {
    //#region @backendFunc
    if (!this.project || !this.project.framework.isCoreProject) {
      if (this.project && this.project.typeIs(LibTypeEnum.ISOMORPHIC_LIB)) {
        // await this.project.init(
        //   EnvOptions.from({
        //     purpose: 'updating isomorphic-lib external deps',
        //   }),
        // );
        this.project.taonJson.detectAndUpdateNpmExternalDependencies();
        this.project.taonJson.detectAndUpdateIsomorphicExternalDependencies();
        UtilsTypescript.formatFile(this.project.taonJson.path);
      } else {
        Helpers.error(
          `This command can be used only inside:` +
            `\n- core container projects` +
            `\n-isomorphic-lib projects`,
          false,
          true,
        );
      }
      this._exit();
    }
    await this.project.taonJson.updateDependenciesFromNpm({
      onlyPackageNames: this.args,
    });
    this._exit();
    //#endregion
  }
  //#endregion

  //#region compare containers
  compareContainers() {
    //#region @backendFunc
    Helpers.clearConsole();
    const [c1ver, c2ver] = this.args;
    const c1 = this.ins.by(
      LibTypeEnum.CONTAINER,
      `v${c1ver.replace('v', '')}` as any,
    );
    const c2 = this.ins.by(
      LibTypeEnum.CONTAINER,
      `v${c2ver.replace('v', '')}` as any,
    );
    const c1Deps = c1.packageJson.allDependencies;
    const c2Deps = c2.packageJson.allDependencies;
    const displayCompare = (
      depName: string,
      c1depVer: string,
      c2depVer: string,
    ) => {
      // console.log(`Comparing ${depName} ${c1depVer} => ${c2depVer}`);
      c1depVer = UtilsNpm.fixMajorVerNumber(c1depVer);
      c2depVer = UtilsNpm.fixMajorVerNumber(c2depVer);

      if ([c1depVer, c2depVer].includes('latest')) {
        console.log(`${chalk.gray(depName)}@(${c1depVer} => ${c2depVer})\t`);
      } else if (c2depVer && c1depVer) {
        if (semver.lt(c2depVer, c1depVer)) {
          console.log(`${chalk.red(depName)}@(${c1depVer} => ${c2depVer})\t`);
        } else if (semver.gte(c2depVer, c1depVer)) {
          console.log(`${chalk.gray(depName)}@(${c1depVer} => ${c2depVer})\t`);
        }
      } else {
        console.log(`${chalk.bold(depName)}@(${c1depVer} => ${c2depVer})\t`);
      }
    };
    const allDepsKeys = Object.keys(c1Deps).concat(Object.keys(c2Deps));
    for (const packageName of allDepsKeys) {
      displayCompare(
        packageName,
        UtilsNpm.clearVersion(c1Deps[packageName], { removePrefixes: true }),
        UtilsNpm.clearVersion(c2Deps[packageName], { removePrefixes: true }),
      );
    }
    this._exit();
    //#endregion
  }
  //#endregion

  //#region cjs compile for esm only
  async cjscompile() {
    //#region @backend
    await this.project.framework.fixMissingCjsVersions();
    this._exit();
    //#endregion
  }

  async esmcompile() {
    //#region @backend
    await this.project.framework.fixMissingEsmVersions();
    this._exit();
    //#endregion
  }

  async compileToCjs() {
    //#region @backend
    await this.project.framework.fixMissingCjsVersionsFor(
      this.args.map(c => {
        return { packageName: c };
      }),
    );
    this._exit();
    //#endregion
  }

  async compileToEsm() {
    //#region @backend
    await this.project.framework.fixMissingEsmVersionsFor(
      this.args.map(c => {
        return { packageName: c };
      }),
    );
    this._exit();
    //#endregion
  }
  //#endregion

  //#region not for npm / get trusted
  //#region @notForNpm
  getJsonCAttrs() {
    //#region @backendFunc
    console.log(`Scannign for args in jsonc files...`);
    const jsoncContent = this.project.readFile(taonJsonMainProject);
    walk.Object(Helpers.parse(jsoncContent, true), (value, jsonPath) => {
      if (!this.firstArg || jsonPath.includes(this.firstArg)) {
        // console.log('PATH: ' + jsonPath);
        const attrs = UtilsJson.getAtrributiesFromJsonWithComments(
          jsonPath,
          jsoncContent,
        );

        console.log(
          `${attrs.length > 0 ? chalk.bold('DETECTED') : 'DETECTED'} ` +
            `(${attrs.length} tags): ${attrs.length > 0 ? chalk.bold(jsonPath) : jsonPath}`,
          attrs
            .map(c =>
              chalk.red.underline(
                c.name + (c.value ? '=' + chalk.bold(c.value) : ''),
              ),
            )
            .join(', '),
        );
      }
    });
    this._exit();
    //#endregion
  }
  //#endregion
  //#endregion

  //#region not for npm / tnp fix taon json
  //#region @notForNpm
  async taonJsonAddAutoElement() {
    //#region @backendFunc
    for (const child of this.project.children) {
      child.taonJson.autoReleaseConfigAllowedItems = [
        {
          artifactName: ReleaseArtifactTaon.NPM_LIB_PKG_AND_CLI_TOOL,
          taskName: 'npm library build',
        },
        {
          artifactName: ReleaseArtifactTaon.ANGULAR_NODE_APP,
          envName: UtilsEnv.EnvironmentName.DEV,
          taskName: 'localhost-manual-dev-release',
          releaseType: ReleaseType.MANUAL_TAON,
          taonInstanceIp: '127.0.0.1',
        },
      ];
    }
    this._exit();
    //#endregion
  }
  //#endregion
  //#endregion

  //#region start taon projects worker
  @UtilsCliClassMethod.decoratorMethod('startCliServiceTaonProjectsWorker')
  async startCliServiceTaonProjectsWorker() {
    //#region @backendFunc
    await this.ins.taonProjectsWorker.cliStartProcedure({
      methodOptions: {
        cliParams: {
          ...this.params,
          mode: BaseCLiWorkerStartMode.IN_CURRENT_PROCESS,
        },
        calledFrom: 'cli-GLobal',
      },
    });
    //#endregion
  }
  //#endregion

  //#region json schema docs watcher
  async recreateDocsConfigJsonSchema(): Promise<void> {
    //#region @backendFunc
    return;
    // await this.project.init(
    //   EnvOptions.from({
    //     purpose: 'initing before json schema docs watch',
    //   }),
    // );
    // if (this.project.name !== 'tnp') {
    //   Helpers.error(`This command is only for tnp project`, false, true);
    // }
    // const fileToWatchRelative = 'src/lib/models.ts';
    // const fileToWatch = this.project.pathFor(fileToWatchRelative);

    // const recreate = async () => {
    //   const schema = await this._createJsonSchemaFrom({
    //     nameOfTypeOrInterface: 'Models.DocsConfig',
    //     project: this.project,
    //     relativePathToTsFile: fileToWatch,
    //   });
    //   Helpers.writeFile(
    //     this.project.artifactsManager.artifact.docsWebapp.mkddocs
    //       .docsConfigSchemaPath,
    //     schema,
    //   );
    //   Helpers.info(
    //     `DocsConfig schema updated ${dateformat(new Date(), 'dd-mm-yyyy HH:MM:ss')}`,
    //   );
    // };

    // const debounceRecreate = _.debounce(recreate, 100);
    // Helpers.taskStarted('Recreating... src/lib/models.ts');
    // await recreate();
    // Helpers.taskDone('Recreation done src/lib/models.ts');
    // Helpers.taskStarted('Watching for changes in src/lib/models.ts');
    // if (this.params.watch || this.params.w) {
    //   chokidar.watch(fileToWatch).on('change', () => {
    //     debounceRecreate();
    //   });
    // } else {
    //   await recreate();
    //   this._exit();
    // }
    //#endregion
  }
  //#endregion

  //#region json schema taon watch
  async recreateTaonJsonSchema(): Promise<void> {
    //#region @backendFunc
    // await this.project.init(
    //   EnvOptions.from({
    //     purpose: 'initing before json schema docs watch',
    //   }),
    // );
    if (this.project.name !== 'tnp') {
      Helpers.error(`This command is only for tnp project`, false, true);
    }
    const fileToWatchRelative = 'src/lib/models.ts';
    const fileToWatch = this.project.pathFor(fileToWatchRelative);

    const recreate = async () => {
      await (async () => {
        const projectsOfInterestStandalone = [
          this.project.framework.coreProject,
          this.project.ins.From(
            this.project.framework.tnpCoreContainer.pathFor(
              `isomorphic-lib-${this.project.framework.frameworkVersion}`,
            ),
          ),
          this.project,
        ];

        const schemaCombined = await this._createJsonSchemaFrom({
          nameOfTypeOrInterface: 'Models.TaonJsonCombined',
          project: this.project,
          relativePathToTsFile: fileToWatch,
        });
        for (const proj of projectsOfInterestStandalone) {
          proj.vsCodeHelpers.recreateJsonSchemaForTaon();
          UtilsFilesFoldersSync.writeFile(
            proj.pathFor(taonConfigSchema),
            schemaCombined,
          );
        }
      })();

      Helpers.info(
        `TaonConfig schema updated ${dateformat(new Date(), 'dd-mm-yyyy HH:MM:ss')}`,
      );
    };

    const debounceRecreate = _.debounce(recreate, 100);
    Helpers.taskStarted('Recreating... src/lib/models.ts');
    await recreate();
    Helpers.taskDone('Recreation done src/lib/models.ts');
    if (this.params.watch || this.params.w) {
      Helpers.taskStarted('Watching for changes in src/lib/models.ts');
      chokidar.watch(fileToWatch).on('change', () => {
        debounceRecreate();
      });
    } else {
      await recreate();
      this._exit();
    }
    //#endregion
  }

  jsonSchema() {
    //#region @backendFunc
    return this.schemaJson();
    //#endregion
  }

  async _createJsonSchemaFrom(options: Models.CreateJsonSchemaOptions) {
    //#region @backendFunc
    const { project, relativePathToTsFile, nameOfTypeOrInterface } = options;

    // Create the config for ts-json-schema-generator
    const config = {
      path: relativePathToTsFile, // Path to the TypeScript file
      tsconfig: project.pathFor(tsconfigForSchemaJson), // Path to the tsconfig.json file
      type: nameOfTypeOrInterface, // Type or interface name
      skipTypeCheck: true, // Optional: Skip type checking
    } as Config;

    try {
      // Create the schema generator using the config
      const generator: SchemaGenerator = createGenerator(config);

      // Generate the schema
      const schema = generator.createSchema(config.type);

      // Convert the schema object to JSON string
      const schemaJson = JSON.stringify(schema, null, 2);

      return schemaJson;
    } catch (error) {
      const diagnostics = UtilsTypescript.parseTsDiagnostic(
        error.diagnostic ?? error,
      );

      for (const d of diagnostics) {
        if (d.file) {
          console.error(
            `[TS ${d.category}] (${d.code})`,
            `${d.file}:${d.line}:${d.character}`,
            '\n' + d.message,
          );
        } else {
          console.error(`[TS ${d.category}] (${d.code})`, d.message);
        }
      }
    }

    return {};
    //#endregion
  }

  schemaJson() {
    //#region @backendFunc
    console.log(
      this._createJsonSchemaFrom({
        project: this.project,
        relativePathToTsFile: this.firstArg,
        nameOfTypeOrInterface: this.lastArg,
      }),
    );
    this._exit();
    //#endregion
  }
  //#endregion

  //#region ts testing functions
  public async ts() {
    //#region @backendFunc
    Helpers.clearConsole();
    await UtilsTerminal.selectActionAndExecute({
      recognizeImportExportRequire: {
        name: 'Recognize import/export/require',
        action: async () => {
          const files = Helpers.getFilesFrom([this.cwd, srcMainProject], {
            followSymlinks: false,
            recursive: true,
          });
          const selectedFileAbsPath = await UtilsTerminal.select({
            question: 'Select file to recognize imports/exports/requires',
            choices: files.map(f => {
              return {
                name: f,
                value: f,
              };
            }),
          });

          const importsExports = UtilsTypescript.recognizeImportsFromFile(
            Helpers.readFile(selectedFileAbsPath),
          ).map(i => {
            return `(${i.type}) ${chalk.bold(i.cleanEmbeddedPathToFile)}`;
          });
          console.log(importsExports.join('\n '));
        },
      },
    });
    this._exit();
    //#endregion
  }
  //#endregion

  //#region update core container deps
  async coreContainerDepsUpdate() {
    //#region @backendFunc
    if (
      this.project.name !== 'taon' &&
      this.project?.parent?.typeIsNot(LibTypeEnum.CONTAINER)
    ) {
      Helpers.error(
        `This command is only for taon project in taon-dev container`,
        false,
        true,
      );
    }
    const containerCore = this.project.framework.coreContainer;
    for (const child of this.project.parent.children.filter(
      f => f.framework.isStandaloneProject,
    )) {
      Helpers.info(`Updating ${child.name} version from npm...`);
      const foundVer = await child.npmHelpers.getPackageVersionFromNpmRegistry(
        child.nameForNpmPackage,
      );
      console.info(`Found version: ${foundVer} for ${child.nameForNpmPackage}`);
      containerCore.taonJson.overridePackageJsonManager.updateDependency({
        packageName: child.nameForNpmPackage,
        version: `~${foundVer}`,
      });
    }
    Helpers.info(`Container deps updated`);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region wrapper for ng
  ng() {
    //#region @backendFunc
    // check if for example v18 in args
    const latest = 'latest';
    const version = this.args.find(arg => arg.startsWith('v')) || latest;
    let argsWithParams = this.argsWithParams;
    if (version !== latest) {
      this.args = this.args.filter(arg => !arg.startsWith('v'));
      argsWithParams = this.argsWithParams.replace(version, '');
    }
    Helpers.run(
      `npx -p @angular/cli@${version.replace('v', '').replace('@', '')} ng ${argsWithParams}`,
      {
        output: true,
        silence: false,
      },
    ).sync();
    this._exit();
    //#endregion
  }
  //#endregion

  //#region are linked node_modules
  isLinkNodeModules() {
    //#region @backendFunc
    console.log(this.project.nodeModules.isLink);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region link node_modules from core container
  linkNodeModulesFromCoreContainer() {
    //#region @backendFunc
    const coreContainer = this.project.ins.by(
      LibTypeEnum.CONTAINER,
      this.firstArg as any,
    );
    if (!coreContainer) {
      Helpers.error(
        `Please specify proper container version in argument`,
        false,
        true,
      );
    }
    this.project.nodeModules.unlinkNodeModulesWhenLinked();
    coreContainer.nodeModules.linkToProject(this.project as any);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region recognize imports from file
  /**
   * Display all imports from specific project file
   */
  imports(): void {
    //#region @backendFunc
    const imports = UtilsTypescript.recognizeImportsFromFile(
      this.project.pathFor(this.firstArg),
    );
    console.log(imports);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region recognize imports from file
  /**
   * Display all imports from specific project
   */
  allImports() {
    //#region @backendFunc
    Helpers.taskStarted(`Recognizing all imports from project...`);
    const displayList =
      this.project.framework
        .allDetectedExternalIsomorphicDependenciesForNpmLibCode;

    console.log(displayList.map(i => `"${i}"`).join('\n'));
    Helpers.info(`Total unique imports found: ${displayList.length}`);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region dirname for tnp
  @UtilsCliClassMethod.decoratorMethod('dirnameForTnp')
  dirnameForTnp() {
    //#region @backendFunc
    console.log(
      `cli method: ${config.frameworkName} ${UtilsCliClassMethod.getFrom(
        $Global.prototype.dirnameForTnp,
        {
          globalMethod: true,
        },
      )}`,
    );
    console.log(this.ins.Tnp?.location);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region detect contexts
  contexts() {
    //#region @backendFunc
    Helpers.taskStarted(`Detecting contexts...`);
    const contexts = this.project.framework.getAllDetectedTaonContexts();
    console.log(`Detected contexts: ${contexts.length} `);
    for (const context of contexts) {
      console.log(`- ${context.contextName} (${context.fileRelativePath})`);
    }
    Helpers.taskDone(`Contexts detected`);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region regenerate vscode settings colors
  _regenerateVscodeSettingsColors() {
    //#region @backendFunc
    const overrideBottomColor =
      this.project.vsCodeHelpers.getVscodeBottomColor();

    super._regenerateVscodeSettingsColors(overrideBottomColor);
    //#endregion
  }
  //#endregion

  //#region test messages
  messagesTest() {
    //#region @backendFunc
    console.log('-----1');
    Helpers.log(`Helpers.log`);
    Helpers.info(`Helpers.info`);
    Helpers.error(`Helpers.error`, true, true);
    Helpers.warn(`Helpers.warn`);
    Helpers.success(`Helpers.success`);
    Helpers.taskStarted(`Helpers.taskStarted`);
    Helpers.taskDone(`Helpers.taskDone`);
    console.log('-----2');
    Helpers.logInfo(`Helpers.logInfo`);
    Helpers.logError(`Helpers.logError`, true, true);
    Helpers.logWarn(`Helpers.logWarn`);
    Helpers.logSuccess(`Helpers.logSuccess`);
    console.log('-----3');
    this._exit();
    //#endregion
  }
  //#endregion

  //#region extract string metadata
  // projectName|-|www-domgrubegozwierzaka-pl||--||releaseType|-|manual||--||version|-|0.0.8||--||
  // envName|-|__||--||envNumber|-|||--||targetArtifact|-|angular-node-app|||||-1759151320202-fa12e3a5cfdd
  extractStringMetadata() {
    //#region @backendFunc
    const str = this.firstArg || '';
    console.log(str);
    console.log(
      FilePathMetaData.extractData(str, {
        keysMap,
      }),
    );
    this._exit();
    //#endregion
  }
  //#endregion

  //#region aaa (test command)
  async aaa() {
    //#region @backendFunc
    // const stuff = await UtilsTerminal.select({
    //   choices: [],
    //   question: 'Select something',
    // });
    //   const coreProject1 = this.project.framework.coreProject;
    //   const coreProject2 = Project.ins.by(LibTypeEnum.ISOMORPHIC_LIB);
    //   console.log('coreProject2');
    //   console.log(coreProject1.pathFor(`docker-templates/terafik`));
    //   console.log('coreProject2');
    //   console.log(coreProject2.pathFor(`docker-templates/terafik`));
    // const wrap = UtilsProcessLogger.createStickyTopBox('AAA TEST');
    // const ui = UtilsProcessLogger.createStickyTopBox(
    //   '🐹 PROCESS OUTPUT — last 40 lines — Press ENTER to stop',
    // );
    // let iteration = 0;
    // const allLogs: string[] = [];
    // function makeChunk(chunkNo: number): string[] {
    //   const lines: string[] = [];
    //   for (let i = 0; i < 40; i++) {
    //     const now = new Date().toLocaleTimeString();
    //     lines.push(
    //       `[chunk ${chunkNo.toString().padStart(2, '0')}] line ${i
    //         .toString()
    //         .padStart(2, '0')} — ${now}`,
    //     );
    //   }
    //   return lines;
    // }
    // function feedChunk() {
    //   iteration++;
    //   allLogs.push(...makeChunk(iteration));
    //   ui.update(allLogs.join('\n'));
    // }
    // console.clear();
    // console.log('Starting stress test...\n');
    // // generate a new 40-line chunk every second
    // const timer = setInterval(feedChunk, 1000);
    // // stop after 10 chunks (≈ 400 lines)
    // setTimeout(() => {
    //   clearInterval(timer);
    //   console.log('\n\n✅ Finished streaming 10 chunks of 40 lines each.');
    // }, 10000);
    // this._exit();
    //#endregion
  }
  //#endregion

  //#region local sync
  async localSync() {
    //#region @backendFunc
    if (config.frameworkName !== taonPackageName) {
      Helpers.error(`This command is only for taon cli.`, false, true);
    }
    if (!this.project) {
      Helpers.error(`No project found in cwd: ${this.cwd}`, false, true);
    }
    if (this.project.name !== 'taon-dev') {
      Helpers.error(
        `This command is only for ${chalk.bold('taon-dev')} project`,
        false,
        true,
      );
    }
    await UtilsProcess.killAllOtherNodeProcesses();

    const tnpProjectInTaonDev = this.project.children.find(
      c => c.name === tnpPackageName,
    );
    const taonContainersProj = this.project.ins.From(
      this.project.pathFor(taonContainers),
    );
    if (!taonContainersProj) {
      Helpers.error(
        `No taon-containers project found in ${this.project.pathFor(taonContainers)}`,
        false,
        true,
      );
    }
    if (!tnpProjectInTaonDev) {
      Helpers.error(`No tnp project found inside taon-dev`, false, true);
    }
    const tnpContainer = taonContainersProj.children.find(
      c =>
        c.name ===
        `${containerPrefix}${tnpProjectInTaonDev.taonJson.frameworkVersion}`,
    );

    const task1 = Helpers.actionStarted(
      `NPM reinstall for ${tnpContainer.location}`,
    );
    await tnpContainer.nodeModules.reinstall();
    task1.done();

    const task2 = Helpers.actionStarted(`Removing tnp node_modules`);
    await tnpProjectInTaonDev.nodeModules.remove({
      skipQuestion: true,
    });
    task2.done();
    const task3 = Helpers.actionStarted(
      `Copying package from core container to ${tnpProjectInTaonDev.location}`,
    );

    tnpContainer.nodeModules.copyToProject(tnpProjectInTaonDev as any);
    task3.done();

    //     let children = this.project.children.filter(c =>
    //       c.typeIs(LibTypeEnum.ISOMORPHIC_LIB),
    //     );

    //     for (const child of children) {
    //       child.git.meltActionCommits();
    //     }

    //     children = children.filter((c, i) => {
    //       const lastCommitMessage = c?.git?.lastCommitMessage()?.trim();
    //       return !lastCommitMessage?.startsWith('release: ');
    //     });

    //     children = this.ins // @ts-ignore BaseProject inheritace compatiblity with Project problem
    //       .sortGroupOfProject<Project>(
    //         children,
    //         proj => [
    //           ...proj.taonJson.dependenciesNamesForNpmLib,
    //           ...proj.taonJson.isomorphicDependenciesForNpmLib,
    //           ...proj.taonJson.peerDependenciesNamesForNpmLib,
    //         ],
    //         proj => proj.nameForNpmPackage,
    //         proj => proj.nameForNpmPackage,
    //         this.project.taonJson.overridePackagesOrder,
    //       )
    //       .filter(d => d.framework.isStandaloneProject);

    //     if (children.length > 0) {
    //       Helpers.info(
    //         `Found ${children.length} children isomorphic projects to rebuild...

    // ${children.map((c, i) => `  ${i + 1}. ${c.name}`).join(',')}

    //         `,
    //       );
    //     }

    //     await Project.ins.taonProjectsWorker.cliStartProcedure({
    //       methodOptions: {
    //         cliParams: {
    //           mode: BaseCLiWorkerStartMode.DETACHED_WINDOW,
    //         },
    //         calledFrom: 'start framework function',
    //       },
    //     });

    //     const rebuildChildren = await UtilsTerminal.confirm({
    //       message: `Rebuild ${children.length} children isomorphic projects ?`,
    //       defaultValue: true,
    //     });

    //     if (rebuildChildren) {
    //       for (let index = 0; index < children.length; index++) {
    //         const child = children[index];
    //         Helpers.info(
    //           `Rebuilding ${index + 1} / ${children.length}: ${child.name} ...`,
    //         );
    //         await child.build(
    //           EnvOptions.from({
    //             purpose: 'local-sync',
    //             build: {
    //               watch: false,
    //             },
    //             release: {
    //               targetArtifact: ReleaseArtifactTaon.NPM_LIB_PKG_AND_CLI_TOOL,
    //             },
    //           }),
    //         );
    //       }
    //     }

    Helpers.info(`Done local sync of taon-dev`);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region tags for
  tagsFor() {
    //#region @backendFunc
    const taonJsonContent = this.project.readFile(taonJsonMainProject);
    const tags = UtilsJson.getAtrributiesFromJsonWithComments(
      `[zone.js]`,
      taonJsonContent,
    );

    console.log(tags);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region test glob
  testGlob() {
    //#region @backendFunc
    // Helpers.taskStarted('Testing glob...');
    // const fullPattern = `${this.project.location}/**/*`;
    // const ignorePatterns = [
    //   '**/node_modules/**/*.*',
    //   '**/node_modules',
    //   '**/.git/**/*.*',
    //   '**/.git',
    //   '**/tmp-*/**',
    //   '**/tmp-*',
    //   '**/dist/**',
    //   '**/dist',
    //   '**/dist-*/**',
    //   '**/browser/**',
    //   '**/browser',
    //   '**/websql/**',
    //   '**/websql',
    //   // '**/projects/**',
    //   // '**/projects',
    //   '**/.taon/**',
    //   '**/.taon',
    //   '**/.tnp/**',
    //   '**/.tnp',
    //   '**/src/**/*.ts',
    //   '**/src/**/*.js',
    //   '**/src/**/*.scss',
    //   '**/src/**/*.css',
    //   '**/src/**/*.html',
    // ];
    // const entries = fg.sync(fullPattern, {
    //   absolute: true,
    //   dot: true,
    //   extglob: true,
    //   globstar: true,
    //   followSymbolicLinks: false,
    //   ignore: [
    //     // ...IGNORE_BY_DEFAULT
    //     ...ignorePatterns,
    //   ],
    //   onlyFiles: false,
    //   stats: true, // This is key!
    // });
    // Helpers.taskDone(`Found entries: ${entries.length}`);
    //#endregion
  }
  //#endregion

  //#region kill others
  async killOthers() {
    //#region @backendFunc
    await UtilsProcess.killAllOtherNodeProcesses();
    //#endregion
  }
  //#endregion

  //#region copy image
  copyimage() {
    //#region @backendFunc
    // let source = this.args[0];
    // let destination = this.args[1];
    // if(!path.isAbsolute(source)){
    //   source = this.project.pathFor(source);
    // }
    // if(!path.isAbsolute(destination)){
    //   destination = this.project.pathFor(destination);
    // }
    // const content = UtilsFilesFoldersSync.readFile(this.args[0], {
    //   readImagesWithoutEncodingUtf8: true,
    // });
    // UtilsFilesFoldersSync.writeFile(this.args[1], content,{
    //   writeImagesWithoutEncodingUtf8: true,
    // });
    // Helpers.info(`Image copied from ${this.args[0]} to ${this.args[1]}`);
    // this._exit();
    //#endregion
  }
  //#endregion

  //#region set default autoconfig task name
  setDefaultAutoConfigTaskName() {
    //#region @backendFunc
    Helpers.taskStarted(`Setting default autoReleaseConfig task names...`);
    this.project.children.forEach(child => {
      Helpers.info(`Processing project: ${child.name}`);
      const items = child.taonJson.autoReleaseConfigAllowedItems;
      items.forEach(item => {
        if (!item.taskName && item.artifactName === 'npm-lib-and-cli-tool') {
          item.taskName = 'npm';
        }
      });
      child.taonJson.autoReleaseConfigAllowedItems = items;
    });
    this._exit();
    //#endregion
  }
  //#endregion

  //#region set ts not chec for app.ts
  setTsNoCheckForAppTs() {
    //#region @backendFunc
    Helpers.taskStarted(`Setting default autoReleaseConfig task names...`);
    this.project.children.forEach(child => {
      Helpers.info(`Processing project: ${child.name}`);
      const appTsPath = child.pathFor('src/app.ts');
      const fileContent = Helpers.readFile(appTsPath) || '';
      if (fileContent) {
        if (!fileContent.startsWith(`// @ts-${'nocheck'}`)) {
          const contentFixed = `// @ts-${'nocheck'}\n${fileContent}`;
          if (fileContent !== contentFixed) {
            Helpers.writeFile(appTsPath, contentFixed);
          }
        }
      }
    });
    this._exit();
    //#endregion
  }
  //#endregion

  //#region get files/folders from
  getFilesFrom() {
    //#region @backendFunc
    const pathForFiles = path.isAbsolute(this.firstArg)
      ? crossPlatformPath(this.firstArg)
      : crossPlatformPath([this.cwd, this.firstArg]);

    Helpers.taskStarted(`Getting files from path...

      ${pathForFiles}

      `);
    const files = UtilsFilesFoldersSync.getFilesFrom(pathForFiles, {
      recursive: true,
      followSymlinks: false,
      omitPatterns: [
        ...UtilsFilesFoldersSync.IGNORE_FOLDERS_FILES_PATTERNS,
        // 'placeholder',
        '**/placeholder_exclude*',
      ],
    });

    for (let index = 0; index < files.length; index++) {
      const fileAbsPath = files[index];
      console.log(`${index + 1}. ${path.basename(fileAbsPath)}`);
    }

    Helpers.taskDone(`Files found: ${files.length}`);
    this._exit();
    //#endregion
  }

  getFoldersFrom() {
    //#region @backendFunc
    const pathForFolders = crossPlatformPath([this.cwd, this.firstArg]);
    Helpers.taskStarted(`Getting folders from path...

      ${pathForFolders}

      `);

    const folders = UtilsFilesFoldersSync.getFoldersFrom(
      crossPlatformPath([this.cwd, this.firstArg]),
      {
        recursive: true,
        followSymlinks: false,
        omitPatterns: UtilsFilesFoldersSync.IGNORE_FOLDERS_FILES_PATTERNS,
      },
    );

    Helpers.taskDone(`Folders found: ${folders.length}`);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region dev mode worker
  // TODO REMOVE THIS
  async devModeWorker() {
    //#region @backendFunc
    await this.ins.notifyMainWorkerThatDevMode(
      this.project,
      EnvOptions.from({}),
      `global devModeWorker`,
    );
    Helpers.info('waiting');
    await UtilsTerminal.pressAnyKeyToContinueAsync();
    this._exit();
    //#endregion
  }
  //#endregion

  //#region question terminal
  async quesitonTerminal() {
    //#region @backendFunc
    const anwser = await UtilsTerminal.basicYesNo(`Approved ? `, true);
    console.log(`awnser: ${anwser}`);
    const anwser1 = await UtilsTerminal.confirm({
      message: `Confirmed ? `,
    });
    console.log(`awnser1: ${anwser1}`);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region notyfication test
  async notyficationTest() {
    //#region @backendFunc
    await UtilsOs.sendNotification({
      title: 'hello ' + new Date().toString(),
      body: 'asdas' + new Date().toString(),
      subtitle: 'LOLLASLDLASLD ' + new Date().toString(),
      timeoutMs: 1000,
    });
    this._exit();
    //#endregion
  }
  //#endregion

  //#region spinner
  async spinner() {
    //#region @backend
    console.info('starting spinner');
    globalSpinner.instance.start();
    await Utils.wait(2);
    globalSpinner.instance.text = 'Hello world !';
    await Utils.wait(2);
    console.info('stoppiong spinner and waiting 2 seconds');
    globalSpinner.instance.stop();
    this._exit();
    //#endregion
  }
  //#endregion

  //#region not verfied build
  notVerifiedBuilds() {
    //#region @backendFunc
    Helpers.info(`Not verified isomorphic builds:`);
    const pkgs =
      this.project.framework.notVerifiedIsomorphicPackagesBuildsInNodeModules;
    Helpers.info(`Found ${pkgs.length} `);
    console.log(pkgs);
    this._exit();
    //#endregion
  }
  //#endregion

  //#region deps tree
  depsTree() {
    //#region @backendFunc
    Helpers.info(`Deps tree`);
    const allNotVerified =
      this.project.framework.notVerifiedIsomorphicPackagesBuildsInNodeModules;

    const deps = UtilsProjects.sortGroupOfProject<Project>({
      projects: this.project.nodeModules.getIsomorphicProjectsInDevMode(),
      resoveDepsArray: proj => proj.taonJson.watchBuildDependencies,
      projNameToCompare: proj => proj.nameForNpmPackage,
      projUniqueKeyToCompare: proj => proj.location,
    });
    const notVerfiedDeps = deps.filter(f =>
      allNotVerified.includes(f.nameForNpmPackage),
    );
    Helpers.info(
      `Deps of ${this.project.nameForNpmPackage}: ${deps.map(c => c.nameForNpmPackage).join(',')} `,
    );

    Helpers.warn(
      `NOT VERIFIED Deps of ${this.project.nameForNpmPackage}: ${notVerfiedDeps.map(c => c.nameForNpmPackage).join(',')} `,
    );
    this._exit();
    //#endregion
  }
  //#endregion

  //#region count watchers linux
  async countWatchersLinux() {
    //#region @backendFunc
    console.log(await UtilsOs.getInotifyWatchCount());
    this._exit();
    //#endregion
  }
  //#endregion

  //#region assets from md
  async assetsFromMd() {
    const mdFileAbsPath = path.isAbsolute(this.firstArg)
      ? crossPlatformPath(this.firstArg)
      : crossPlatformPath([this.cwd, this.firstArg]);

    const assetsFromMd = UtilsMdDocs.getAssetsFromFile(mdFileAbsPath);
    console.log({ assetsFromMd });
    this._exit();
  }
  //#endregion

  //#region remove background from file
  async rmbg() {
    await this.removeBackground();
  }

  async removeBackground(): Promise<void> {
    //#region @backendFunc

    for (const param of this.args) {
      const filePath = (
        path.isAbsolute(param)
          ? crossPlatformPath(param)
          : crossPlatformPath([this.cwd, param])
      ).replace(/('|")/g, '');

      if (!Helpers.exists(filePath)) {
        Helpers.error(`Image does not exist, path="${filePath}"`, false, true);
      }

      const task = Helpers.actionStarted(
        `Removing background from ${path.basename(filePath)}`,
      );

      const extension = path.extname(filePath).toLowerCase();

      const filePathOutput = crossPlatformPath([
        path.dirname(filePath),
        `${path.basename(filePath, extension)}-output.png`,
      ]);

      const mimeTypeByExtension: Record<string, string> = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
      };

      const mimeType = mimeTypeByExtension[extension];

      if (!mimeType) {
        Helpers.error(`Unsupported image extension: ${extension}`, false, true);
      }

      try {
        const importPkgName = '@imgly/background-removal-node';
        const { removeBackground } = await import(importPkgName);

        const inputBuffer = await fse.readFile(filePath);

        const { pathToFileURL } = await import('node:url');
        const packageEntryPath = require.resolve(importPkgName);
        const packageDistPath = path.dirname(packageEntryPath);

        const inputBlob = new Blob([inputBuffer], {
          type: mimeType,
        });
        const publicPath = pathToFileURL(packageDistPath + path.sep).href;

        const outputBlob = await removeBackground(inputBlob, {
          publicPath,
        });

        const outputBuffer = Buffer.from(await outputBlob.arrayBuffer());

        await fse.writeFile(filePathOutput, outputBuffer);

        task.done();

        Helpers.success(`Background removed:

${filePathOutput}`);
      } catch (error) {
        task.done();

        Helpers.error(
          `Unable to remove background from "${filePath}":

${error instanceof Error ? error.stack || error.message : String(error)}`,
          false,
          true,
        );
      }
    }

    this._exit();
    //#endregion
  }
  //#endregion

  //#region tsc
  // async tsc() {
  //#region @backendFunc
  // const rebuildOnChange = new Subject<{}>();

  // const CTRL_C = '\u0003';

  // process.stdin.setRawMode(true);
  // process.stdin.resume();

  // const cleanup = () => {
  //   Helpers.info('Exiting...');

  //   process.stdin.setRawMode(false);
  //   process.stdin.pause();

  //   process.exit(0);
  // };

  // process.stdin.on('data', (key: Buffer) => {
  //   const str = key.toString();

  //   if (str === CTRL_C) {
  //     cleanup();
  //     return;
  //   }

  //   Helpers.info(`Manual rebuild triggered...`);
  //   rebuildOnChange.next({});
  // });

  // process.on('SIGINT', cleanup); // fallback (important)

  // Helpers.info(
  //   `Starting tsc in watch mode... Press any key to rebuild, Ctrl+C to exit...`,
  // );

  // await UtilsProcess.startAsync(
  //   `npm-run tsc -w --preserveWatchOutput --listEmittedFiles`,
  //   this.cwd,
  //   {
  //     rebuildOnChange: this.project.rebuildOnChange,
  //     resolvePromiseMsg: {
  //       stdout: COMPILATION_COMPLETE_TSC,
  //     },
  //   },
  // );
  //#endregion
  // }
  //#endregion

  //#region git
  async git() {
    //#region @backendFunc
    UtilsTerminal.clearConsole();
    let children = this.project.children;
    children = children
      .filter(c => {
        return (
          somethingWasDevelopSinceLastRelease(c) ||
          c.git.listOfAllCurrentGitChanges.length > 0
        );
      })
      .filter(f => !f.framework.isContainer);

    Helpers.info(`

      Found ${children.length} with git changes.

      `);

    for (let index = 0; index < children.length; index++) {
      const child = children[index];
      // const changes = ch
      const isCoreStandalone =
        this.project.framework.isCoreProject &&
        this.project.framework.isStandaloneProject;

      const changes = Utils.uniqArray<string>([
        ...child.git.listOfCurrentGitChanges.created,
        ...child.git.listOfCurrentGitChanges.modified,
        ...child.git.listOfCurrentGitChanges.deleted,
      ]).filter(f => {
        let isNotIgnored = ![
          '.gitignore',
          'package.json',
          '.vscode/settings.json',
          '.vscode/launch-backup.jsonc',
          'src/lib/build-info._auto-generated_.ts',
          'src/app.auto-gen-ver.js',
          'src/app.auto-gen-ver.md',
          ...oldFiles(),
          ...this.project.ignoreHide
            .ignoredAlwaysForStandaloneFilesButVisibleToUSer,
          ...(isCoreStandalone
            ? []
            : this.project.ignoreHide
                .notIgnoredFilesAndFolderInStandaloneCoreProject),
        ].includes(f);

        if (isNotIgnored && !isCoreStandalone && f.endsWith('.filetemplate')) {
          return false;
        }

        // if (isNotIgnored && !isCoreStandalone) {
        //   const includedInNotVisible = anymatch(
        //     this.project.ignoreHide
        //       .ignoredAlwaysForStandalonePatternsButVisibleToUSer,
        //     f,
        //   );
        //   if (includedInNotVisible) {
        //     // console.log(`matched ${f} `);
        //     return true;
        //   } else {
        //     // console.log(`not matched ${f} `);
        //     return false;
        //   }
        // }
        return isNotIgnored;
      });

      for (const change of changes) {
        Helpers.log(`- ${change}`);
      }

      console.info(
        `${index + 1}. ${chalk.bold(child.name)}${child.name !== child.name ? `(${child.nameForNpmPackage})` : ''} ` +
          `${changes.length > 0 ? `${chalk.red('changed files ' + changes.length.toString())}` : ''} `,
      );
      let commitIndex = 0;
      while (true) {
        let message = '';
        try {
          message = await child.git.getCommitMessageByIndex(commitIndex++);
        } catch (error) {
          break;
        }

        if (!message || message?.startsWith('release: ')) {
          break;
        }
        message = message.replace(
          new RegExp(`^(${TypeOfMsgPrefixArr.join('|')}):`),
          (_, prefix) => `${chalk.bold(prefix)}:`,
        );
        console.log(`\t${chalk.blue(message)}`);
      }
    }

    this._exit();
    //#endregion
  }
  //#endregion

  //#region envs
  envs() {
    const environments = this.project.releaseProcess.getEnvNamesByArtifact(
      this.firstArg as any,
    );
    console.log({ environments });
    this._exit(0);
  }
  //#endregion

  //#region install
  async install() {
    //#region @backendFunc
    const coreContainer = this.project.framework.coreContainer;
    coreContainer.taonJson.saveToDisk('before install');
    const allPackages = this.project.nodeModules.getAllPackagesNames({
      followSymlinks: false,
    });

    const deps = coreContainer.packageJson.dependencies;
    const depsKeys = Object.keys(deps as any);
    // console.log({ depsKeys });
    const notInstalled = depsKeys.filter(
      key => !coreContainer.nodeModules.hasPackageInstalled(key),
    );
    if (!notInstalled.length) {
      Helpers.info(`All dependencies are installed.`);
      this._exit();
    }
    // console.log({ notInstalled });
    for (const key of notInstalled) {
      console.log(`Package not installed: ${key}`);
      const tempCatalogForInstallation = this.project.pathFor([
        `tmp-temp-npm-install`,
        new Date().getTime().toString(),
      ]);
      Helpers.remove(tempCatalogForInstallation);
      Helpers.mkdirp(tempCatalogForInstallation);
      Helpers.run(`npm init -y`, {
        cwd: tempCatalogForInstallation,
      }).sync();
      Helpers.run(`npm install ${key}`, {
        cwd: tempCatalogForInstallation,
      }).sync();
      const conflictingPackages: string[] = [];

      const projFromTemp = this.ins.From(tempCatalogForInstallation);
      let allPackagesFromTemp = projFromTemp.nodeModules.getAllPackagesNames({
        followSymlinks: false,
      });

      for (const nodeModulesKey of allPackagesFromTemp) {
        if (allPackages.includes(nodeModulesKey)) {
          conflictingPackages.push(nodeModulesKey);
        }
        console.log(`Found new package in node_modules: ${nodeModulesKey}`);
      }

      let proceed = true;
      if (conflictingPackages.length > 0) {
        proceed = false;
        if (this.params.force) {
          proceed = true;
        }
        Helpers.error(
          `Conflicting packages found: ${conflictingPackages.join(', ')}

          use: ${config.frameworkName} install --force

          to force install packages that are missing in core container.

          `,
          proceed,
          true,
        );
      }

      const toCopy = Utils.uniqArray<Project>(
        [
          this.project.framework.coreContainer,
          Project.ins.homeDirCoreContainer(
            this.project.framework.frameworkVersion,
          ),
          ...(this.project.taonJson.isUsingOwnNodeModulesInsteadCoreContainer
            ? [this.project]
            : []),
        ],
        'location',
      ).map(c => this.ins.From(c.location));

      allPackagesFromTemp = allPackagesFromTemp.filter(f => {
        return !conflictingPackages.includes(f);
      });

      for (const npmPackageName of allPackagesFromTemp) {
        for (const coreContainer of toCopy) {
          Helpers.info(
            `Copying ${chalk.bold(`${npmPackageName}`)} to project: ${coreContainer.location} `,
          );
          UtilsFilesFoldersSync.copy(
            projFromTemp.nodeModules.pathFor(npmPackageName),
            coreContainer.nodeModules.pathFor(npmPackageName),
            {
              recursive: true,
              overwrite: true,
            },
          );
        }
      }
      Helpers.taskDone(
        `Finished copying packages from temporary installation.`,
      );
    }

    this._exit();

    //#endregion
  }
  //#endregion

  //#region sync containers
  async syncContainers() {
    if (config.frameworkName === taonPackageName) {
      Helpers.error(`This command is only for tnp cli.`, false, true);
    }
    await this.project.framework.compareAndSyncCoreContainers();
    this._exit(0);
  }
  //#endregion

  appsLinkCheck() {
    //#region @backendFunc
    const folderWithLinks = this.project.pathFor(
      `tmp-apps-for-dist/${this.project.name}/projects/external-libs/src/lib`,
    );

    const folderOptions = {
      recursive: false,
      followSymlinks: false,
    };

    const packageFolders = UtilsFilesFoldersSync.getFoldersFrom(
      folderWithLinks,
      folderOptions,
    ).flatMap(folder => {
      const name = path.basename(folder);

      if (!name.startsWith('@')) {
        return [{ project: name, folder }];
      }

      return UtilsFilesFoldersSync.getFoldersFrom(folder, folderOptions).map(
        packageFolder => ({
          project: `${name}/${path.basename(packageFolder)}`,
          folder: packageFolder,
        }),
      );
    });

    const folders = packageFolders.map(({ project, folder }) => {
      const libPath = crossPlatformPath([folder, 'lib']);

      if (!Helpers.exists(folder) || Helpers.isUnexistedLink(libPath)) {
        return { project, notExists: true };
      }

      try {
        const source = crossPlatformPath(fse.realpathSync(libPath));
        return { project, source };
      } catch {
        return { project, cantCheckLink: true };
      }
    });

    console.log(folders);
    this._exit(0);
    //#endregion
  }

  async lint() {
    //#region @backendFunc
    if (!(await this.cwdIsProject({ requireProjectWithGitRoot: true }))) {
      return;
    }
    await this.project.refactor.eslint({
      fixSpecificFile: this.firstArg,
    });
    this._exit();
    //#endregion
  }

  async prettier() {
    //#region @backendFunc
    if (!(await this.cwdIsProject({ requireProjectWithGitRoot: true }))) {
      return;
    }
    await this.project.refactor.prettier({
      fixSpecificFile: this.firstArg,
    });
    this._exit();
    //#endregion
  }
}

export default {
  // registerd as empty
  $Global: HelpersTaon.CLIWRAP($Global, ''),
};
