import { walk } from 'lodash-walk-object/src';
import { _ } from 'tnp-core/src';

import { EnvOptions } from './options';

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
