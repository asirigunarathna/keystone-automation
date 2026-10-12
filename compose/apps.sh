#!/bin/sh
# Downloads the mobile apps the proving ground drives (#567), pinned by checksum, into compose/apps/
# (git-ignored). ApiDemos: Appium's Android demo app (AOSP sample code), used for its WebView screen.
set -eu
mkdir -p compose/apps
fetch() {
  file="compose/apps/$1"
  [ -f "$file" ] || curl -sfL -o "$file" "$2"
  echo "$3  $file" | shasum -a 256 -c -
}
fetch ApiDemos-debug-6.0.18.apk https://github.com/appium/android-apidemos/releases/download/v6.0.18/ApiDemos-debug.apk \
  a9eecf37b26cd084855c530db81c2bb1b91f4c1b095a04f47aa7c20e2791f686
# Native suites drive the apps through WebdriverIO, at the version Keystone pins for client frameworks;
# installed without saving so the IP's own CI stays lean.
npm install --no-save --no-audit --no-fund "webdriverio@$(node -p "require('./package.json').keystoneRuntime.drivers.webdriverio")"
