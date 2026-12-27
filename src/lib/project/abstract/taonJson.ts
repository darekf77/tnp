import { walk } from 'lodash-walk-object/src';
import {
  chalk,
  config,
  crossPlatformPath,
  fileName,
  LibTypeEnum,
  UtilsFilesFoldersSync,
  UtilsI18n,
  UtilsJson,
} from 'tnp-core/src';
import { CoreModels, os, path } from 'tnp-core/src';
import { Helpers, _ } from 'tnp-core/src';
import { Utils } from 'tnp-core/src';
import { UtilsTerminal } from 'tnp-core/src';
import {
  BaseFeatureForProject,
  BasePackageJson,
  UtilsNpm,
  UtilsTypescript,
} from 'tnp-helpers/src';
import { PackageJson } from 'type-fest';

import { createShortName } from '../../app-utils';
import {
  OVERRIDE_FROM_TNP,
  packageJsonMainProject,
  scriptsCommands,
  taonJsonMainProject,
} from '../../constants';
import { Models } from '../../models';
import { ReleaseArtifactTaon, EnvOptions } from '../../options';

import type { Project } from './project';

// @ts-ignore TODO weird inheritance problem
export class TaonJson extends BaseFeatureForProject<Project> {
  private readonly data?: Models.TaonJson;

  /**
   * package.json override
   */
  public readonly overridePackageJsonManager: BasePackageJson;

  get path(): string {
    return this.project.pathFor(fileName.taon_jsonc);
  }

  //#region constructor

  //#region @backend
  constructor(
    private project: Project,
    private defaultValue?: Partial<Models.TaonJson>,
  ) {
    super(project);
    this.project = project;
    this.defaultValue = defaultValue;
    this.readFromdisk(project.pathFor(taonJsonMainProject));
  }
  //#endregion

  private readFromdisk(pathToTaonJson: string, reloading = false): void {
    //#region @backendFunc
    const defaultValue = this.defaultValue;
    try {
      const newData = Helpers.readJson5(pathToTaonJson);
      if (newData && this.data && _.isEqual(newData, this.data)) {
        return;
      }

      // @ts-expect-error
      this.data = newData;
      if (!this.data && defaultValue) {
        // @ts-expect-error
        this.data = _.cloneDeep(defaultValue as any);
      }

      // @ts-expect-error
      this.overridePackageJsonManager = new BasePackageJson({
        jsonContent: this.data.packageJsonOverride || {},
        reloadInMemoryCallback: data => {
          if (this.data && this.overridePackageJsonManager) {
            this.data.packageJsonOverride = data;
            this.saveToDisk(`intial callback`);
          }
        },
      });
      if (reloading) {
        Helpers.log(`Reloading taon.jsonc done in ${pathToTaonJson}`);
      } else {
        Helpers.log(`Reading taon.jsonc done in ${pathToTaonJson}`);
      }
    } catch (error) {
      Helpers.error(
        `Not able to update taon.json from disk

        ${pathToTaonJson}

        `,
        false,
        true,
      );
    }
    //#endregion
  }

  //#endregion

  //#region reload from disk
  /**
   * Reload taon json from disk
   * @deprecated
   */
  public reloadFromDisk(): void {
    //#region @backendFunc
    this.readFromdisk(this.path, true);
    //#endregion
  }
  //#endregion

  //#region exists
  get exists(): boolean {
    return Helpers.exists(this.project.pathFor(taonJsonMainProject));
  }
  //#endregion

  //#region save

  public preserveOldTaonProps(): void {
    if (
      this.project.framework.isContainer &&
      this.project.framework.isCoreProject
    ) {
      return;
    }
    const data = this.data as Models.TaonJsonStandalone;
    if (data.overrided?.includeOnly && !data.dependenciesNamesForNpmLib) {
      data.dependenciesNamesForNpmLib = _.cloneDeep(data.overrided.includeOnly);
      delete data.overrided.includeOnly;
    }
    if (this.project.framework.isStandaloneProject) {
      const dataToClean = this.data as Models.TaonJsonContainer;
      delete dataToClean.monorepo;
      delete dataToClean['smart'];
      delete dataToClean['smartContainerBuildTarget'];
    }

    for (const prop of [
      ...OVERRIDE_FROM_TNP,
      'overrided',
      'required',
      'requiredServers',
      'main',
      'useFramework',
      'isGenerated',
      'workerPlugins',
      'smartContainerTarget',
      'libReleaseOptions',
      'linkedRepos',
    ]) {
      delete data[prop];
    }

    if (!this.appId) {
      const mainConfig = EnvOptions.from(
        this.project.environmentConfig.getEnvMain(),
      );
      this.appId = Utils.uniqArray(
        (
          `${mainConfig.website.domain
            .replace(this.project.nameForNpmPackage, '')
            .replace(this.project.name, '')
            .split('.')
            .reverse()
            .join('.')}` +
          `.${this.project.nameForNpmPackage
            .replace(/\@/g, '')
            .replace(/\//g, '.')}`
        ).split('.'),
      ).join('.');
    }

    this.saveToDisk('preserve old taon props');
  }

  public preservePropsFromPackageJson(): void {
    if (
      this.project.framework.isContainer &&
      this.project.framework.isCoreProject
    ) {
      return;
    }
    const exitedPackageJson =
      this.project.packageJson.getAllData() || ({} as PackageJson);

    const packageJsonOverrideData =
      this.overridePackageJsonManager.getAllData() || ({} as PackageJson);

    const lastBuildTagHash = this.overridePackageJsonManager.getBuildHash();

    for (const prop of OVERRIDE_FROM_TNP) {
      if (
        _.isUndefined(packageJsonOverrideData[prop]) &&
        !_.isUndefined(exitedPackageJson[prop])
      ) {
        packageJsonOverrideData[prop] = exitedPackageJson[prop];
      }
    }

    this.overridePackageJsonManager.setAllData({
      ...packageJsonOverrideData,
      lastBuildTagHash,
    });
  }

  public saveToDisk(purpose: string): void {
    //#region @backend
    Helpers.logInfo(`Saving taon.jsonc ${purpose ? `(${purpose})` : ''}`);
    if (this.isCoreProject && this.project.framework.isContainer) {
      this.project.writeJsonC(taonJsonMainProject, this.data);
    } else {
      const sorted = Utils.sortKeys(_.cloneDeep(this.data)) as typeof this.data;
      const packageJsonOverride = sorted.packageJsonOverride || {};
      if (!packageJsonOverride.author) {
        packageJsonOverride.author = _.startCase(os.userInfo().username);
      }
      if (!packageJsonOverride.description) {
        packageJsonOverride.description = `Description for ${this.project.name}. Hello world!`;
      }

      delete sorted.packageJsonOverride;
      const showFirst = ['type', 'version', 'dependenciesNamesForNpmLib'];
      for (const key of showFirst) {
        delete sorted[key];
      }
      const destinationObject = {
        ...showFirst.reduce((acc, key) => {
          acc[key] = this.data[key];
          return acc;
        }, {}),
        ...sorted,
        packageJsonOverride,
      };

      scriptsCommands.forEach(command => {
        delete ((destinationObject.packageJsonOverride || {}).scripts || {})[
          command
        ];
      });

      this.project.writeJsonC(taonJsonMainProject, destinationObject);
    }

    this.project.packageJson.saveToDisk();
    //#endregion
  }
  //#endregion

  //#region type
  get type(): CoreModels.LibType {
    const res = this.data?.type;
    if (_.isString(res)) {
      return res as CoreModels.LibType;
    }
    if (this.project.hasFile(packageJsonMainProject)) {
      return LibTypeEnum.UNKNOWN_NPM_PROJECT;
    }
    return LibTypeEnum.UNKNOWN;
  }
  //#endregion

  //#region resources
  /**
   * Resource to include in npm lib
   * (relative paths to files or folders)
   */
  get resources(): string[] {
    //#region @backendFunc
    return this.data?.resources || [];
    //#endregion
  }
  //#endregion

  //#region base content url
  /**
   * Base url for content (docs, md files etc.)
   * Required if README.md has relative pathes to links
   */
  get baseContentUrl(): string | undefined {
    //#region @backendFunc
    return (this.data as Models.TaonJsonStandalone)?.baseContentUrl;
    //#endregion
  }
  //#endregion

  //#region base images url
  /**
   * Base url for content (docs, md files etc.)
   * Required if README.md has relative pathes to images
   */
  get baseImagesUrl(): string | undefined {
    //#region @backendFunc
    return (this.data as Models.TaonJsonStandalone)?.baseImagesUrl;
    //#endregion
  }
  //#endregion

  //#region get ts docs include
  get genTsDocsInclude(): string[] {
    //#region @backendFunc
    return (this.data as Models.TaonJsonStandalone)?.genTsDocsInclude || [];
    //#endregion
  }
  //#endregion

  //#region get ts docs excluded paths
  get genTsDocsExcludePaths(): string[] {
    //#region @backendFunc
    return (
      (this.data as Models.TaonJsonStandalone)?.genTsDocsExcludePaths || []
    );
    //#endregion
  }
  //#endregion

  //#region git ignore gen docs
  get gitignoreGenDocsFiles(): boolean {
    //#region @backendFunc
    return !!(this.data as Models.TaonJsonStandalone)?.gitignoreGenDocsFiles;
    //#endregion
  }
  //#endregion

  //#region store generated assets in repo
  get storeGeneratedAssetsInRepository(): boolean {
    //#region @backendFunc

    return !!(this.data as Models.TaonJsonStandalone)
      ?.storeGeneratedAssetsInRepository;
    //#endregion
  }
  //#endregion

  //#region store local release files in repo
  get storeLocalReleaseFilesInRepository(): boolean {
    //#region @backendFunc

    return !!(this.data as Models.TaonJsonStandalone)
      ?.storeLocalReleaseFilesInRepository;
    //#endregion
  }
  //#endregion

  //#region dependencies names for npm lib
  /**
   * Dependencies for npm lib (non isomorphic)
   */
  get dependenciesNamesForNpmLib(): string[] {
    //#region @backendFunc
    let res = (this.data as Models.TaonJsonStandalone)
      ?.dependenciesNamesForNpmLib;

    if (!_.isArray(res)) {
      return this.data.overrided?.includeOnly || [];
    }

    return res || [];
    //#endregion
  }
  //#endregion

  //#region override packages order
  get overridePackagesOrder(): string[] {
    //#region @backendFunc
    let res = (this.data as Models.TaonJsonContainer)?.overridePackagesOrder;
    return res || [];
    //#endregion
  }
  //#endregion

  //#region set dependencies names for npm
  private setDependenciesNamesForNpmLib(dependencies: string[]): void {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonStandalone;
    data.dependenciesNamesForNpmLib = dependencies;
    this.saveToDisk('updating dependencies for npm lib');
    //#endregion
  }
  //#endregion

  //#region isomorphic dependencies names for npm lib
  /**
   * External isomorphic dependencies for npm lib
   * (build-in/core taon isomorphic packages will not be here)
   */
  get isomorphicDependenciesForNpmLib(): string[] {
    //#region @backendFunc
    let res = (this.data as Models.TaonJsonStandalone)
      ?.isomorphicDependenciesForNpmLib;

    return res || [];
    //#endregion
  }
  //#endregion

  //#region isomorphic dependencies names for npm lib
  /**
   * External isomorphic dependencies for npm lib
   * (build-in/core taon isomorphic packages will not be here)
   */
  get watchBuildDependencies(): string[] {
    //#region @backendFunc
    let res = (this.data as Models.TaonJsonStandalone)?.watchBuildDependencies;

    return res || [];
    //#endregion
  }
  //#endregion

  //#region set isomorphic dependencies for npm lib
  private setIsomorphicDependenciesForNpmLib(dependencies: string[]): void {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonStandalone;
    data.isomorphicDependenciesForNpmLib = dependencies;
    this.saveToDisk('updating isomorphic dependencies for npm lib');
    //#endregion
  }
  //#endregion

  //#region additional externals for
  additionalExternalsFor(artifactName: ReleaseArtifactTaon): string[] {
    //#region @backendFunc
    let res = (
      this.data as Models.TaonJsonStandalone
    )?.singleFileBundlingPackages
      ?.filter(c => {
        return (
          c.isExternalFor === '*' || c.isExternalFor.includes(artifactName)
        );
      })
      .map(c => c.packageName);

    return res || [];
    //#endregion
  }
  //#endregion

  //#region additional replace with nothing for
  public additionalReplaceWithNothingFor(
    artifactName: ReleaseArtifactTaon,
  ): string[] {
    //#region @backendFunc
    let res = (
      this.data as Models.TaonJsonStandalone
    )?.singleFileBundlingPackages
      ?.filter(c => {
        return (
          c.replaceWithNothing === '*' ||
          (Array.isArray(c.replaceWithNothing) &&
            c.replaceWithNothing.includes(artifactName))
        );
      })
      .map(c => c.packageName);

    return res || [];
    //#endregion
  }
  //#endregion

  //#region native deps for
  public getNativeDepsFor(artifactName: ReleaseArtifactTaon): string[] {
    //#region @backendFunc
    let res = (
      this.data as Models.TaonJsonStandalone
    )?.singleFileBundlingPackages
      ?.filter(c => {
        return (
          c.includeInBundleNodeModules === '*' ||
          (Array.isArray(c.includeInBundleNodeModules) &&
            c.includeInBundleNodeModules.includes(artifactName))
        );
      })
      .map(c => c.packageName);

    return res || [];
    //#endregion
  }
  //#endregion

  //#region peerDependencies names for npm lib
  /**
   * Peer deps to inlculde in npm lib
   * (relative paths to files or folders)
   */
  get peerDependenciesNamesForNpmLib(): string[] {
    //#region @backendFunc
    let res = (this.data as Models.TaonJsonStandalone)
      ?.peerDependenciesNamesForNpmLib;

    return res || [];
    //#endregion
  }
  //#endregion

  get numOfAdditionalEntrypointsForAppTs(): number {
    //#region @backendFunc
    let res = (this.data as Models.TaonJsonStandalone)
      ?.numOfAdditionalEntrypoints;

    if (res && res['app.ts']) {
      return Number(res['app.ts']) || 0;
    }

    return 0;
    //#endregion
  }

  /**
   * Peer deps to inlculde in npm lib
   * (relative paths to files or folders)
   */
  get devDependenciesNamesForNpmLib(): string[] {
    //#region @backendFunc
    let res = (this.data as Models.TaonJsonStandalone)
      ?.devDependenciesNamesForNpmLib;

    return res || [];
    //#endregion
  }
  //#endregion

  private setPeerDependenciesNamesForNpmLib(dependencies: string[]): void {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonStandalone;
    data.peerDependenciesNamesForNpmLib = dependencies;
    this.saveToDisk('updating peer dependencies for npm lib');
    //#endregion
  }

  //#region peerDependencies names for npm lib
  /**
   * Peer deps to inlculde in npm lib
   * (relative paths to files or folders)
   */
  get optionalDependenciesNamesForNpmLib(): string[] {
    //#region @backendFunc
    let res = (this.data as Models.TaonJsonStandalone)
      ?.optionalDependenciesNamesForNpmLib;

    return res || [];
    //#endregion
  }
  //#endregion

  //#region set new version
  setType(type: CoreModels.LibType): void {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonContainer;
    Helpers.info(
      `Setting type to project  ${this.project.genericName}: ${type}`,
    );
    data.type = type as any;

    this.saveToDisk(`setting new type "${type}"`);
    //#endregion
  }
  //#endregion

  //#region set framework version
  async setFrameworkVersion(
    frameworkVersionArg: CoreModels.FrameworkVersion,
  ): Promise<void> {
    //#region @backendFunc
    this.data.version = frameworkVersionArg;
    this.saveToDisk('updating framework version');
    //#endregion
  }
  //#endregion

  //#region uses its own node_modules
  get isUsingOwnNodeModulesInsteadCoreContainer(): boolean {
    const data = this.data as Models.TaonJsonStandalone;

    //#region @backendFunc
    let res = data?.isUsingOwnNodeModulesInsteadCoreContainer;
    return !!res;
    //#endregion
  }
  //#endregion

  //#region uses its own node_modules
  get linkNodeModulesFromCoreContainer(): Models.TaonJsonContainer['linkNodeModulesFromCoreContainer'] {
    const data = this.data as Models.TaonJsonContainer;

    //#region @backendFunc
    let res = data?.linkNodeModulesFromCoreContainer;
    return !!res;
    //#endregion
  }
  //#endregion

  //#region should generate src/lib/index file
  get shouldGenerateAutogenIndexFile(): boolean {
    const data = this.data as Models.TaonJsonStandalone;

    //#region @backendFunc
    return !!data?.shouldGenerateAutogenIndexFile;
    //#endregion
  }
  //#endregion

  //#region should generate src/lib/index file
  get shouldGenerateDocsComponents(): boolean {
    const data = this.data as Models.TaonJsonStandalone;

    //#region @backendFunc
    return !!data?.shouldGenerateDocsComponents;
    //#endregion
  }
  //#endregion

  //#region should generate src/lib/index file
  get shouldGenerateTranslationFiles(): boolean {
    const data = this.data as Models.TaonJsonStandalone;

    //#region @backendFunc
    return !!data?.shouldGenerateTranslationFiles;
    //#endregion
  }
  //#endregion

  //#region should generate src/lib/index file
  get shouldAddApiDocsIndexGeneratedSearch(): boolean {
    const data = this.data as Models.TaonJsonStandalone;

    //#region @backendFunc
    return !!data?.shouldAddApiDocsIndexGeneratedSearch;
    //#endregion
  }
  //#endregion

  get generateTranslationsFor(): UtilsI18n.CommonLocaleCode[] {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonStandalone;
    return Array.isArray(data?.generateTranslationsFor)
      ? data?.generateTranslationsFor
      : [];
    //#endregion
  }

  setShouldGenerateAutogenIndexFile(value: boolean): void {
    const data = this.data as Models.TaonJsonStandalone;
    data.shouldGenerateAutogenIndexFile = value;
    this.saveToDisk('updating shouldGenerateAutogenIndexFile');
  }

  setShouldGenerateDocsComponents(value: boolean): void {
    const data = this.data as Models.TaonJsonStandalone;
    data.shouldGenerateDocsComponents = value;
    this.saveToDisk('updating shouldGenerateDocsComponents');
  }

  setShouldGenerateTranslationsFiles(value: boolean): void {
    const data = this.data as Models.TaonJsonStandalone;
    data.shouldGenerateTranslationFiles = value;

    if (
      !data.generateTranslationsFor ||
      data.generateTranslationsFor.length === 0
    ) {
      data.generateTranslationsFor = ['en-US', 'pl-PL'];
    }

    this.saveToDisk('updating shouldGenerateTranslationFiles');
  }

  setShouldGenerateAutogenAppRoutes(value: boolean): void {
    const data = this.data as Models.TaonJsonStandalone;
    data.shouldGenerateAutogenAppRoutesFile = value;
    this.saveToDisk('updating shouldGenerateAutogenAppRoutesFile');
  }

  setCloudFlareAccountSubdomain(value: string): void {
    const data = this.data as Models.TaonJsonStandalone;
    data.cloudFlareAccountSubdomain = value;
    this.saveToDisk('updating cloudFlareAccountSubdomain');
  }

  get cloudFlareAccountSubdomain(): string {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonStandalone;
    return data?.cloudFlareAccountSubdomain;
    //#endregion
  }

  //#region should generate app.ts routes,imports and context initializations file
  get shouldGenerateAutogenAppRoutesFile(): boolean {
    const data = this.data as Models.TaonJsonStandalone;

    //#region @backendFunc
    return !!data?.shouldGenerateAutogenAppRoutesFile;
    //#endregion
  }
  //#endregion

  //#region is monorepo
  get isMonorepo(): boolean {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonContainer;
    return !!data?.monorepo;
    //#endregion
  }
  //#endregion

  //#region is organization
  get isOrganization(): boolean {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonContainer;
    return !!data?.organization;
    //#endregion
  }
  //#endregion

  //#region name when inside organization
  get nameWhenInsideOrganiation(): string | undefined {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonStandalone;
    return data?.overrideNameWhenInsideOrganization;
    //#endregion
  }
  //#endregion

  //#region override name for cli
  get overrideNameForCli(): string | undefined {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonStandalone;
    return data?.overrideNameForCli;
    //#endregion
  }
  //#endregion

  //#region name when inside organization
  get overrideNpmName(): string | undefined {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonStandalone;
    return data?.overrideNpmName;
    //#endregion
  }
  //#endregion

  //#region is core project
  get isCoreProject(): boolean {
    //#region @backendFunc
    return !!this.data?.isCoreProject;
    //#endregion
  }
  //#endregion

  //#region framework version
  get frameworkVersion(): CoreModels.FrameworkVersion | undefined {
    //#region @backendFunc
    return this.data?.version;
    //#endregion
  }
  //#endregion

  //#region app id
  get appId(): string {
    //#region @backendFunc
    return (this.data as Models.TaonJsonStandalone)?.appId;
    //#endregion
  }

  //#region store native folder
  get skipStoringNativeFolderInRepo(): boolean {
    //#region @backendFunc
    return !!(this.data as Models.TaonJsonStandalone)
      ?.skipStoringNativeFolderInRepo;
    //#endregion
  }
  //#endregion

  //#region store native folder setter
  set skipStoringNativeFolderInRepo(value: boolean) {
    //#region @backend
    const data = this.data as Models.TaonJsonStandalone;
    data.skipStoringNativeFolderInRepo = value;
    this.saveToDisk('updating skipStoringNativeFolderInRepo');
    //#endregion
  }
  //#endregion

  //#region use mobile native capacitor
  get useMobileNativeCapacitor(): boolean {
    //#region @backendFunc
    return !!(this.data as Models.TaonJsonStandalone)?.useMobileNativeCapacitor;
    //#endregion
  }
  //#endregion

  //#region use mobile native capacitor setter
  set useMobileNativeCapacitor(value: boolean) {
    //#region @backend
    const data = this.data as Models.TaonJsonStandalone;
    data.useMobileNativeCapacitor = value;
    this.saveToDisk('updating useMobileNativeCapacitor');
    //#endregion
  }
  //#endregion

  //#region override short name
  get overrideShortName(): string {
    //#region @backendFunc
    return (this.data as Models.TaonJsonStandalone)?.overrideShortName;
    //#endregion
  }

  set overrideShortName(value: string) {
    //#region @backend
    const data = this.data as Models.TaonJsonStandalone;
    data.overrideShortName = value;
    this.saveToDisk('updating overrideNameForClis');
    //#endregion
  }
  //#endregion

  //#region override mobile app name
  get overrideMobileAppName(): string {
    //#region @backendFunc
    return (this.data as Models.TaonJsonStandalone)?.overrideMobileAppName;
    //#endregion
  }
  //#endregion

  get appleDeveloperTeamId(): string {
    //#region @backendFunc
    return (this.data as Models.TaonJsonStandalone)?.appleDeveloperTeamId;
    //#endregion
  }

  get includeOnlyCapacitorPlugins(): string[] | undefined {
    //#region @backendFunc
    return (this.data as Models.TaonJsonStandalone)
      ?.includeOnlyCapacitorPlugins;
    //#endregion
  }

  //#region override mobile app name setter
  set overrideMobileAppName(value: string) {
    //#region @backend
    const data = this.data as Models.TaonJsonStandalone;
    data.overrideMobileAppName = value;
    this.saveToDisk('updating overrideMobileAppName');
    //#endregion
  }
  //#endregion

  set appId(value: string) {
    //#region @backend
    const data = this.data as Models.TaonJsonStandalone;
    data.appId = value;
    this.saveToDisk('updating appId');
    //#endregion
  }
  //#endregion

  //#region folders to remove after pulling from git
  get removeAfterPullingFromGit(): string[] {
    //#region @backendFunc
    const data = this.data as Models.TaonJsonContainer;
    return Array.isArray(data?.removeAfterPullingFromGit)
      ? data?.removeAfterPullingFromGit
      : [];
    //#endregion
  }
  //#endregion

  //#region link to
  linkTo(destination: string): void {
    //#region @backendFunc
    const source = this.project.pathFor(taonJsonMainProject);
    const dest = crossPlatformPath([destination, taonJsonMainProject]);
    Helpers.removeFileIfExists(dest);
    Helpers.createSymLink(source, dest);
    //#endregion
  }
  //#endregion

  //#region auto release config allowed items
  get autoReleaseConfigAllowedItems(): Models.TaonAutoReleaseItem[] {
    const data = this.data as Models.TaonJsonStandalone;
    return data?.autoReleaseConfigAllowedItems || [];
  }

  get createOnlyTagWhenRelease(): boolean {
    const data = this.data as Models.TaonJsonContainer;
    return !!data?.createOnlyTagWhenRelease;
  }

  getPackagesByTag(tagToFind: string): UtilsJson.AttrJsoncProp[] {
    let found: UtilsJson.AttrJsoncProp[] = [];
    // console.log('this.path', this.path);
    const jsoncContent = UtilsFilesFoldersSync.readFile(this.path);
    walk.Object(Helpers.parse(jsoncContent, true), (value, jsonPath) => {
      // console.log('checkin ' + jsonPath);
      const attrs = UtilsJson.getAtrributiesFromJsonWithComments(
        jsonPath,
        jsoncContent,
      ).filter(f => f.name === tagToFind);
      jsonPath = jsonPath.replaceAll('.', '/');

      // console.log({ attrs });
      if (attrs.length > 0) {
        found.push({
          name: path.basename(path.dirname(jsonPath)).startsWith('@')
            ? `${path.basename(path.dirname(jsonPath))}/${path.basename(jsonPath)}`
            : path.basename(jsonPath),
          value,
        });
      }
    });
    return found;
  }

  set autoReleaseConfigAllowedItems(items: Models.TaonAutoReleaseItem[]) {
    const data = this.data as Models.TaonJsonStandalone;
    data.autoReleaseConfigAllowedItems = items;
    this.saveToDisk('updating auto release config allowed items');
  }
  //#endregion

  //#region update isomorphic external depenencies
  public detectAndUpdateNpmExternalDependencies(): void {
    //#region @backendFunc
    const task = Helpers.actionStarted(
      `Updating isomorphic external dependencies`,
    );
    let allDetectedNpmDeps =
      this.project.framework.allDetectedExternalNPmDependenciesForNpmLibCode;

    this.setDependenciesNamesForNpmLib(allDetectedNpmDeps);
    task.done();
    //#endregion
  }

  public detectAndUpdateIsomorphicExternalDependencies(): void {
    //#region @backendFunc
    const task = Helpers.actionStarted(
      `Updating isomorphic external dependencies`,
    );
    let allDetectedIsomorphicDeps =
      this.project.framework
        .allDetectedExternalIsomorphicDependenciesForNpmLibCode;

    allDetectedIsomorphicDeps = allDetectedIsomorphicDeps.filter(
      f => ![this.project.name, this.project.nameForNpmPackage].includes(f),
    );

    this.setIsomorphicDependenciesForNpmLib(allDetectedIsomorphicDeps);

    let isomorphicDependenciesForNpmLib =
      this.dependenciesNamesForNpmLib.filter(
        d => !allDetectedIsomorphicDeps.includes(d),
      );

    isomorphicDependenciesForNpmLib = isomorphicDependenciesForNpmLib.filter(
      f => ![this.project.name, this.project.nameForNpmPackage].includes(f),
    );

    this.setDependenciesNamesForNpmLib(isomorphicDependenciesForNpmLib);

    let peerDependenciesNamesForNpmLib =
      this.peerDependenciesNamesForNpmLib.filter(
        d => !allDetectedIsomorphicDeps.includes(d),
      );

    peerDependenciesNamesForNpmLib = peerDependenciesNamesForNpmLib.filter(
      f => ![this.project.name, this.project.nameForNpmPackage].includes(f),
    );

    this.setPeerDependenciesNamesForNpmLib(peerDependenciesNamesForNpmLib);
    task.done();
    //#endregion
  }
  //#endregion

  updateDepsFromArgs(cwd: string, args: string[]) {
    let locations: string[] = args.join(' ').trim() === '' ? [] : args;

    if (_.isArray(locations)) {
      locations = locations.map(l => {
        if (path.isAbsolute(l)) {
          return path.resolve(l);
        }
        return path.resolve(path.join(cwd, l));
      });
    }
    this.updateDepsFrom(locations);
  }

  //#region update deps from locations
  updateDepsFrom(locations: string[]) {
    //#region @backendFunc
    locations.forEach(location => {
      const packageJson = UtilsJson.readJson([
        location,
        config.file.package_json,
      ]);
      const deps = this.project.packageJson.allDepsFromPackageJson(packageJson);
      Object.keys(deps).forEach(dep => {
        this.data.packageJsonOverride.dependencies[dep] = deps[dep];

        this.overridePackageJsonManager.updateDependency({
          packageName: dep,
          version: deps[dep],
          createNewEntryIfNotExist: true,
        });
      });
    });
    this.saveToDisk('after updateDepsFrom');
    //#endregion
  }
  //#endregion

  async updateDependenciesFromNpm(options?: {
    onlyPackageNames?: string[];
  }): Promise<void> {
    //#region @backendFunc
    options = options || {};
    options.onlyPackageNames = options.onlyPackageNames || [];
    const allDeps = this.project.packageJson.allDependencies;
    // const overrideAndUpdateAllToLatest = false;
    // await Helpers.questionYesNo(
    //   'update all to latest ?',
    // );

    const allDepsKeys = Object.keys(allDeps);
    for (let index = 0; index < allDepsKeys.length; index++) {
      Helpers.clearConsole();

      const packageName = allDepsKeys[index];
      if (
        options.onlyPackageNames.length > 0 &&
        !options.onlyPackageNames.includes(packageName)
      ) {
        continue;
      }

      const currentPackageVersion = allDeps[packageName];
      // const currentVerObj = UtilsNpm.getVerObj(currentPackageVersion);
      const taonJsonContent = this.project.readFile(taonJsonMainProject);
      const tags = UtilsJson.getAtrributiesFromJsonWithComments(
        packageName,
        taonJsonContent,
      );

      Helpers.info(
        `(${index + 1} / ${allDepsKeys.length}) ` +
          `Downloading info about "${packageName}" (current ver: ${currentPackageVersion})`,
      );

      if (currentPackageVersion === 'latest') {
        console.log(`Package "${packageName}" is set to latest. Skipping.`);
        continue;
      }

      //#region resolve tags
      const updateToContainerMajor = tags.find(
        c => c.name === '@updateToContainerMajor',
      );

      const trustedMajor = !!tags.find(
        c => c.name === '@trusted' && c.value === 'major',
      );

      const trustedMinor = !!tags.find(
        c => c.name === '@trusted' && c.value === 'minor',
      );

      const trustedPath = !!tags.find(
        c => c.name === '@trusted' && c.value === 'patch',
      );
      //#endregion

      //#region check for @updateToContainerMajor
      if (updateToContainerMajor) {
        const containerMajorVersion = `~${this.project.taonJson.frameworkVersion.replace('v', '')}.0.0`;
        this.project.packageJson.updateDependency({
          packageName,
          version: containerMajorVersion,
        });
        this.project.taonJson.overridePackageJsonManager.updateDependency({
          packageName,
          version: containerMajorVersion,
        });
        continue;
      }
      //#endregion

      if (!trustedMajor && !trustedMinor && !trustedPath) {
        console.log(
          `Package "${packageName}" is not trusted for any updates. Skipping.`,
        );
        continue;
      }

      const latestType = trustedMajor
        ? 'major'
        : trustedMinor
          ? 'minor'
          : 'patch';

      let latestToUpdate = await UtilsNpm.getLatestVersionFromNpm(packageName, {
        currentPackageVersion,
        latestType,
        skipAlphaBetaNext: true,
      });

      const prefix = currentPackageVersion.startsWith('^')
        ? '^'
        : currentPackageVersion.startsWith('~')
          ? '~'
          : '';

      this.project.packageJson.updateDependency({
        packageName,
        version: `${prefix}${latestToUpdate}`,
      });
      this.project.taonJson.overridePackageJsonManager.updateDependency({
        packageName,
        version: `${prefix}${latestToUpdate}`,
      });
    }
    //#endregion
  }
}
