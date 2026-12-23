//#region imports
import { TAON_LOCAL_DEV_STRING } from 'taon/src';
import {
  crossPlatformPath,
  fileName,
  Helpers,
  startAsync,
  UtilsExecProc,
  UtilsSecretEnv,
  UtilsTempFolder,
  _,
} from 'tnp-core/src';

import { pingUrl } from '../../../app-utils';
import {
  browserWorkerBuild,
  buildDevMinifyJS,
  buildDevNormalJS,
  buildJSprod,
  buildJSprodNoMinify,
  distFromWorkerBuild,
  externalJs,
  wranglerJsonC,
} from '../../../constants';
import { EnvOptions } from '../../../options';

import { CloudFlareSubProject } from './cloud-flare-project';
import { CloudFlarePorjectsUtils } from './cloud-flare-projects.utils';
//#endregion

export class CloudCustomWorkerProject extends CloudFlareSubProject {
  constructor(...args) {
    // @ts-ignore
    super(...args);

    const browserFolder = crossPlatformPath([
      this.cwdWorker,
      browserWorkerBuild,
    ]);
    if (!Helpers.exists(browserFolder)) {
      Helpers.mkdirp(browserFolder);
    }
  }

  //#region start in dev mode
  async startInDevMode(envOptions: EnvOptions): Promise<void> {
    //#region @backendFunc
    this.wranglerJsonCsetDevMode();
    const masterKey = await this.getMaterKey();
    const ngCloudflareWorkerPort = await this.getWorkerPortNum(envOptions);

    const contextsNames = this.taonParentProject.framework
      .getAllDetectedTaonContexts({
        skipLibFolder: true,
      })
      .map(c => c.contextName);

    Helpers.removeFileIfExists([this.cwdWorker, '.env']);

    const cloudflareBuildFile = envOptions.build.prod
      ? buildJSprod
      : envOptions.release.nodeBackendApp.minify
        ? buildDevMinifyJS
        : buildDevNormalJS;

    Helpers.info(`Using build file: ${cloudflareBuildFile}`);
    await UtilsExecProc.spawnAsync(`npm-run bun run ${cloudflareBuildFile}`, {
      cwd: this.cwdWorker,
      showOutput: true,
      showOutputColor: true,
    }).waitUntilDoneOrThrow({
      successOutputMessage: 'Compilation Done',
    });

    // const taonActionFromParentName = GlobalStorage.get(taonActionFromParent);
    const tempFolder = await UtilsTempFolder.getPath({
      prefix: 'temp-cloudflare',
    });

    Helpers.logInfo(`Using temp folder ${tempFolder}`);

    const command =
      `npm run start -- ` +
      `--var ${TAON_LOCAL_DEV_STRING}:true  ` +
      `--var ${UtilsSecretEnv.MASTER_PASS_KEY}:"${masterKey}" ` +
      `--port ${ngCloudflareWorkerPort} ` +
      `${Helpers.getIsVerboseMode() ? '--log-level debug' : ''} ` +
      ` --persist-to ${tempFolder} `;

    Helpers.info(`Executing command:

      ${command}

      `);

    await startAsync(command, this.cwdWorker, {
      uniqueName: `cloudflare`,
      prefix: true,
      outputLineReplace: line => {
        // console.log({ line });
        if (line.includes('Ready on')) {
          let url = extractWranglerReadyUrl(line);
          if (url) {
            void pingUrl(url, _.first(contextsNames));
          }
        }
        const errorPath = 'at null.<anonymous> (';
        if (line.includes(errorPath)) {
          line = line.replace(
            errorPath,
            `(${this.cwdWorker}/${distFromWorkerBuild}/`,
          );
        }
        return line;
      },
    });
    //#endregion
  }
  //#endregion

  //#region API / get files for branding worker
  public getFilesForBrandingWorker(): CloudFlarePorjectsUtils.FilesForSubProjectBranding[] {
    const filesForBranding: CloudFlarePorjectsUtils.FilesForSubProjectBranding[] =
      [
        ...super.getFilesForBrandingWorker(),
        { relativePath: buildDevMinifyJS },
        { relativePath: buildDevNormalJS },
        { relativePath: buildJSprodNoMinify },
        { relativePath: buildJSprod },
        { relativePath: externalJs },
        { relativePath: wranglerJsonC },
        {
          relativePath: fileName._gitignore,
          beforeSave: (content: string) => {
            if (!content.startsWith(wranglerJsonC)) {
              content = `${wranglerJsonC}\n${content}`;
            }
            content = content.replace('!/browser', '');
            return content;
          },
        },
      ];
    return filesForBranding;
  }
  //#endregion
}

//#region strip ansi
export function stripAnsi(input: string): string {
  return input.replace(
    // ANSI/VT100 escape sequences

    /\x1B(?:[@-_][0-?]*[ -/]*[@-~]|\[[0-?]*[ -/]*[@-~])/g,
    '',
  );
}
//#endregion

//#region extract wrangler ready url
export function extractWranglerReadyUrl(output: string): string | undefined {
  const clean = stripAnsi(output);

  return clean.match(
    /\[wrangler:info\]\s+Ready on\s+(https?:\/\/[^\s]+)/i,
  )?.[1];
}
//#endregion
