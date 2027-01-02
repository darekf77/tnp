//#region imports
import { TAON_LOCAL_DEV_STRING } from 'taon/src';
import { config, fileName, UtilsOs } from 'tnp-core/src';
import { chalk, fse, json5, path, _, os, win32Path } from 'tnp-core/src';
import { Utils } from 'tnp-core/src';
import { crossPlatformPath } from 'tnp-core/src';
import { BaseVscodeHelpers, Helpers, UtilsVSCode } from 'tnp-helpers/src';

import {
  DEBUG_WORD,
  taonConfigSchemaJsonStandalone,
  THIS_IS_GENERATED_INFO_COMMENT,
  tmpVscodeProj,
  DEFAULT_PORT,
  dirnameFromSourceToProject,
  whatToLinkFromCoreDeepPart,
  whatToLinkFromCore,
  frameworkBuildFolders,
  docsConfigJsonFileName,
  docsConfigSchema,
  distMainProject,
  nodeModulesMainProject,
  sourceLinkInNodeModules,
  taonJsonMainProject,
  updateVscodePackageJsonJsMainProject,
  appVscodeJSFromBuild,
  srcMainProject,
  appAutoGenDocsMd,
  appAutoGenJs,
  TaonGeneratedFiles,
  mainProjectSubProjects,
  taonConfigSchema,
  assetsFromSrc,
} from '../../constants';
import { taonConfigSchemaContainerJson } from '../../constants';
import { Models } from '../../models';
import { Development, EnvOptions } from '../../options';

import type { Project } from './project';
//#endregion

/**
 * Handle taon things related to vscode
 * support for launch.json, settings.json etc
 */ // @ts-ignore TODO weird inheritance problem
export class Vscode extends BaseVscodeHelpers<Project> {
  //#region @backend
  private readonly commonProps = {};

  constructor(...args) {
    // @ts-ignore
    super(...args);

    if (UtilsOs.isRunningInLinuxDistro('arch')) {
      this.commonProps = {
        runtimeExecutable: UtilsOs.whichOrWherePackageLocated('node'),
      };
    }
  }
  //#endregion

  //#region init
  async init(options?: { skipHiddingTempFiles?: boolean }): Promise<void> {
    options = options || {};

    await this.project.packagesRecognition.registerUpdate(async packages => {
      await this.saveLaunchJson(
        this.getOutFiles(packages),
        this.getSourceMapPathOverrides(packages),
      );
    });

    this.saveTasksJson();

    // modyfing settings.json
    this.recreateJsonSchemaForDocs();
    this.recreateJsonSchemaForTaon();
    this.saveColorsForWindow();
    this.saveCurrentSettings();
    await super.init(options);
  }
  //#endregion

  //#region save current settings
  saveCurrentSettings(): void {
    //#region @backendFunc
    // TODO QUCIK_FIX for asar that can be deleted because of vscode watcher

    this.currentSettingsValue['files.watcherExclude'] = {
      'local_release/**': true,
      // ...(this.project.isTaonLightWatcherMode
      //   ? {
      'tmp-*/**': true,
      '**/node_modules/**': true,
      '**/dist/**': true,
      '**/src/**': true,
      '**/dist-nocutsrc/**': true,
      // '**/.git/**': true,
      //   }
      // : {}),
    };

    // @ts-ignore
    if (this.currentSettingsValue['workbench.colorTheme'] === 'Light+') {
      delete this.currentSettingsValue['workbench.colorTheme'];
    }
    // console.log(
    //   chalk.yellow(`Saving vscode settings.json with content:`),
    //   this.currentSettingsValue['files.watcherExclude'],
    // );
    super.saveCurrentSettings();
    //#endregion
  }
  //#endregion

  //#region save colors for window
  private saveColorsForWindow(checkingParent: boolean = false): void {
    //#region @backendFunc

    const parentIsOrg = this.project.parent?.taonJson.isOrganization;
    if (parentIsOrg) {
      this.project.parent.vsCodeHelpers.saveColorsForWindow(true);
    }
    const parentSettings =
      parentIsOrg && this.project.parent.vsCodeHelpers.currentSettingsValue;

    if (_.isNil(this.currentSettingsValue['workbench.colorCustomizations'])) {
      this.currentSettingsValue['workbench.colorCustomizations'] = {
        'activityBar.background': `${UtilsVSCode.generateFancyColor()}`,
      };
    }
    this.currentSettingsValue['workbench.colorCustomizations'][
      'statusBar.background'
    ] = `${
      parentIsOrg
        ? parentSettings['workbench.colorCustomizations'][
            'statusBar.background'
          ]
        : this.currentSettingsValue['workbench.colorCustomizations'][
            'statusBar.background'
          ] || UtilsVSCode.generateFancyColor()
    }`;

    this.currentSettingsValue['workbench.colorCustomizations'][
      'statusBar.debuggingBackground'
    ] = `#15d8ff`; // nice blue for debugging

    //#endregion
  }
  //#endregion

  //#region recreate jsonc schema for docs
  public recreateJsonSchemaForDocs(): void {
    //#region @backendFunc
    const properSchema = {
      fileMatch: [`/${docsConfigJsonFileName}`],
      url: `./${docsConfigSchema}`,
    };

    const currentSchemas: {
      fileMatch: string[];
      url: string;
    }[] = _.get(this.currentSettingsValue, `['json.schemas']`) || [];

    const toDeleteIndex = currentSchemas
      .filter(
        (x, i) => x =>
          (_.first(x.fileMatch) as string)?.startsWith(
            `/${docsConfigJsonFileName}`,
          ),
      )
      .map((_, i) => i);

    for (const index of toDeleteIndex) {
      currentSchemas.splice(index, 1);
    }

    currentSchemas.push(properSchema);

    _.set(this.currentSettingsValue, '["json.schemas"]', currentSchemas);
    //#endregion
  }
  //#endregion

  //#region recreate jsonc schema for taon
  public recreateJsonSchemaForTaon(): void {
    //#region @backendFunc
    let currentSchemas: {
      fileMatch: string[];
      url: string;
    }[] = _.get(this.currentSettingsValue, `['json.schemas']`) || [];

    const toDeleteIndex = currentSchemas
      .filter(
        (x, i) => x =>
          (_.first(x.fileMatch) as string)?.startsWith(
            `/${taonJsonMainProject}`,
          ),
      )
      .map((_, i) => i);

    for (const index of toDeleteIndex) {
      currentSchemas.splice(index, 1);
    }

    const properSchema = {
      fileMatch: [`/${fileName.taon_jsonc}`],
      url: `./${taonConfigSchema}`,
    };

    currentSchemas.push(properSchema);

    this.project.removeFile(taonConfigSchemaContainerJson);
    this.project.removeFile(taonConfigSchemaJsonStandalone);

    _.set(this.currentSettingsValue, '["json.schemas"]', currentSchemas);
    //#endregion
  }
  //#endregion

  //#region vscode plugin dev pre launch task
  private get vscodePluginDevPreLaunchTask() {
    //#region vscode update package.json
    return {
      label: 'Update package.json vscode metadata',
      type: 'shell',
      command:
        `cd ${this.project.artifactsManager.artifact.vscodePlugin
          .getTmpVscodeProjPath()
          .replace(this.project.location + '/', '')}` +
        ` && node --no-deprecation ${
          updateVscodePackageJsonJsMainProject
        } ${appVscodeJSFromBuild.replace('.js', '')}`,
      presentation: {
        reveal: 'always',
        panel: 'shared',
      },
      problemMatcher: [
        {
          owner: 'custom',
          pattern: [
            {
              regexp: '^(.*)$',
              file: 1,
              line: 1,
              column: 1,
              message: 1,
            },
          ],
          background: {
            activeOnStart: true,
            beginsPattern: 'Update package.json vscode plugin metadata...',
            endsPattern: 'Done update package.json',
          },
        },
      ],
      group: {
        kind: 'build',
        isDefault: true,
      },
    };
  }
  //#endregion

  //#region save tasks.json
  public saveTasksJson(): void {
    //#region @backendFunc

    //#endregion

    this.project.writeJson('.vscode/tasks.json', {
      version: '2.0.0',
      tasks: [this.vscodePluginDevPreLaunchTask],
    });
    //#endregion
  }
  //#endregion

  //#region save launch.json
  public async saveLaunchJson(
    outFiles: any[],
    sourceMapPathOverrides: any,
  ): Promise<void> {
    //#region @backendFunc
    if (!this.project.framework.isStandaloneProject) {
      return;
    }

    //#region standalone save

    let configurations = [];
    let compounds: {
      stopAll?: boolean;
      name: string;
      configurations: any[];
    }[] = [];

    //#region template vscode config
    const vscodeProjDevPath =
      `${tmpVscodeProj}` + `/${Development}/${this.project.name}`;

    const templatesVscodeExConfig = [
      {
        name: `${DEBUG_WORD} Vscode Plugin`,
        type: 'extensionHost',
        request: 'launch',
        runtimeExecutable: '${execPath}',
        sourceMaps: true,
        resolveSourceMapLocations: [
          '${workspaceFolder}/**',
          '!**/node_modules/**',
        ],
        args: [
          `--extensionDevelopmentPath=\${workspaceFolder}/${vscodeProjDevPath}`,
        ],
        sourceMapPathOverrides,
        outFiles: [
          `\${workspaceFolder}/${vscodeProjDevPath}/out/**/*.js`,
          ...outFiles.slice(1), // skip dist
        ],
        preLaunchTask: this.vscodePluginDevPreLaunchTask.label,
      },
      // {
      //   name: 'Extension Tests',
      //   type: 'extensionHost',
      //   request: 'launch',
      //   runtimeExecutable: '${execPath}',
      //   args: [
      //     '--extensionDevelopmentPath=${workspaceFolder}',
      //     '--extensionTestsPath=${workspaceFolder}/out/test',
      //   ],
      //   outFiles: ['${workspaceFolder}/out/test/**/*.js'],
      //   preLaunchTask: 'npm: watch',
      // },
    ];
    //#endregion

    //#region template attach process
    const templateAttachProcess = (
      debuggingPort: number = DEFAULT_PORT.DEBUGGING_CLI_TOOL,
    ) => ({
      type: 'node',
      ...this.commonProps,
      request: 'attach',
      name: 'Attach to global cli tool',
      autoAttachChildProcesses: false, // TODO probably no need for now
      // port: debuggingPort,
      skipFiles: ['<node_internals>/**'],
      outFiles,
      sourceMapPathOverrides,
    });
    //#endregion

    //#region template for vite

    // const portFortestDebugging = await this.project.registerAndAssignPort(
    //   `test cli debugging port`,
    //   {
    //     startFrom: 9329,
    //   },
    // );

    const templateForVite = () => {
      return [
        //#region browser-client
        {
          name: `${DEBUG_WORD} Vitest Browser (all *.spec.ts files)`,
          type: 'node',
          ...this.commonProps,
          request: 'launch',
          program: '${workspaceFolder}/node_modules/vitest/vitest.mjs',
          args: [
            'run',
            '--environment',
            'node',
            '--testTimeout',
            '60000',
            '--config',
            'vitest.config-browser.ts',
          ],
          console: 'integratedTerminal',
          skipFiles: ['<node_internals>/**'],
          outFiles,
          sourceMapPathOverrides,
          smartStep: true,
        },

        {
          name: `${DEBUG_WORD} Vitest Browser (editor active spec file)`,
          type: 'node',
          ...this.commonProps,
          request: 'launch',
          program: '${workspaceFolder}/node_modules/vitest/vitest.mjs',
          args: [
            'run',
            '${fileBasenameNoExtension}',
            '--environment',
            'node',
            '--testTimeout',
            '60000',
            '--config',
            'vitest.config-browser.ts',
          ],
          console: 'integratedTerminal',
          skipFiles: ['<node_internals>/**'],
          outFiles,
          sourceMapPathOverrides,
          smartStep: true,
        },
        //#endregion

        //#region node-server
        {
          name: `${DEBUG_WORD} Vitest Backend (all *.test.ts files)`,
          type: 'node',
          ...this.commonProps,
          request: 'launch',
          program: '${workspaceFolder}/node_modules/vitest/vitest.mjs',
          args: [
            'run',
            '--environment',
            'node',
            '--testTimeout',
            '60000',
            '--config',
            'vitest.config-backend.ts',
          ],
          console: 'integratedTerminal',
          skipFiles: ['<node_internals>/**'],
          outFiles,
          sourceMapPathOverrides,
          smartStep: true,
        },

        {
          name: `${DEBUG_WORD} Vitest Backend (editor active test file)`,
          type: 'node',
          ...this.commonProps,
          request: 'launch',
          program: '${workspaceFolder}/node_modules/vitest/vitest.mjs',
          args: [
            'run',
            '${fileBasenameNoExtension}',
            '--environment',
            'node',
            '--testTimeout',
            '60000',
            '--config',
            'vitest.config-backend.ts',
          ],
          console: 'integratedTerminal',
          skipFiles: ['<node_internals>/**'],
          outFiles,
          sourceMapPathOverrides,
          smartStep: true,
        },
        //#endregion

        //#region e2e

        // {
        //   name: 'E2E: Normal',
        //   type: 'node',
        //   request: 'launch',
        //   program: '${workspaceFolder}/node_modules/@playwright/test/cli.js',
        //   args: ['test', '--project=normal', '--debug'],
        //   env: {
        //     TAON_E2E_MODE: 'normal',
        //   },
        //   console: 'integratedTerminal',
        //   skipFiles: ['<node_internals>/**'],
        //   smartStep: true,
        // },
        // {
        //   name: 'E2E: Cloudflare',
        //   type: 'node',
        //   request: 'launch',
        //   program: '${workspaceFolder}/node_modules/@playwright/test/cli.js',
        //   args: ['test', '--project=cloudflare', '--debug'],
        //   env: {
        //     TAON_E2E_MODE: 'cloudflare',
        //   },
        //   console: 'integratedTerminal',
        //   skipFiles: ['<node_internals>/**'],
        //   smartStep: true,
        // },
        // {
        //   name: 'E2E: WebSQL',
        //   type: 'node',
        //   request: 'launch',
        //   program: '${workspaceFolder}/node_modules/@playwright/test/cli.js',
        //   args: ['test', '--project=websql', '--debug'],
        //   env: {
        //     TAON_E2E_MODE: 'websql',
        //   },
        //   console: 'integratedTerminal',
        //   skipFiles: ['<node_internals>/**'],
        //   smartStep: true,
        // },
        // {
        //   name: 'E2E: Electron',
        //   type: 'node',
        //   request: 'launch',
        //   program: '${workspaceFolder}/node_modules/@playwright/test/cli.js',
        //   args: ['test', '--project=electron', '--debug'],
        //   env: {
        //     TAON_E2E_MODE: 'electron',
        //   },
        //   console: 'integratedTerminal',
        //   skipFiles: ['<node_internals>/**'],
        //   smartStep: true,
        // },

        //#endregion
      ];
    };
    //#endregion

    //#region tempalte start normal nodejs server
    const templateForServer = (
      serverChild: Project,
      clientProject: Project,
      additionalEntrypointId?: number | undefined,
    ) => {
      // const backendPort = 4000;

      const startServerTemplate = {
        type: 'node',
        ...this.commonProps,
        request: 'launch',
        name: `${DEBUG_WORD} ${
          additionalEntrypointId
            ? `Server ${additionalEntrypointId}`
            : 'Server for app.ts'
        }`,
        program: '${workspaceFolder}/run.js',
        cwd: void 0,
        args: [
          TAON_LOCAL_DEV_STRING,
          ...(additionalEntrypointId
            ? [`additionalEntrypointId=${additionalEntrypointId}`]
            : []),
          // `port=${backendPort}`
        ],
        outFiles,
        sourceMapPathOverrides,
        // "outFiles": ["${workspaceFolder}/dist/**/*.js"], becouse of this debugging inside node_moudles
        // with compy manager created moduels does not work..
        runtimeArgs: this.__vscodeLaunchRuntimeArgs,
      };
      if (serverChild.name !== clientProject.name) {
        let cwd = '${workspaceFolder}' + `/../ ${serverChild.name}`;

        startServerTemplate.program = cwd + '/run.js';
        startServerTemplate.cwd = cwd;
      }
      if (
        serverChild.location === clientProject.location &&
        serverChild.framework.isStandaloneProject
      ) {
        // startServerTemplate.name = `${startServerTemplate.name} Standalone`
      } else {
        startServerTemplate.name = `${startServerTemplate.name} '${serverChild.name}' for '${clientProject.name}'`;
      }
      // startServerTemplate.args.push(
      //   `--ENVoverride=${encodeURIComponent(
      //     JSON.stringify(
      //       {
      //         clientProjectName: clientProject.name,
      //       } as Partial<EnvOptions>,
      //       null,
      //       4,
      //     ),
      //   )} `,
      // );
      return startServerTemplate;
    };
    //#endregion

    //#region electron
    const startElectronServeTemplate = (remoteDebugElectronPort: number) => {
      return {
        name: `${DEBUG_WORD} Electron`,
        type: 'node',
        ...this.commonProps,
        request: 'launch',
        protocol: 'inspector',
        cwd: '${workspaceFolder}',
        runtimeExecutable: '${workspaceFolder}/node_modules/.bin/electron',
        trace: 'verbose',
        runtimeArgs: [
          '--serve',
          '.',
          `--remote-debugging-port=${remoteDebugElectronPort}`, // 9876
          `--TAON_LOCAL_DEV`,
        ],
        outFiles,
        sourceMapPathOverrides,
        windows: {
          runtimeExecutable:
            '${workspaceFolder}/node_modules/.bin/electron.cmd',
        },
      };
    };
    //#endregion

    //#region handle standalone or worksapce child

    configurations = [
      // startNodemonServer()
      ...templateForVite(),
    ];

    const servers = [];

    servers.push(templateForServer(this.project, this.project));
    _.times(this.project.taonJson.numOfAdditionalEntrypointsForAppTs, n => {
      servers.push(templateForServer(this.project, this.project, n + 1));
    });

    configurations.push(...servers);
    // configurations.push(startNgServeTemplate(9000, void 0, false));
    // const key =;
    const portForElectronDebugging = await this.project.registerAndAssignPort(
      `electron debugging port`,
      {
        startFrom: 9876,
      },
    );
    configurations.push(startElectronServeTemplate(portForElectronDebugging));

    if (servers.length >= 2) {
      compounds.push({
        name: `${DEBUG_WORD} All Server`,
        stopAll: true,
        configurations: [...servers.map(c => c.name)],
      });
    }

    if (servers.length >= 2) {
      compounds.push({
        name: `${DEBUG_WORD} All Additional Server`,
        stopAll: true,
        configurations: [
          ...servers.filter(c => c.args?.length > 0).map(c => c.name),
        ],
      });
    }

    const portForCliDebugging = await this.project.registerAndAssignPort(
      `cli debugging port`,
      {
        startFrom: 9229,
      },
    );

    configurations.push(templateAttachProcess(portForCliDebugging));

    configurations.push(...templatesVscodeExConfig);

    //#endregion

    this.project.writeJson('.vscode/launch.json', {
      version: '0.2.0',
      configurations,
      compounds,
    });

    configurations.forEach(c => {
      // c.outFiles = ['${workspaceFolder}/dist/**/*.js', '!**/node_modules/**'];
      delete c.outFiles;
      delete c.runtimeExecutable;
      delete c.sourceMapPathOverrides;
      if (c.name === `${DEBUG_WORD} Electron`) {
        c.runtimeArgs[2] = `--remote-debugging-port=${DEFAULT_PORT.DEBUGGING_ELECTRON}`; // 9876
      }
      if (c.request === 'attach') {
        c.port = DEFAULT_PORT.DEBUGGING_CLI_TOOL;
      }
    });

    this.project.writeFile(
      `.vscode/${TaonGeneratedFiles.LAUNCH_BACKUP_JSONC}`,
      `${THIS_IS_GENERATED_INFO_COMMENT}\n` +
        `${JSON.stringify(
          {
            version: '0.2.0',
            configurations,
            compounds,
          },
          null,
          2,
        )}` +
        `\n${THIS_IS_GENERATED_INFO_COMMENT}`,
    );
    //#endregion

    //#endregion
  }
  //#endregion

  //#region vscode launch.json runtime args
  get __vscodeLaunchRuntimeArgs() {
    //#region @backendFunc
    return [
      // '--nolazy',
      // '-r',
      // 'ts-node/register',
      // // needs to be for debugging from node_modules
      '--preserve-symlinks',
      // // "--preserve-symlinks-main",NOT WORKING
      // '--experimental-worker',
    ];
    //#endregion
  }
  //#endregion

  //#region get out files for debugging
  /**
   * for debugging node_modules
   * get out files for debugging
   */
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  getOutFiles(allIsomorphicPackagesFromMemory: string[]) {
    //#region @backendFunc
    return [
      `\${workspaceFolder}/${distMainProject}/**/*.js`,
      // '!**/node_modules/**',
      // TODO this allow debugging thir party modules.. but it is not reliable

      ...allIsomorphicPackagesFromMemory
        .filter(f => this.project.name !== f) // TODO or other names of this project
        .map(packageName => {
          const p = this.project.pathFor([
            nodeModulesMainProject,
            packageName,
            sourceLinkInNodeModules,
          ]);
          return Helpers.isExistedSymlink(p)
            ? `${dirnameFromSourceToProject(p)}/${distMainProject}/${whatToLinkFromCoreDeepPart}/**/*.js`.replace(
                /\/\//g,
                '/',
              )
            : void 0;
        })
        .filter(f => !!f),
    ];
    //#endregion
  }
  //#endregion

  //#region get source map path overrides
  getSourceMapPathOverrides(allIsomorphicPackagesFromMemory: string[]) {
    //#region @backendFunc
    const sourceMapPathOverrides = {};
    allIsomorphicPackagesFromMemory
      .filter(f => this.project.name !== f) // TODO or other names of this project
      .forEach(packageName => {
        const p = this.project.pathFor([
          nodeModulesMainProject,
          packageName,
          sourceLinkInNodeModules,
        ]);
        if (!Helpers.isExistedSymlink(p)) {
          return;
        }
        const realPathToPackage = dirnameFromSourceToProject(p);

        // Somehow this work if debuggable path
        sourceMapPathOverrides[
          `*/${path.basename(realPathToPackage)}/${whatToLinkFromCore}/*`
        ] =
          `\${workspaceFolder}/${nodeModulesMainProject}/${packageName}/${sourceLinkInNodeModules}/*`;

        // that thing should work
        // sourceMapPathOverrides[`${realPathToPackage}/${whatToLinkFromCore}/*`] =
        //   `\${workspaceFolder}/node_modules/${packageName}/source/*`;

        // that was goog long time ago - when first good debugging made with chat gpt
        // sourceMapPathOverrides[`${realPathToPackage}/src/lib/*`] =
        //   `\${workspaceFolder}/node_modules/${packageName}/source/lib/*`;
      });

    return sourceMapPathOverrides;
    //#endregion
  }
  //#endregion

  //#region vscode all file template files
  get __vscodeFileTemplates(): string[] {
    //#region @backendFunc
    if (this.project.framework.frameworkVersionAtLeast('v2')) {
      return [];
    }
    return [];
    //#endregion
  }
  //#endregion

  //#region get vscode bottom color
  getVscodeBottomColor(): string {
    let overrideBottomColor =
      this.project?.parent?.taonJson.isOrganization &&
      this.project.framework.isContainerChild
        ? this.project?.parent.getValueFromJSONC(
            '.vscode/settings.json',
            `['workbench.colorCustomizations']['statusBar.background']`,
          )
        : void 0;

    return overrideBottomColor;
  }
  //#endregion

  //#region refresh colors in settings for org and children
  refreshColorsInSettings(): void {
    super.refreshColorsInSettings();
    if (this.project.taonJson.isOrganization) {
      this.project.children.forEach(child => {
        child.vsCodeHelpers.refreshColorsInSettings();
      });
    }
  }
  //#endregion

  //#region get basic settings
  async getBasicSettins(): Promise<object> {
    //#region @backendFunc
    const settings = await super.getBasicSettins();
    // console.log({ settings });
    frameworkBuildFolders.forEach(f => {
      settings['search.exclude'][f] = true;
    });

    settings['search.exclude'][`${srcMainProject}/${appAutoGenDocsMd}`] = true;
    settings['search.exclude'][`${srcMainProject}/${appAutoGenJs}`] = true;
    settings['search.exclude'][`**/${srcMainProject}/${appAutoGenDocsMd}`] =
      true;
    settings['search.exclude'][`**/${srcMainProject}/${appAutoGenJs}`] = true;
    settings['search.exclude'][`${mainProjectSubProjects}`] = true;
    return settings;
    //#endregion
  }
  //#endregion
}
