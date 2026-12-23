//#region imports

import { TaonTempDatabasesFolder, TaonTempRoutesFolder } from 'taon/src';
import {
  config,
  dockerTemplates,
  dotTaonFolder,
  extForStyles,
  fileName,
  folderName,
  taonContainers,
  tnpPackageName,
  UtilsEnv,
} from 'tnp-core/src';
import { CoreModels, fse } from 'tnp-core/src';
import { _, UtilsOs } from 'tnp-core/src';
import { crossPlatformPath, path, Utils } from 'tnp-core/src';

import { CURRENT_PACKAGE_VERSION } from './build-info._auto-generated_';
import type { EnvOptions } from './options';
import { DeploymentReleaseData } from './project/abstract/taon-worker/deployments/deployments.models';

// import type { Project } from './project/abstract/project';
//#endregion

export const buildArgs = {
  build: 'build',
  buildWatch: 'build:watch',
  app: 'app',
  appNormal: 'app:normal',
  appWebsql: 'app:websql',
  appCloudflare: 'app:cloudflare',
  appElectron: 'app:electron',
  release: 'release',
  releaseLocal: 'release:local',
  releaseAutp: 'release:auto',
};

export const whatToLinkFromCore: 'src' | 'src/lib' = 'src/lib';
// export const whatToLinkFromCore: 'src' | 'src/lib' = 'src/lib';

/**
 *  '' - when whatToLinkFromCore is src
 *  'lib' - when whatToLinkFromCore is src/lib
 *  'deep/folder' - when whatToLinkFromCore is src/deep/folder
 */
export const whatToLinkFromCoreDeepPart =
  whatToLinkFromCore === ('src' as any)
    ? ''
    : (whatToLinkFromCore as string).replace('src/', '');

export const keysMap = {
  destinationDomain: 'dn',
  projectName: 'pn',
  releaseType: 'rt',
  version: 'ver',
  envName: 'enm',
  envNumber: 'enu',
  targetArtifact: 'ta',
} as Required<{ [key in keyof DeploymentReleaseData]: string }>;

export const dirnameFromSourceToProject = (linkToSource: string): string => {
  const orgParamLinkAbs = linkToSource;
  linkToSource = fse.realpathSync(linkToSource);
  linkToSource = crossPlatformPath(linkToSource);
  const orgRealLinkToSource = linkToSource;
  const howManyDirname = whatToLinkFromCore.split('/').length;
  _.times(howManyDirname, n => {
    // console.log(`dirname action ${n}/${howManyDirname}`);
    linkToSource = crossPlatformPath(path.dirname(linkToSource));
  });
  linkToSource = crossPlatformPath(linkToSource);
  // console.log({ linkToSource, orgRealLinkToSource, howManyDirname });

  if (path.basename(linkToSource) === 'src') {
    // console.log(`FIXING NOT PROPER LINK TO SOURCE ${orgParamLinkAbs}`);
    linkToSource = crossPlatformPath(path.dirname(linkToSource));
    // if (whatToLinkFromCore === 'src') {
    //   try {
    //     fse.unlinkSync(orgParamLinkAbs);
    //   } catch (error) {}
    //   Helpers.createSymLink(
    //     crossPlatformPath([linkToSource, whatToLinkFromCore]),
    //     orgParamLinkAbs,
    //   );
    // }

    // linkToSource = crossPlatformPath(path.dirname(linkToSource));
  }

  return linkToSource;
};

export const DUMMY_LIB = '@lib';

export const DOCKER_COMPOSE_FILE_NAME = 'docker-compose.yml';
export const DOCKER_FOLDER = 'docker';
export const BASE_TEMP_DOCKER_FOLDER = 'tmp-docker';

export const DOCKER_TEMPLATES = 'docker-templates';

export const ACTIVE_CONTEXT = 'ACTIVE_CONTEXT';

export const friendlyNameForReleaseAutoConfigIsRequired = false;

export const iconVscode128Basename = 'icon-vscode.png';

export const startJsFromBin = 'start.js';
export const startTsFromLib = 'start-cli.ts';

export const taonIgnore = '@taon' + '-' + 'ignore';

export const DEBUG_WORD = 'Run'; //'Debug/Start';

export const GENERATE_CMD_COPY_TO_AI = 'generate-cmd-copy-to-ai';

export const scriptsCommands = [
  'taon init',
  'taon start',
  'taon build:lib',
  'taon build:watch:lib',
  'taon build:watch:app',
  'taon build:watch:electron',
  'taon docs',
  'taon docs:watch',
  'taon clear',
  'taon release',
  'taon release:auto',
  'taon release:install:locally',
  'taon migration:create',
  'taon migration:run',
  'taon migration:revert',
  'taon vscode:temp:show',
  'taon vscode:temp:hide',
];

export const THIS_IS_GENERATED_STRING = `THIS FILE IS GENERATED - DO NOT MODIFY`;
export const THIS_IS_GENERATED_INFO_COMMENT = `// ${THIS_IS_GENERATED_STRING}`;

export const defaultLicenseVscodePlugin = 'MIT';

export const OVERRIDE_FROM_TNP = [
  'activationEvents',
  'author',
  'bugs',
  'categories',
  'description',
  'engines',
  'homepage',
  'keywords',
  'license',
  'private',
  'repository',
  'scripts',
];

export const startSpinner = 'start-spinner';
export const stopSpinner = 'stop-spinner';
export const failSpinner = 'fail-spinner';
export const succeedSpinner = 'succeed-spinner';

export const USE_IN_HOST_CONFIG_FULL_CONTEXT_PATH = false;

export const MIGRATION_CONST_PREFIX = 'MIGRATIONS_CLASSES_FOR_';

let taonUsingBundledCliMode = false;

//#region @backend
// @ts-ignore
taonUsingBundledCliMode = !!global.taonUsingBundledCliMode;
//#endregion

export { taonUsingBundledCliMode };

export const UNIT_TEST_TIMEOUT = 30000;
export const INTEGRATION_TEST_TIMEOUT = 30000;

export const USE_MIGRATIONS_DATA_IN_HOST_CONFIG = false;

export const COMPILATION_COMPLETE_LIB_NG_BUILD =
  'Compilation complete. Watching for file changes';

export const COMPILATION_WATCHING_STARTED = 'Watching for file changes';

export const COMPILATION_COMPLETE_APP_NG_SERVE = 'Compiled successfully';

export const COMPILATION_COMPLETE_TSC =
  'Found 0 errors. Watching for file changes';

// TODO get this from cli, global
export const DEFAULT_FRAMEWORK_VERSION =
  `v${CURRENT_PACKAGE_VERSION.split('.')[0]}` as CoreModels.FrameworkVersion;

export { globalSpinner } from 'tnp-core/src';

/**
 * Prevents taon from checking core container when
 * calling itself from child process
 */
export const skipCoreCheck = '--skipCoreCheck';

export const argsToClear = [
  'websql',
  'serveApp',
  'skipNodeModules',
  'skipSmartContainerDistInit',
  'copyto',
  'port',
  'branding',
  'struct',
  'verbose',
];

export const watcherPrefix = '-watcher';

export const verbosePrefix = '-verbose';
export const taonNonInteractiveModePrefix = '-taonNonInteractive';

export const taonSkipEmitTerminalProgressPrefix =
  '-taonSkipEmitTerminalProgress';

export const spinnerPrefix = '-spinner';
export const oldBuildModePrefix = '-oldBuildMode';
export const oldBuildModePrefixShort = '-obm';
export const websqlPrefix = '-websql';

export const folder_shared_folder_info = 'shared_folder_info.txt';
export const taonConfigSchemaJsonStandalone =
  'taon-config-standalone.schema.json';

export const taonConfigSchemaContainerJson =
  'taon-config-container.schema.json';

export const taonConfigSchema = 'taon-config.schema.json';

export const TEMP_DOCS = 'tmp-documentation';

export const APP_TYPE_TAON = {
  NORMAL: 'NORMAL',
  CLOUDFLARE: 'CLOUDFLARE',
  WEBSQL: 'WEBSQL',
  ELECTRON: 'ELECTRON',
  MOBILE: 'MOBILE',
} as const;

const libsAppPortsFolder = 'libs-apps-ports';

export const tmp_E2E_PORTS_KEYS_REL_PATH = Object.keys(APP_TYPE_TAON).reduce(
  (a, key) => {
    return {
      ...a,
      [key]: `${dotTaonFolder}/${libsAppPortsFolder}/E2E_PORT_${key}`,
    };
  },
  {},
) as {
  [key in keyof typeof APP_TYPE_TAON]: string;
};

export const HOST_BACKEND_PORT = 'HOST_BACKEND_PORT';
export const tmp_HOST_BACKEND_PORT = `${dotTaonFolder}/${libsAppPortsFolder}/${HOST_BACKEND_PORT}`;

export const FRONTEND_WEBSQL_APP_PORT = 'FRONTEND_WEBSQL_APP_PORT';
export const tmp_FRONTEND_WEBSQL_APP_PORT = `${dotTaonFolder}/${libsAppPortsFolder}/${FRONTEND_WEBSQL_APP_PORT}`;

export const FRONTEND_NORMAL_APP_PORT = 'FRONTEND_NORMAL_APP_PORT';
export const tmp_FRONTEND_NORMAL_APP_PORT = `${dotTaonFolder}/${libsAppPortsFolder}/${FRONTEND_NORMAL_APP_PORT}`;

export const FRONTEND_CLOUDFLARE_APP_PORT = 'FRONTEND_CLOUDFLARE_APP_PORT';
export const tmp_FRONTEND_CLOUDFLARE_APP_PORT = `${dotTaonFolder}/${libsAppPortsFolder}/${FRONTEND_CLOUDFLARE_APP_PORT}`;

export const FRONTEND_NORMAL_ELECTRON_PORT = 'FRONTEND_NORMAL_ELECTRON_PORT';
export const tmp_FRONTEND_NORMAL_ELECTRON_PORT = `${dotTaonFolder}/${libsAppPortsFolder}/${FRONTEND_NORMAL_ELECTRON_PORT}`;

export const DEFAULT_PORT = {
  DIST_SERVER_DOCS: 4000,
  APP_BUILD_LOCALHOST: 4200,
  SERVER_LOCALHOST: 4100,
  DEBUGGING_CLI_TOOL: 9222,
  DEBUGGING_ELECTRON: 9888,
};

export const docsRoutes = 'docs.routes.ts';
export const docsConfigJsonFileName = 'docs-config.jsonc';
/**
 * @deprecated not needed, everything in taon.jsonc for docs generation
 */
export const docsConfigSchema = 'docs-config.schema.json';
export const customDefaultCss = 'custom-default.css';
export const customDefaultJs = 'custom-default.js';

export const frameworkBuildFolders = Utils.uniqArray([
  'firedev',
  'taon',
  'tnp',
  `${config.frameworkName}`,
])
  .filter(f => !!f)
  .map(f => `.${f}`);

export const envTs = 'env.ts';

export const environmentsFolder = 'environments';

export const tmpEnvFolder = 'tmp-env';

export const coreRequiredEnvironments = [
  '__',
  'prod',
] as UtilsEnv.EnvironmentNameTaon[];

/**
 * @deprecated not needed probably
 */
export const result_packages_json = 'result-packages.json';

export const readmeMdMainProject = 'README.md';

export const tmpIsomorphicPackagesJson = 'tmp-isomorphic-packages.json';

/**
 * If exist - copy manager will clean copy bundled package to destinations
 */
export const tmpAlreadyStartedCopyManager = 'tmp-already-started-copy-manager'; // not for prod

export const tmpAllAssetsLinked = 'tmp-all-assets-linked'; // not for prod

/**
 * Destination place for all taon processes (tsc, ng build, etc)
 * From this folder code is copied to final destinations node_modules
 */
export const tmpLocalCopytoProjDist = 'tmp-local-copyto-proj-dist'; // not for prod

/**
 * Folder where tmpSrdDist code is cutted file by file before publishing
 */
export const tmpCutReleaseSrcDist = 'tmp-cut-release-src-dist'; // not for prod

/**
 * Folder where tmpSrdDist code is cutted file by file before publishing (websql version)
 */
export const tmpCutReleaseSrcDistWebsql = 'tmp-cut-release-src-dist-websql'; // not for prod

/**
 * Temporary folder for base href overwrite during build
 * (taon library build sets it)
 */
export const tmpBaseHrefOverwrite = 'tmp-base-href-overwrite';

/**
 * Temporary folder for vscode project files
 */
export const tmpVscodeProj = `tmp-vscode-proj`;

/**
 * Taon code transformed for backend
 */
export const tmpSourceDist = 'tmp-source-dist'; // ok for prod

export const tmpSourceEsmDist = 'tmp-source-esm-dist'; // ok for prod

/**
 * Taon code transformed for backend in websql mode
 * (this code is probably never used)
 */
export const tmpSourceDistWebsql = 'tmp-source-dist-websql'; // ok for prod

/**
 * Taon code transformed for browser
 */
export const tmpSrcDist = 'tmp-src-dist'; // ok for prod
/**
 * Taon code transformed for browser in websql mode
 */
export const tmpSrcDistWebsql = 'tmp-src-dist-websql'; // ok for prod

/**
 * Taon code transformed for browser (angular app uses this)
 */

export const tmpSrcAppDist = 'tmp-src-app-dist'; // ok for prod

/**
 * Taon code transformed for browser (angular app in websql uses this)
 */
export const tmpSrcAppDistWebsql = 'tmp-src-app-dist-websql'; // ok for prod

export const defaultConfiguration = 'defaultConfiguration';

export const mainProjectSubProjects = 'sub-projects';

export enum TempalteSubprojectType {
  TAON_STRIPE_CLOUDFLARE_WORKER = 'taon-stripe-cloudflare-worker',
  TAON_YT_CLOUDFLARE_WORKER = 'taon-yt-cloudflare-worker',
  TAON_EMAIL_CLOUDFLARE_WORKER = 'taon-email-cloudflare-worker',
  TAON_CUSTOM_CLOUDFLARE_WORKER = 'taon-custom-worker',
}

export const TempalteSubprojectTypeArr: TempalteSubprojectType[] = [
  TempalteSubprojectType.TAON_STRIPE_CLOUDFLARE_WORKER,
  TempalteSubprojectType.TAON_YT_CLOUDFLARE_WORKER,
  TempalteSubprojectType.TAON_EMAIL_CLOUDFLARE_WORKER,
  TempalteSubprojectType.TAON_CUSTOM_CLOUDFLARE_WORKER,
];

export const groupsFolder = 'groups';

export enum TempalteSubprojectGroup {
  KEY_VALUE_FAST_WORKER_DATABASE = 'key-value-fast-worker-database',
  CUSTOM_WORKERS = 'custom-workers',
}

export const TempalteSubprojectTypeGroup = {
  [TempalteSubprojectType.TAON_STRIPE_CLOUDFLARE_WORKER]:
    TempalteSubprojectGroup.KEY_VALUE_FAST_WORKER_DATABASE,
  [TempalteSubprojectType.TAON_YT_CLOUDFLARE_WORKER]:
    TempalteSubprojectGroup.KEY_VALUE_FAST_WORKER_DATABASE,
  [TempalteSubprojectType.TAON_EMAIL_CLOUDFLARE_WORKER]:
    TempalteSubprojectGroup.KEY_VALUE_FAST_WORKER_DATABASE,
  [TempalteSubprojectType.TAON_CUSTOM_CLOUDFLARE_WORKER]:
    TempalteSubprojectGroup.CUSTOM_WORKERS,
};

/**
 * template folders from isomorphic lib
 */
export enum TemplateFolder {
  /**
   * Core project for angular app webapp, library and electron app
   */
  templateApp = 'template-app',

  templatesSubprojects = 'templates-subprojects',

  /**
   * @deprecated
   * Core project angular library
   */
  // templateLib = 'template-lib',

  /**
   * @deprecated
   * Core project template for electron app
   */
  // templateElectron = 'template-electron',
}

export enum AngularJsonTaskName {
  ANGULAR_APP = 'app',
  ELECTRON_APP = 'angular-electron',
}

export enum CoreAssets {
  sqlWasmFile = 'sql-wasm.wasm',
  mainFont = 'flUhRq6tzZclQEJ-Vdg-IuiaDsNcIhQ8tQ.woff2',

  mainFont2 = 'kJF1BvYX7BgnkSrUwT8OhrdQw4oELdPIeeII9v6oDMzByHX9rA6RzaxHMPdY43zj-jCxv3fzvRNU22ZXGJpEpjC_1v-p_4MrImHCIJIZrDCvHOej.woff2',
}

export const dockerTemplatesFolder = 'docker-templates';

export enum DockerTemplatesFolders {
  ANGULAR_APP_NODE = 'angular-app-node',
  ANGULAR_APP_SSR_NODE = 'angular-app-ssr-node',
  BACKEND_APP_NODE = 'backend-app-node',
  DATABASE_MYSQL = 'database-mysql',
}

export enum CoreNgTemplateFiles {
  sqlJSLoaderTs = 'sqljs-loader.ts',
  SERVER_TS = 'server.ts',
  JEST_CONFIG_JS = 'jest.config.js',
  SETUP_JEST_TS = 'setupJest.ts',
  JEST_GLOBAL_MOCKS_TS = 'jestGlobalMocks.ts',
  NG_PACKAGE_JSON = 'ng-package.json',
  PACKAGE_JSON = 'package.json', // fileName.package_json,
  ANGULAR_JSON = 'angular.json', // fileName.angular_json,
  INDEX_HTML_NG_APP = 'index.html',
  FAVICON_ICO = 'favicon.ico',
  WEBMANIFEST_JSON = 'manifest.webmanifest',
}

export enum TaonGeneratedFiles {
  BUILD_INFO_MD = 'BUILD-INFO.md',
  BUILD_STATUS_MD = 'BUILD-STATUS.md',
  build_info_generated_ts = 'build-info._auto-generated_.ts',
  index_generated_ts = 'index._auto-generated_.ts',
  BUILD_INFO_AUTO_GENERATED_JS = 'build-info._auto-generated_.js',
  MIGRATIONS_INFO_MD = 'migrations-info.md',
  TESTS_FOLDER_INFO_MD = 'tests-folder-info.md',
  SHARED_FOLDER_INFO_TXT = 'shared_folder_info.txt',
  APP_HOSTS_TS = 'app.hosts.ts',
  LAUNCH_JSON = 'launch.json',
  /**
   * @deprecated use LAUNCH_BACKUP_JSONC
   */
  LAUNCH_BACKUP_JSON = 'launch-backup.json',
  LAUNCH_BACKUP_JSONC = 'launch-backup.jsonc',
  VARS_SCSS = 'vars.scss',
  LIB_INFO_MD = 'lib-info.md',
  APP_FOLDER_INFO_MD = 'app-folder-info.md',
}

export const DS_Store = '.DS_Store';

export enum TaonGeneratedFolders {
  ENV_FOLDER = 'env',
  COMPILED = 'compiled',
}

export const splitNamespacesJson = 'split-namespaces.json';

export const reExportJson = 're-export.json';

// export const tailwindscsimport = `@${'imp' + 'ort'} "tailwindcss";`;

export const tailwindscsimportSourceNone = `@${'imp' + 'ort'} "tailwindcss" source(none);`;

export const tailwindScssImportRegex = /@import\s+["']tailwindcss["']\s*;?/;

export const tailwindScssImportRegexGlobal =
  /@import\s+["']tailwindcss["']\s*;?/g;

/**
 * Main project /dist folder
 */
export const nodeModulesMainProject = folderName.node_modules;

export const nodeModulesSubPorject = folderName.node_modules;

/**
 * Main project /dist-nocutsrc folder (d.ts files without code cutting)
 */
export const distNoCutSrcMainProject = `dist-nocutsrc`;

/**
 * Main project /dist folder
 */
export const distMainProject = folderName.dist;

/**
 * Vscode project dist folder
 */
export const distVscodeProj = folderName.dist;

/**
 * Electron project dist folder
 */
export const distElectronProj = folderName.dist;

/**
 * Normal angular app build
 */
export const distFromNgBuild = folderName.dist;
export const distFromWorkerBuild = folderName.dist;

export const distEsm = 'dist-esm';

export const libEsm = 'lib-esm';

export const fullDts = 'full-dts';

/**
 * Dist from sass loader
 */
export const distFromSassLoader = folderName.dist;

export const electronNgProj = 'electron';

export const combinedDocsAllMdFilesFolder = `allmdfiles`;

export const allDocsIndexDataFileTs = 'all-docs-index-data.ts';

/**
 * Vscode project dist folder
 */
export const outVscodeProj = folderName.out;

/**
 * Main project /docs folder
 */
export const docsMainProject = folderName.docs;

/**
 * Main project /bin folder
 */
export const binMainProject = folderName.bin;

/**
 * Main project /src folder
 */
export const srcMainProject = folderName.src;

/**
 * src from template proxy project
 */
export const srcNgProxyProject = folderName.src;

/**
 * each taon import ends with /src
 */
export const srcFromTaonImport = folderName.src;

/**
 * each taon import ends with /src
 */
export const srcDtsFromNpmPackage = 'src.d.ts';

export const srcJSFromNpmPackage = 'src.js';

export const myLibFromNgProject = 'my-lib';

export const externalLibsFromNgProject = 'external-libs';

/**
 * projects/my-lib form angular lib template
 */
export const projectsFromNgTemplate = folderName.projects;

/**
 * @deprecated special place in standalone project for projects
 */
export const projectsFromMainProject = folderName.projects;

/**
 * Main project app folder from /src/app folder
 */
export const appFromSrc = folderName.app;

/**
 * Generated app inside angular app (comes from /src/app folder)
 */
export const appFromSrcInsideNgApp = folderName.app;

export const libTypeString = folderName.lib;

export const browserTypeString = folderName.browser;

export const websqlTypeString = folderName.websql;

/**
 * Main project lib folder from /src/lib folder
 */
export const libFromSrc = folderName.lib;

/**
 * Lib from taon import
 */
export const libFromImport = folderName.lib;

export const libEsmFromImport = `lib-esm`;

/**
 * Lib from dist/lib
 */
export const libFromCompiledDist = folderName.lib;

/**
 * Lib from npm packages
 */
export const libFromNpmPackage = folderName.lib;

/**
 * lib from ng projects
 */
export const libFromNgProject = folderName.lib;

/**
 * Main project tests folder from /src/tests folder
 */
export const testsFromSrc = folderName.tests;

/**
 * Main project assets from /src/assets folder
 */
export const assetsFromSrc = folderName.assets;

/**
 * Assets stored in taon isomorphic npm package with
 */
export const assetsFromNpmLib = folderName.assets;

/**
 * Main project assets from /tmp-*\/src/assets folder
 */
export const assetsFromTempSrc = folderName.assets;

/**
 * Assets from ng template project
 */
export const assetsFromNgProj = folderName.assets;

/**
 * Assets from npm package
 */
export const assetsFromNpmPackage = folderName.assets;

/**
 * Shared from assets from /src/assets/shared folder
 */
export const sharedFromAssets = folderName.shared;

/**
 * Generated folder in assets from /src/assets/generated folder
 */
export const generatedFromAssets = folderName.generated;

export const generatedDocsFromMd = 'generated-docs-from-md-files';

export const apiGraphJson = 'api-graph.json';

/**
 * Generated pwa assets from /src/assets/generated/pwa folder
 */
export const pwaGeneratedFolder = 'pwa';

/**
 * Generated assets-for folder
 */
export const assetsFor = 'assets-for';

/**
 * @deprecated it was probably needed for old container build
 * Folder for all browser libs
 */
export const libs = folderName.libs;

export enum BundledFiles {
  CNAME = 'CNAME',
  README_MD = 'README.md',
  CLI_README_MD = 'CLI-README.md',
  INDEX_HTML = 'index.html',
}

export enum AngularJsonAppOrElectronTaskName {
  developmentSsr = 'development',
  productionSsr = 'production',
  developmentStatic = 'development-static',
  productionStatic = 'production-static',
}

export const AngularJsonAppOrElectronTaskNameResolveFor = (
  envOptions: EnvOptions,
): AngularJsonAppOrElectronTaskName => {
  if (envOptions.build.websql || !envOptions.build.ssr) {
    if (!envOptions.build.watch && !!envOptions.release.releaseType) {
      return AngularJsonAppOrElectronTaskName.productionStatic;
    } else {
      return AngularJsonAppOrElectronTaskName.developmentStatic;
    }
  } else {
    if (!envOptions.build.watch && !!envOptions.release.releaseType) {
      return AngularJsonAppOrElectronTaskName.productionSsr;
    } else {
      return AngularJsonAppOrElectronTaskName.developmentSsr;
    }
  }
};

export enum AngularJsonLibTaskName {
  development = 'development',
  production = 'production',
}

export const AngularJsonLibTaskNameResolveFor = (
  envOptions: EnvOptions,
): AngularJsonLibTaskName => {
  if (!envOptions.build.watch && !!envOptions.release.releaseType) {
    return AngularJsonLibTaskName.production;
  } else {
    return AngularJsonLibTaskName.development;
  }
};

export enum BundledDocsFolders {
  VERSION = 'version',
}

export enum TaonCommands {
  NPM_RUN_TSC = 'npm-run tsc',
  NPM_RUN_TSCGO = 'npm-run tsgo',
  NPM_RUN_NG = 'npm-run ng',
  NG = 'ng',
}

export const appTsFromSrc = 'app.ts';

export const globalTypingsDTsSrc = 'global-typings.d.ts';

export const appAutoGenDocsMd = 'app.auto-gen-docs.md';

export const appAutoGenJs = 'app.auto-gen-ver.js';
export const appJsBackend = 'app.js';

export const appScssFromSrc = 'app.scss';

export const globalScssFromSrc = 'global.scss';
export const importsHtmlFromSrc = 'imports.html';

export const ngProjectStylesScss = 'styles.scss';

export const ngProjectTailwindCss = 'tailwind.css';

export const appElectronTsFromSrc = 'app.electron.ts';

export const appCloudflareTsFromSrc = 'app.cloudflare.ts';

export const appVscodeTsFromSrc = 'app.vscode.ts';

export const appVscodeJSFromBuild = 'app.vscode.js';

export const LANG_IMPORT = 'LANG_IM' + 'PORT_MAP';

export enum TaonFileExtension {
  DOT_WORKER_TS = '.worker.ts',
  DOT_CONTEXT_TS = '.context.ts',
}

/**
 * ng build for library from /src/lib
 */
export const tmpLibsForDist = 'tmp-libs-for-dist';
/**
 * ng build for library from /src/lib (websql code)
 */
export const tmpLibsForDistWebsql = 'tmp-libs-for-dist-websql';

/**
 * normal angular app build
 */
export const tmpAppsForDist = 'tmp-apps-for-dist';
/**
 * websql angular app build
 */
export const tmpAppsForDistWebsql = 'tmp-apps-for-dist-websql';
/**
 * electron angular app build
 */
export const tmpAppsForDistElectron = `tmp-apps-for-dist-electron`;

export const tmpAppsForDistElectronWebsql = `tmp-apps-for-dist-websql-electron`;

/**
 * Dummy auto generated /src/index.ts
 */
export const indexTsFromSrc = fileName.index_ts;

/**
 * Entry point for angular lib from /src/lib/index.ts
 */
export const indexTsFromLibFromSrc = fileName.index_ts;

/**
 * Entry point for scss from /src/index.scss
 */
export const indexScssFromSrc = fileName.index_ts;

/**
 * Index for autogenerated migrations /src/migrations/index.ts
 */
export const indexTsFromMigrationsFromSrc = fileName.index_ts;

/**
 * Entry point for scss from /src/lib/index.scss
 */
export const indexScssFromSrcLib = 'index.scss';

/**
 *
 * @param appForLib if true code is for angular (ng server/build) app build, false for lib ng build
 * @param websql if true websql version
 * @returns relative path to temp browser source folder
 */
export function tempSourceFolder(
  appForLib: boolean,
  websql: boolean,
  prod = false,
): string {
  if (appForLib && websql) {
    return tmpSrcAppDistWebsql + (prod ? prodSuffix : '');
  }
  if (appForLib && !websql) {
    return tmpSrcAppDist + (prod ? prodSuffix : '');
  }
  if (!appForLib && websql) {
    return tmpSrcDistWebsql + (prod ? prodSuffix : '');
  }
  if (!appForLib && !websql) {
    return tmpSrcDist + (prod ? prodSuffix : '');
  }
} // ok for prod

export function tempAppForFolder({
  websql,
  electron,
  prod,
}: {
  websql: boolean;
  electron: boolean;
  prod: boolean;
}): string {
  if (!electron && websql) {
    return tmpAppsForDistWebsql + (prod ? prodSuffix : '');
  }
  if (!electron && !websql) {
    return tmpAppsForDist + (prod ? prodSuffix : '');
  }
  if (electron && websql) {
    return tmpAppsForDistElectronWebsql + (prod ? prodSuffix : '');
  }
  if (electron && !websql) {
    return tmpAppsForDistElectron + (prod ? prodSuffix : '');
  }
} // ok for prod

export const ENV_INJECT_COMMENT = '<!--ENV_INJECT-->';
export const isomorphicPackagesJsonKey = 'isomorphicPackages';

export const browserMainProject = folderName.browser;
export const browserFromCompiledDist = folderName.browser;
export const browserNgBuild = folderName.browser;
export const browserWorkerBuild = folderName.browser;
export const browserFromImport = folderName.browser;
export const browserNpmPackage = folderName.browser;
export const websqlMainProject = folderName.websql;

export const websqlFromCompiledDist = folderName.websql;
export const websqlFromImport = folderName.websql;

export const websqlNpmPackage = folderName.websql;

export const clientCodeVersionFolder = [browserMainProject, websqlMainProject];

export const notAllowedAsPacakge = [...clientCodeVersionFolder, assetsFromSrc];

export const MESSAGES = {
  SHUT_DOWN_FOLDERS_AND_DEBUGGERS:
    'Please shut down your code debugger and any open windows from node_modules and press any key...',
};

export const localReleaseMainProject = 'local_release';

export const dotInstallDate = '.install-date';

export const KV_DATABASE_ONLINE_NAME = 'KV_DATABASE_ONLINE_NAME';

export const dotVscodeMainProject = '.vscode';

export const indexTsInSrcForWorker = `src/index.ts`;

export const externalJs = `external.js`;
export const buildDevMinifyJS = `build.dev-minify.js`;
export const buildDevNormalJS = `build.dev-normal.js`;
export const buildJSprod = `build.prod.js`;
export const buildJSprodNoMinify = `build.prod-nominify.js`;

export const wranglerJsonC = `wrangler.jsonc`;

export const packageJsonLockMainProject = fileName.package_lock_json;

export const packageJsonLockSubProject = fileName.package_lock_json;

export const yarnLockMainProject = fileName.yarn_lock;

export const packageJsonMainProject = fileName.package_json;

export const packageJsonSubProject = fileName.package_json;

export const packageJsonNpmLib = fileName.package_json;

export const packageJsonVscodePlugin = fileName.package_json;

export const packageJsonNpmLibAngular = fileName.package_json;

export const packageJsonNgProject = fileName.package_json;

export const packageJsonLibDist = fileName.package_json;

export const tsconfigJsonMainProject = 'tsconfig.json';
export const tsconfigNgProject = 'tsconfig.json';

export const tsconfigSubProject = 'tsconfig.json';

export const tsconfigSpecNgProject = 'tsconfig.spec.json';

// export const tsconfigForUnitTestsNgProject = 'tsconfig.spec-for-unit.json';

export const tsconfigSpecJsonMain = 'tsconfig.spec.json';

/**
 * TODO not used?
 */
export const tsconfigJsonBrowserMainProject = 'tsconfig.browser.json';

export const tsconfigBackendDistJson = 'tsconfig.backend.dist.json';
export const tsconfigBackendEsmDistJson = 'tsconfig.backend-esm.dist.json';

export const tsconfigBackendDistJson_PROD = 'tsconfig.backend.dist.prod.json';
export const tsconfigBackendEsmDistJson_PROD =
  'tsconfig.backend-esm.dist.prod.json';

export const tsconfigForSchemaJson = 'tsconfig-for-schema.json';

export const tsconfigJsonIsomorphicMainProject = 'tsconfig.isomorphic.json';

export const tsconfigJsonJsMapsMainProject = 'tsconfig.jsmaps.json';

export const TS_NOCHECK = '// @ts-nocheck';

export const dotNpmrcMainProject = fileName._npmrc;

export const dotGitIgnoreMainProject = fileName._gitignore;

export const dotNpmIgnoreMainProject = fileName._npmignore;

export const webpackConfigJsMainProject = 'webpack.config.js';

export const esLintCustomRulesMainProject = 'eslint-rules';
export const esLintConfigJsonMainProject = 'eslint.config.ts';
export const vitestConfigJsonBrowserFileName = 'vitest.config-browser.ts';
export const dotAngular = '.angular';
export const vitestConfigAngularSetup = 'vitest.setup-browser.ts';
export const vitestConfigJsonBackend = 'vitest.config-backend.ts';

export const vitestConfigResouecePlugin = 'vitest-angular-resources.plugin.ts';
export const esLintRuleNoNamespaceReExport =
  'eslint-rules/no-namespace-reexport.ts';

export const esLintRuleBrowserImport = 'eslint-rules/browser-imports.ts';

export const runJsMainProject = 'run.js';

export const AgentsMdMainProject = 'AGENTS.md';

export const dotGithubCopilotInstructions = '.github/copilot-instructions.md';
export const dotAI = '.ai';

export const capacitorConfigTs = 'capacitor.config.ts';

export const nativeFolder = 'native';

export const indexDtsMainProject = fileName.index_d_ts;

export const indexDtsNpmPackage = fileName.index_d_ts;

export const indexJSNpmPackage = fileName.index_js;

export const indexJSElectronDist = fileName.index_js;

export const indexProdJs = 'index-prod.js';

export const cliTsFromSrc = 'cli.ts';

export const cliJSNpmPackage = 'cli.js';

export const cliJSMapNpmPackage = 'cli.js.map';

export const cliDtsNpmPackage = 'cli.d.js';

export const indexJsMainProject = fileName.index_js;

export const indexJsMapMainProject = fileName.index_js_map;

export const sourceLinkInNodeModules = folderName.source;

export const tsSourceNodeModules = 'ts-source';

export const resoveRealTsBrowserFolder = (envOptions: EnvOptions): string => {
  if (envOptions.build.websql) {
    return websqlCode + (envOptions.build.prod ? prodSuffix : '');
  }
  return browserCode + (envOptions.build.prod ? prodSuffix : '');
};

export const browserCode = 'browser-code';
export const websqlCode = 'websql-code';

export const taonJsonMainProject = fileName.taon_jsonc;

export const updateVscodePackageJsonJsMainProject =
  'update-vscode-package-json.js';

export const VERIFIED_BUILD_DATA = 'VERIFIED-BUILD-DATA.jsonc';

export interface TaonVerifiedBuild {
  commitHash: string;
  commitName: string;
  commitDate: string | Date;
}

export const baseHrefDocsGen = 'baseHref';

export const baselineProjectName = 'baseline';

export const routes = TaonTempRoutesFolder;

export const databases = TaonTempDatabasesFolder;

export const dotFileTemplateExt = '.filetemplate';

export const dotEnvFile = '.env';

export const suffixLatest = '-latest';
export const prodSuffix = '-prod';

export const releaseSuffix = '-release';

export const debugSuffix = '--debug';

export const debugBrkSuffix = '--debug-brk';

export const inspectSuffix = '--inspect';

export const inspectBrkSuffix = '--inspect-brk';

export const containerPrefix = 'container-';

export const testEnvironmentsMainProject = folderName.testsEnvironments;

export const ONLY_COPY_ALLOWED = [
  // 'background-worker-process',
  'better-sqlite3',
  '.bin',
  '.install-date',
];

/**
 * to prevent lib error when building with asserts
 */
export const TO_REMOVE_TAG = `/${'TO_REMOVE'
  .split('')
  .map(c => _.times(8, () => c).join(''))
  .join('')}`;

export const ERR_MESSAGE_DEPLOYMENT_NOT_FOUND = 'DEPLOYMENT_NOT_FOUND';

export const ERR_MESSAGE_PROJECT_ALREADY_PART_OF_BUILD =
  'PROJECT_ALREADY_PART_OF_BUILD';

export const migrationsFromLib = folderName.migrations;

export const migration_index_autogenerated_ts =
  'migrations_index._auto-generated_.ts';

export const migrationIndexAutogeneratedTsFileRelativeToSrcPath =
  crossPlatformPath([
    libFromSrc,
    migrationsFromLib,
    migration_index_autogenerated_ts,
  ]);

export const debugModeTaonLightWeightWatchMode = false;

export const DEBOUCE_takeLeadOfBuildingDebounce = 500;

export const DEBOUNCE_trigerLeadBuilding = 200;

export const DEBOUNCE_notifyLeaderAboutBuildDone = 200;

export const DEBOUNCE_debouceUpdate = 500;

export const OBSERVER_PARALLELS = true;

export const isMacOSorWindows =
  process.platform === 'darwin' || process.platform === 'win32';

export const skipLightWeightWatcherFor_Cjs = false;

export const endingsStylesComponentsContainers = extForStyles
  .map(c => [`.component${c}`, `.container${c}`])
  .reduce((a, b) => a.concat(b));

export const timestampPrefixComment = '// timestamp';

export const markerStartImport = '<!-- TAON_IMPORTS_HTML_START -->';
export const markerEndImport = '<!-- TAON_IMPORTS_HTML_END -->';
export const removeAngularCacheBeforeCompilation = false;

export const i18nFolder = 'i18n';

export const i18nDataTsFileExt = '.i18n.data.ts';

export const translationTsExt = '.translation.ts';
