//#region imports
import {
  ContextDbMigrationsUtils,
  ContextDbMigrationsCliCloudflareBackend,
  ContextDbMigrationsCliLocalhostBackend,
  MigrationTarget,
} from 'taon/src';

import {
  config,
  taonPackageName,
  UtilsMigrations,
  UtilsTerminal,
  UtilsFilesFoldersSync,
  _,
  chalk,
} from 'tnp-core/src';

import {
  BaseFeatureForProject,
  Helpers,
  UtilsTypescript,
} from 'tnp-helpers/src';

import {
  libFromSrc,
  migrationsFromLib,
  srcFromTaonImport,
  srcMainProject,
} from '../../constants';

import { Project } from './project';
//#endregion

// @ts-ignore TODO weird inheritance problem
export class CliMigrations extends BaseFeatureForProject<Project> {
  //#region getters

  private get localhost(): ContextDbMigrationsCliLocalhostBackend {
    return new ContextDbMigrationsCliLocalhostBackend(this.project.location);
  }

  private get detectedContexts(): string[] {
    return this.project.framework.getAllDetectedContextsNames();
  }

  private get migrationsDirectory(): string {
    return this.project.pathFor([
      srcMainProject,
      libFromSrc,
      migrationsFromLib,
    ]);
  }

  //#endregion

  //#region API / display menu

  async displayMenu(): Promise<void> {
    //#region @backendFunc
    const options = {
      create: {
        name: 'Create migration file',
      },
      run: {
        name: 'Run all pending migrations',
      },
      revert: {
        name: 'Revert to migration timestamp',
      },
    };

    const response = await UtilsTerminal.select<keyof typeof options>({
      choices: options,
      question: 'What would you like to do with migrations?',
    });

    switch (response) {
      case 'create': {
        const migrationName = await UtilsTerminal.input({
          question: 'Migration name',
          required: true,
        });

        await this.create(migrationName);
        break;
      }

      case 'run': {
        await this.run();
        break;
      }

      case 'revert': {
        await this.revert();
        break;
      }
    }
    //#endregion
  }

  //#endregion

  //#region API / create

  async create(migrationName?: string): Promise<void> {
    //#region @backendFunc
    const timestamp = Date.now();

    migrationName = _.camelCase(migrationName || '');

    if (!migrationName.trim()) {
      throw new Error('Migration name is required');
    }

    const detectedContexts = this.detectedContexts;

    if (!detectedContexts.length) {
      Helpers.error(
        `

  No context detected.

  ${chalk.bold.underline('Please start your project locally first')}.

  You must initialize all contexts and databases before
  creating a migration.

  Start your ${chalk.bold('Visual Studio Code debugger')}
  with ${chalk.bold('F5')}

  or use:

  ${chalk.bold(config.frameworkName)} ${chalk.bold('run')}

  When every context is fully loaded, stop the process
  with ${chalk.bold('Ctrl + C')} and try again.

        `,
        false,
        true,
      );

      return;
    }

    const migrationFileName = `${timestamp}_${migrationName}.ts`;

    const classes = detectedContexts.map(contextName =>
      this.generateMigrationClass(contextName, timestamp, migrationName!),
    );

    const absPathToNewMigrationFile = this.project.pathFor([
      srcMainProject,
      libFromSrc,
      migrationsFromLib,
      migrationFileName,
    ]);

    const task = Helpers.actionStarted(
      `Creating migration ${migrationFileName}`,
    );

    UtilsFilesFoldersSync.writeFile(
      absPathToNewMigrationFile,
      this.generateMigrationFile(classes),
    );

    UtilsTypescript.formatFile(absPathToNewMigrationFile);

    await this.project.framework.generateLibIndex();

    task.done();

    Helpers.info(`Migration file created: ${migrationFileName}`);
    //#endregion
  }

  //#endregion

  //#region API / regenerate

  async regenerate(): Promise<void> {
    //#region @backendFunc
    const task = Helpers.actionStarted('Regenerating migrations');

    await this.project.artifactsManager.artifact.angularNodeApp.migrationHelper.runTask();

    task.done();
    //#endregion
  }

  //#endregion

  //#region API / contexts

  contexts(): void {
    //#region @backendFunc
    Helpers.taskStarted('Detecting contexts...');

    const contexts = this.detectedContexts;

    Helpers.taskDone('Detected contexts:');

    contexts.forEach(context => {
      console.info(`- ${context}`);
    });
    //#endregion
  }

  //#endregion

  //#region API / run

  async run(targetName?: string): Promise<void> {
    //#region @backendFunc
    const target = await this.selectMigrationTarget(targetName);

    if (target.type === 'localhost') {
      await this.localhost.runAllNotCompletedMigrations();
      return;
    }

    await this.cloudflare(target).runAllNotCompletedMigrations();
    //#endregion
  }

  //#endregion

  //#region API / revert

  async revert(
    timestampFromMigrations?: number | string,
    firstArg?: string,
    secondArg?: string,
  ): Promise<void> {
    //#region @backendFunc
    const timestamp = ContextDbMigrationsUtils.getTimestampFromArgs(
      timestampFromMigrations,
      firstArg,
      secondArg,
    );

    const target = await this.selectMigrationTarget(firstArg);

    if (target.type === 'localhost') {
      await this.revertLocalMigrations(timestamp);
      return;
    }

    await this.revertRemoteMigrations(target, timestamp);
    //#endregion
  }

  //#endregion

  //#region private methods / cloudflare backend

  private cloudflare(
    target: MigrationTarget,
  ): ContextDbMigrationsCliCloudflareBackend {
    //#region @backendFunc
    if (target.type !== 'worker' || !target.cwdWorker) {
      throw new Error(`Invalid Cloudflare migration target: ${target.name}`);
    }

    return new ContextDbMigrationsCliCloudflareBackend(target.cwdWorker);
    //#endregion
  }

  //#endregion

  //#region private methods / revert localhost

  private async revertLocalMigrations(timestamp?: number): Promise<void> {
    //#region @backendFunc
    console.info(`

Detected taon contexts (with databases) that can be reverted:

${this.detectedContexts.map(db => `- ${db}`).join('\n')}

`);

    const backend = this.localhost;

    timestamp ??= await this.selectMigrationTimestamp(
      backend.getMigrationNames(this.migrationsDirectory),
    );

    await backend.revertMigrations(timestamp);
    //#endregion
  }

  //#endregion

  //#region private methods / revert remote

  private async revertRemoteMigrations(
    target: MigrationTarget,
    timestamp?: number,
  ): Promise<void> {
    //#region @backendFunc
    const backend = this.cloudflare(target);

    const task = Helpers.actionStarted(
      `Fetching migrations from ${target.name}`,
    );

    const migrations = await backend.getCompletedMigrations();

    task.done();

    if (!migrations.length) {
      Helpers.info(`No completed migrations to revert on ${target.name}`);
      return;
    }

    const contextName = await this.selectContext(
      migrations.map(migration => migration.context),
    );

    timestamp ??= await this.selectMigrationTimestamp(
      migrations
        .filter(migration => migration.context === contextName)
        .map(migration => migration.name),
    );

    await backend.revertMigrations(contextName, timestamp);
    //#endregion
  }

  //#endregion

  //#region private methods / get migration targets

  private getMigrationTargets(): MigrationTarget[] {
    //#region @backendFunc
    const workers = this.project.subProject.repo.getAll_Custom_Projects();

    return [
      {
        name: 'localhost',
        type: 'localhost',
      },
      ...workers
        .filter(worker => !!worker.cwdWorker)
        .map(worker => ({
          name: worker.name,
          type: 'worker' as const,
          cwdWorker: worker.cwdWorker,
        })),
    ];
    //#endregion
  }

  //#endregion

  //#region private methods / select migration target

  private async selectMigrationTarget(
    targetName?: string,
  ): Promise<MigrationTarget> {
    //#region @backendFunc
    const targets = this.getMigrationTargets();

    if (targetName) {
      const target = targets.find(target => target.name === targetName);

      if (target) {
        return target;
      }

      if (UtilsMigrations.isValidTimestamp(Number(targetName))) {
        return targets[0];
      }

      throw new Error(
        `Unknown migration target: ${targetName}\n` +
          `Available targets: ${targets.map(target => target.name).join(', ')}`,
      );
    }

    if (targets.length === 1) {
      return targets[0];
    }

    const selectedName = await UtilsTerminal.select<string>({
      autocomplete: true,
      question: 'Select migration target',
      choices: targets.map(target => ({
        name:
          target.type === 'localhost'
            ? 'localhost'
            : `${target.name} (Cloudflare Worker)`,
        value: target.name,
      })),
    });

    const target = targets.find(target => target.name === selectedName);

    if (!target) {
      throw new Error('No migration target selected');
    }

    return target;
    //#endregion
  }

  //#endregion

  //#region private methods / select context

  private async selectContext(contexts: string[]): Promise<string> {
    //#region @backendFunc
    const uniqueContexts = [...new Set(contexts)].sort();

    if (!uniqueContexts.length) {
      throw new Error('No migration contexts detected');
    }

    if (uniqueContexts.length === 1) {
      return uniqueContexts[0];
    }

    return UtilsTerminal.select<string>({
      autocomplete: true,
      question: 'Select migration context',
      choices: uniqueContexts.map(context => ({
        name: context,
        value: context,
      })),
    });
    //#endregion
  }

  //#endregion

  //#region private methods / select timestamp

  private async selectMigrationTimestamp(
    migrationNames: string[],
  ): Promise<number> {
    //#region @backendFunc
    const choices =
      ContextDbMigrationsUtils.getTimestampOptions(migrationNames);

    if (!choices.length) {
      throw new Error('No migration timestamps detected');
    }

    return UtilsTerminal.select<number>({
      autocomplete: true,
      choices,
      question: 'Choose migration to revert to',
    });
    //#endregion
  }

  //#endregion

  //#region private methods / generate migration file

  private generateMigrationFile(classes: string[]): string {
    //#region @backendFunc
    return (
      `import { Taon, TaonBaseMigration, TaonMigration } from '${taonPackageName}/${srcFromTaonImport}';\n` +
      `import { QueryRunner } from 'taon-typeorm/${srcFromTaonImport}';\n\n` +
      classes.join('\n\n')
    );
    //#endregion
  }

  //#endregion

  //#region private methods / generate migration class

  private generateMigrationClass(
    contextName: string,
    timestamp: number,
    migrationName: string,
  ): string {
    //#region @backendFunc
    const className = `${contextName}_${timestamp}_${migrationName}`;

    return `
//#${'reg' + 'ion'} Migration class for context "${contextName}"
@TaonMigration({
  className: '${className}',
})
export class ${className} extends TaonBaseMigration {
  //#${'reg' + 'ion'} is migration for context ${contextName} ready to run
  /**
   * IMPORTANT !!!
   * Remove this method when the migration is ready to run.
   */
  public isReadyToRun(): boolean {
    return false;
  }
  //#${'end' + 'reg' + 'ion'}

  //#${'reg' + 'ion'} up
  async up(queryRunner: Pick<QueryRunner, 'query'>): Promise<void> {
    // 1. Apply database changes.
    // 2. Please only use queryRunner.query() method.
    // 3. Do not use any Ts/Js conditions here.
  }
  //#${'end' + 'reg' + 'ion'}

  //#${'reg' + 'ion'} down
  async down(queryRunner: Pick<QueryRunner, 'query'>): Promise<void> {
    // 1. Revert database changes.
    // 2. Please only use queryRunner.query() method.
    // 3. Do not use any Ts/Js conditions here.
  }
  //#${'end' + 'reg' + 'ion'}
}
//#${'end' + 'reg' + 'ion'}
`.trim();
    //#endregion
  }

  //#endregion
}
