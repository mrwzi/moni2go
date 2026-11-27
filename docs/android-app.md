# Android app

The Android shell uses the same deployed moni2go web app at
`https://moni2go.vercel.app`. It does not contain a second copy of the money
logic or a second data store: accounts, budgets, transactions, and Supabase
sync continue to use the existing application.

## Build a debug APK

Requirements:

- Android SDK with API 36 and build-tools 36
- JDK 21

From the repository root:

```powershell
npm install
npm run android:apk
```

The installable debug APK is created at:

`android/app/build/outputs/apk/debug/app-debug.apk`

Install it on a connected Android device with:

```powershell
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

This debug APK is for testing and direct installation. A Play Store release
needs a separately managed signing key and release build; no signing key is
stored in this repository.

## Build a signed release

Play Protect may recommend a scan for any APK installed directly from a file,
even when it is safe. A signed release uploaded to Google Play (internal
testing is sufficient) gets Play's normal distribution and verification flow;
there is no safe code change that should bypass that protection.

Keep the keystore outside the repository and provide these environment
variables only in the release machine/CI secret store:

```powershell
$env:MONI2GO_KEYSTORE_PATH = "C:\secure\moni2go-upload.jks"
$env:MONI2GO_KEYSTORE_PASSWORD = "..."
$env:MONI2GO_KEY_ALIAS = "moni2go"
$env:MONI2GO_KEY_PASSWORD = "..."
npm run android:release
```

The Play upload artifact is created at
`android/app/build/outputs/bundle/release/app-release.aab`. Never commit the
keystore or print these values in logs or chat. If the variables are absent,
the release task is intentionally not a publishable signed artifact.
