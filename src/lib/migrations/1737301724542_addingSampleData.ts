import { Taon, TaonBaseMigration, TaonMigration } from 'taon/src';
import { QueryRunner } from 'taon-typeorm/src';
import { CoreModels, UtilsEnv } from 'tnp-core/src';

import { TaonEnv } from '../project/abstract/taon-worker/taon-env.entity';

@TaonMigration({
  className: 'TaonProjectsContext_1737301724542_addingSampleData',
})
export class TaonProjectsContext_1737301724542_addingSampleData extends TaonBaseMigration {
  repoEnv = this.injectRepo(TaonEnv);

  /**
   * IMPORTANT !!!
   * remove this method if you are ready to run this migration
   */
  public isReadyToRun(): boolean {
    return true;
  }

  // @ts-ignore
  async up(queryRunner: Pick<QueryRunner, 'query'>): Promise<any> {
    // do "something" in db
    const environmentNames = [
      'dev',
      'dev2',
      'dev3',
      'dev4',
      'dev5',
      'dev6',
      'dev7',
      'dev8',
      'dev9',
      'test',
      'stage',
      'prod',
    ];
    for (const envName of environmentNames) {
      await this.repoEnv.save(
        TaonEnv.from({
          name: envName,
          type: envName.replace(/[0-9]/g, '') as UtilsEnv.EnvironmentNameTaon,
        }),
      );
    }
  }

  // @ts-ignore
  async down(queryRunner: QueryRunner): Promise<any> {
    // revert this "something" in db
    this.repoEnv.clear();
  }
}
