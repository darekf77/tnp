import { EnvOptionsRequiredKeys } from '../../../../options-required-keys';

export type MobileTarget = 'ios' | 'android';
/**
 * Android AVD names and adb serials are different identifiers.
 * id is the adb serial when known, or the AVD name for a stopped emulator.
 * prepareLocalDevice() returns the actual serial/UDID after boot.
 */
export interface AndroidLocalDevice {
  id: string;
  name: string;
  kind: 'android-device' | 'android-emulator';
  state: string;
  adbSerial?: string;
  avdName?: string;
}

export interface IosLocalDevice {
  id: string;
  name: string;
  kind: 'ios-device' | 'ios-simulator';
}

export type MobileLocalInstallDevice = AndroidLocalDevice | IosLocalDevice;

export interface AndroidAdbDevice {
  serial: string;
  state: string;
  model?: string;
  avdName?: string;
}

export interface MobileDeviceSelectionOptions {
  multiple?: boolean;
  purpose?: 'run' | 'install';
}

export interface MobileNativeCommandOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  capture?: boolean;
  label?: string;
  windowsVerbatimArguments?: boolean;
  timeout?: number;
}

export interface MobileBuildOutput {
  mobileBuildOutputLocation: string;
  iosTeamId?: string;
}

export const ANDROID_SIGNING_KEYS = [
  'ANDROID_RELEASE_KEYSTORE_BASE64',
  'ANDROID_RELEASE_KEYSTORE_PASSWORD',
  'ANDROID_RELEASE_KEYSTORE_ALIAS',
  'ANDROID_RELEASE_KEYSTORE_ALIAS_PASSWORD',
] as (keyof EnvOptionsRequiredKeys)[];

export const IOS_SIGNING_KEYS = [
  'IOS_RELEASE_TEAM_ID',
  'IOS_RELEASE_CERTIFICATE_BASE64',
  'IOS_RELEASE_CERTIFICATE_PASSWORD',
  'IOS_RELEASE_PROVISIONING_PROFILE_BASE64',
] as (keyof EnvOptionsRequiredKeys)[];

export type MobileSigningKey =
  | (typeof ANDROID_SIGNING_KEYS)[number]
  | (typeof IOS_SIGNING_KEYS)[number];

export interface AndroidReleaseSigning {
  target: 'android';
  keystorePath: string;
  storePassword: string;
  alias: string;
  keyPassword: string;
  validatorPath: string;
}

export interface IosReleaseSigning {
  target: 'ios';
  teamId: string;
  keychainPath: string;
  profilePath: string;
  profileUuid: string;
  bundleId: string;
  identity: string;
  xcodeMajor: number;
  previousKeychains: string[];
}

export type MobileReleaseSigning = AndroidReleaseSigning | IosReleaseSigning;
export type ReleaseCleanup = Array<() => void>;
