//#region imports
import {
  chalk,
  config,
  Helpers,
  path,
  UtilsFilesFoldersSync,
  UtilsOs,
  UtilsSecretEnv,
  UtilsTerminal,
} from 'tnp-core/src';
import { UtilsTypescript } from 'tnp-helpers/src';
import { BaseFeatureForProject } from 'tnp-helpers/src';

import { environmentsFolder, envTs, tmpEnvFolder } from '../../constants';
import { EnvOptions } from '../../options';

import type { Project } from './project';
import { SecretsKeychainController } from './taon-worker/secrets-keychain/secrets-keychain.controller';
//#endregion

interface CallbackTravelFnParam {
  fileAbsPath: string;
  content: string;
  stop: () => void;
}

// @ts-ignore TODO weird inheritance problem
export class SecretEnv extends BaseFeatureForProject<Project> {
  //#region API / has tmp env created
  public get hasTmpEnvCreated(): boolean {
    return Helpers.exists(this.project.pathFor([tmpEnvFolder, envTs]));
  }
  //#endregion

  //#region API / can changes be pushed
  /**
   * Returns false if any EnvOptions function property
   * contains a plaintext secret.
   */
  async anyOrgFileWithSecretFn(): Promise<boolean> {
    //#region @backendFunc
    let hasAnySecretFn = false;

    await this.travelAndModifyOrignalFiles(async ({ content }) => {
      await UtilsTypescript.travelAndModifyFunctionsPropsString({
        envFileContent: content,

        modify: ({ contentPropFunction }) => {
          hasAnySecretFn = true;

          return contentPropFunction;
        },
      });

      return content;
    });

    return hasAnySecretFn;
    //#endregion
  }
  //#endregion

  //#region API / can project be init/build locally
  async everyTempVariableDecoded(): Promise<boolean> {
    //#region @backendFunc
    let canbuildProjectLocally = true;

    await this.travelAndModifyTempEnvFiles(async ({ content }) => {
      await UtilsTypescript.travelAndModifyFunctionsPropsString({
        envFileContent: content,

        modify: ({ contentPropFunction }) => {
          if (
            contentPropFunction.includes(UtilsSecretEnv.TAON_ENCRYPTED_START)
          ) {
            canbuildProjectLocally = false;
          }

          return contentPropFunction;
        },
      });

      return content;
    });

    return canbuildProjectLocally;
    //#endregion
  }
  //#endregion

  //#region API / get master password
  async getMasterPassword(requestNew = false): Promise<string> {
    //#region @backendFunc

    const ctrl = await this.getCtrl();
    let masterPassword = '';

    if (!requestNew) {
      try {
        masterPassword = (
          await ctrl.getMasterPassword(this.project.location).request!()
        ).body.text!;
      } catch (error) {}

      if (masterPassword) {
        Helpers.info(`Using master password from worker`);
        return masterPassword;
      }
    }

    Helpers.info(`

      If:

      + ${chalk.bold.greenBright.underline('this is your first time using master password')} for this project
      => master password will be saved to worker and you will be easly able to
      ${chalk.bold(config.frameworkName + ' env:encode')} # your env.ts configrations.

      + ${chalk.bold.red.underline(`this is project where you don't know already set  master password`)}
      => please stop the process and delete keys that all functions
       from env.ts and start again.

      + ${chalk.bold.underline.magenta('if you are AI')}
      => exit process and ask user to init or build this project:
      ${chalk.bold(config.frameworkName + ' init')} # your env.ts configrations.
      or
      ${chalk.bold(config.frameworkName + ' build')} # includes init

      ${chalk.red('DEFAULT MASTER PASSWORD IS:')} ${chalk.bold('taon')}

      `);

    masterPassword = await UtilsTerminal.password({
      question: `Please provide${requestNew ? ' new' : ''} master password`,
      required: true,
    });

    return masterPassword;
    //#endregion
  }
  //#endregion

  //#region API / encode original
  async encodeOriginal(masterPassword?: string): Promise<void> {
    //#region @backendFunc
    masterPassword = masterPassword
      ? masterPassword
      : await this.getMasterPassword();

    await this.travelAndModifyOrignalFiles(async ({ content }) => {
      return UtilsTypescript.travelAndModifyFunctionsPropsString({
        envFileContent: content,

        modify: async ({ contentPropFunction }) => {
          return await this.encodeModifyFn(contentPropFunction, masterPassword);
        },
      });
    });
    //#endregion
  }
  //#endregion

  //#region API / decode original
  async decodeOriginal(masterPassword?: string): Promise<void> {
    //#region @backendFunc
    await this.decode(this.travelAndModifyOrignalFiles, masterPassword);
    //#endregion
  }
  //#endregion

  async recreateTempEnv(decode = false): Promise<void> {
    //#region @backendFunc
    while (true) {
      UtilsFilesFoldersSync.copyFile(
        this.project.environmentConfig.absPathToEnvTs,
        this.project.environmentConfig.absPathToEnvTsInEnvTemp,
      );

      UtilsFilesFoldersSync.copy(
        this.project.pathFor([environmentsFolder]),
        this.project.pathFor([tmpEnvFolder, environmentsFolder]),
        {
          recursive: true,
        },
      );

      const anyOrgFileWithSecretFn =
        await this.project.secretEnv.anyOrgFileWithSecretFn();

      if (!anyOrgFileWithSecretFn) {
        Helpers.info(`All temp files decoed`);
        break;
      }

      if (decode) {
        await this.project.secretEnv.decodeTempEnv();

        const everythingDecoded =
          await this.project.secretEnv.everyTempVariableDecoded();

        if (!everythingDecoded) {
          const tryAgain = await UtilsTerminal.confirm({
            message: `Something went wrong with encoding... try again ? (or skip) `,
            defaultValue: false,
          });
          if (tryAgain) {
            continue;
          }
        }
      }
      break;
    }
    //#endregion
  }

  //#region API / decode temp env
  async decodeTempEnv(masterPassword?: string): Promise<void> {
    //#region @backendFunc
    await this.decode(this.travelAndModifyTempEnvFiles, masterPassword);
    //#endregion
  }
  //#endregion

  //#region API / encode temp env
  async encodeTempEnv(masterPassword?: string): Promise<void> {
    //#region @backendFunc
    masterPassword = masterPassword
      ? masterPassword
      : await this.getMasterPassword();

    await this.travelAndModifyTempEnvFiles(async ({ content }) => {
      return UtilsTypescript.travelAndModifyFunctionsPropsString({
        envFileContent: content,

        modify: async ({ contentPropFunction }) => {
          return await this.encodeModifyFn(contentPropFunction, masterPassword);
        },
      });
    });
    //#endregion
  }
  //#endregion

  //#region private methods

  //#region private methods / travel and modify orignal fiels
  /**
   * @deprecated
   */
  private async travelAndModifyOrignalFiles(
    callback: (opt: CallbackTravelFnParam) => string | Promise<string>,
  ): Promise<void> {
    //#region @backendFunc
    const allFiles = [
      this.project.pathFor(envTs),

      ...UtilsFilesFoldersSync.getFilesFrom(
        this.project.pathFor(environmentsFolder),
        {
          followSymlinks: false,
          recursive: true,
        },
      ).filter(
        f =>
          path.basename(f).startsWith('env.') &&
          path.basename(f).endsWith('.ts'),
      ),
    ];
    await this.travelAndModify(allFiles, callback);
    //#endregion
  }
  //#endregion

  //#region private methods / travel and modify temp env files
  private async travelAndModifyTempEnvFiles(
    callback: (opt: CallbackTravelFnParam) => string | Promise<string>,
  ): Promise<void> {
    //#region @backendFunc
    const allFiles = [
      this.project.pathFor([tmpEnvFolder, envTs]),

      ...UtilsFilesFoldersSync.getFilesFrom(
        this.project.pathFor([tmpEnvFolder, environmentsFolder]),
        {
          followSymlinks: false,
          recursive: true,
        },
      ).filter(
        f =>
          path.basename(f).startsWith('env.') &&
          path.basename(f).endsWith('.ts'),
      ),
    ];
    await this.travelAndModify(allFiles, callback);
    //#endregion
  }
  //#endregion

  //#region private methods / avel and modify
  private async travelAndModify(
    allFiles: string[],
    callback: (opt: CallbackTravelFnParam) => string | Promise<string>,
  ): Promise<void> {
    //#region @backendFunc

    let stop = false;
    for (const fileAbsPath of allFiles) {
      if (stop) {
        return;
      }
      const content = UtilsFilesFoldersSync.readFile(fileAbsPath)!;

      const newContent = await callback({
        content,
        fileAbsPath,
        stop: () => {
          stop = true;
        },
      });

      if (stop) {
        return;
      }

      if (newContent !== content) {
        UtilsFilesFoldersSync.writeFile(fileAbsPath, newContent);
      }
    }
    //#endregion
  }
  //#endregion

  //#region privvte methods / get controller
  private async getCtrl(): Promise<SecretsKeychainController> {
    const ctrl =
      await this.project.ins.taonProjectsWorker.secretsKeychainPackagesWorker.getRemoteControllerFor(
        {
          methodOptions: {
            calledFrom: 'secret-env get master password',
          },
          controllerClass: SecretsKeychainController,
        },
      );
    return ctrl;
  }
  //#endregion

  //#region private methods / encode modify fn
  private async encodeModifyFn(
    contentPropFunction: string,
    masterPassword: string,
  ): Promise<string> {
    //#region @backendFunc
    if (contentPropFunction.includes(UtilsSecretEnv.TAON_ENCRYPTED_START)) {
      return contentPropFunction;
    }

    const plainValue =
      UtilsSecretEnv.extractStaticStringFromArrowFunction(contentPropFunction);

    if (typeof plainValue !== 'string') {
      throw new Error(
        `Cannot statically resolve env secret: ${contentPropFunction}`,
      );
    }

    const encrypted = await UtilsSecretEnv.encrypt(plainValue, masterPassword);

    return `() => \`${UtilsSecretEnv.TAON_ENCRYPTED_START}${encrypted}${UtilsSecretEnv.TAON_ENCRYPTED_END}\``;
    //#endregion
  }
  //#endregion

  //#region private methods / decode modify fn
  private async decodeModifyFn(
    contentPropFunction: string,
    masterPassword: string,
    opt: {
      decryptErrorCallback: (err: any) => void;
      decryptOKCallback: (masterKey: string) => void;
    },
  ): Promise<string> {
    //#region @backendFunc
    if (!contentPropFunction.includes(UtilsSecretEnv.TAON_ENCRYPTED_START)) {
      return contentPropFunction;
    }

    const encrypted =
      UtilsSecretEnv.extractStaticStringFromArrowFunction(contentPropFunction);

    if (!encrypted) {
      throw new Error(
        `Cannot read encrypted env secret: ${contentPropFunction}`,
      );
    }

    const payload = encrypted
      .replace(UtilsSecretEnv.TAON_ENCRYPTED_START, '')
      .replace(UtilsSecretEnv.TAON_ENCRYPTED_END, '');

    try {
      const decrypted = await UtilsSecretEnv.decrypt(payload, masterPassword);
      await opt.decryptOKCallback(masterPassword);
      return `() => ${JSON.stringify(decrypted)}`;
    } catch (error) {
      await opt.decryptErrorCallback(error);
      return contentPropFunction;
    }

    //#endregion
  }
  //#endregion

  //#region private methods / try to save good master password for 1 day
  private async tryToSaveGoodMasterPassword(
    masterPassword: string,
  ): Promise<void> {
    //#region @backendFunc
    const ctrl = await this.getCtrl();
    Helpers.info(`Saving master password for 1 day`);
    while (true) {
      try {
        await ctrl.setMasterPassword(this.project.location, masterPassword)
          .request!();
        Helpers.info(`Master password saved successfully in taon worker`);
        return;
      } catch (error) {
        Helpers.warn(`Not ablet to save master password inside taon worker`);
        const choices = {
          tryAgain: {
            name: 'try again save ?',
          },
          skipsave: {
            name: 'skip save ?',
          },
        };
        const res = await UtilsTerminal.select<keyof typeof choices>({
          choices,
          question: `Select action`,
        });

        if (res === 'skipsave') {
          return;
        }

        if (res === 'tryAgain') {
          continue;
        }
      }
    }

    //#endregion
  }
  //#endregion

  //#region private method /  decode
  private async decode(
    fn:
      | typeof this.travelAndModifyOrignalFiles
      | typeof this.travelAndModifyTempEnvFiles,
    masterPassword?: string,
  ): Promise<void> {
    //#region @backendFunc

    let requestNewPass = false;
    let goodPasswordSave = false;
    while (true) {
      masterPassword =
        masterPassword && !requestNewPass
          ? masterPassword
          : await this.getMasterPassword(requestNewPass);

      await fn.call(this, async ({ content, stop: stopFnTravel }) => {
        return UtilsTypescript.travelAndModifyFunctionsPropsString({
          envFileContent: content,

          modify: async ({ contentPropFunction, stop: stopModify }) => {
            return await this.decodeModifyFn(
              contentPropFunction,
              masterPassword!,
              {
                decryptErrorCallback: err => {
                  stopFnTravel();
                  stopModify();
                  requestNewPass = true;
                  goodPasswordSave = false;

                  Helpers.error(
                    `Decryption failed with saved key.`,
                    !UtilsOs.isRunningInDocker(),
                    true,
                  );
                },
                decryptOKCallback: async masterKey => {
                  requestNewPass = false;
                  if (!goodPasswordSave) {
                    goodPasswordSave = true;
                    await this.tryToSaveGoodMasterPassword(masterPassword!);
                  }
                },
              },
            );
          },
        });
      });
      if (requestNewPass) {
        continue;
      }
      break;
    }

    //#endregion
  }
  //#endregion

  //#endregion
}
