import { HelpersTaon } from 'tnp-helpers/src';

import { BaseCli } from './base-cli';

// @ts-ignore TODO weird inheritance problem
class $Migration extends BaseCli {
  async _() {
    await this.project.cliMigrations.displayMenu();
    this._exit(0);
  }

  async create(migrationName?: string) {
    await this.project.cliMigrations.create(
      this.args.join(' ') || migrationName,
    );
    this._exit(0);
  }

  async regenerate() {
    await this.project.cliMigrations.regenerate();
    this._exit(0);
  }

  async run() {
    await this.project.cliMigrations.run(this.firstArg);
    this._exit(0);
  }

  contexts() {
    this.project.cliMigrations.contexts();
    this._exit(0);
  }

  async revert(timestampFromMigrations?: number | string) {
    await this.project.cliMigrations.revert(
      timestampFromMigrations,
      this.firstArg,
      this.secondArg,
    );
    this._exit(0);
  }
}

export default {
  $Migration: HelpersTaon.CLIWRAP($Migration, '$Migration'),
};
