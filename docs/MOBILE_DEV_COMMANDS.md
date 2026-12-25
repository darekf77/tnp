# Mobile Development Commands

Some commands are similar to their Capacitor counterparts, but they already handle the entire initialization process, including `cap sync`. Taon let's you develop mobile app without xcode, android-studio gui.

## Run an Android or iOS app with a development server

### Start the watch build and the standard app build

In the first terminal, run:

```bash
taon bw
```

In the second terminal, run:

```bash
taon an
```

### Build and install the native app with the development server

In the third terminal, run the command for your target platform.

**iOS**

```bash
taon run:ios
```

**Android**

```bash
taon run:android
```

## Open Xcode or Android Studio

**Xcode**

```bash
taon open:ios
```

**Android Studio**

```bash
taon open:android
```

## Install a production app directly on a device

Use these commands to install an app that connects to your production domain without requiring a local development server.

Make sure the following tasks are defined in your `taon.json` configuration:

```jsonc
{
  "artifactName": "mobile-app",
  "askUserBeforeFinalAction": false,
  "envName": "prod",
  "releaseType": "manual-taon",
  "targetMobile": "android",
  "taskName": "android:install",
  "installLocally": true,
  "skipTagGitPush": true,
},
{
  "artifactName": "mobile-app",
  "askUserBeforeFinalAction": false,
  "envName": "prod",
  "releaseType": "manual-taon",
  "targetMobile": "ios",
  "taskName": "ios:install",
  "installLocally": true,
  "skipTagGitPush": true,
},
```

**iOS**

```bash
taon ar ios:install
```

**Android**

```bash
taon ar android:install
```

## Build a release for the App Store or Google Play Store

Make sure the following tasks are defined in your `taon.json` configuration:

```jsonc
{
  "artifactName": "mobile-app",
  "askUserBeforeFinalAction": false,
  "envName": "prod",
  "releaseType": "manual-taon",
  "targetMobile": "android",
  "taskName": "android",
},
{
  "artifactName": "mobile-app",
  "askUserBeforeFinalAction": false,
  "envName": "prod",
  "releaseType": "manual-taon",
  "targetMobile": "ios",
  "taskName": "ios",
},
```

**iOS (App Store)**

```bash
taon ar ios
```

**Android (Google Play Store)**

```bash
taon ar android
```

## Launch an iOS Simulator or Android Emulator

```bash
taon open:device
```

## Retrieve Google Sign-In configuration details

Before running these commands, use `taon run:android` or `taon run:ios` to generate or update the native project files.

The following commands provide the information required to configure Google Sign-In in the Google Cloud Console.

**Android**

```bash
taon android:google
```

**iOS**

```bash
taon ios:google
```

## View debug logs

**Android**

```bash
taon android:debug
```

**iOS**

```bash
taon ios:debug
```

## Platform-specific commands

### Retrieve the Android signing certificate SHA-1 fingerprint

```bash
taon android:sha1
```

### Retrieve the Apple Developer Team ID

```bash
taon ios:teamid
```
