import type { NativeSessionRequest } from '@core';

/** Appium driver per platform: UiAutomator2 for Android, XCUITest for iOS. */
export const automationName = (platform: NativeSessionRequest['platform']) =>
  platform === 'android' ? 'UiAutomator2' : 'XCUITest';

/** Vendor dashboards show a short reason; long stack traces are cut and quotes escaped by JSON. */
export const shortReason = (reason: string) => reason.split('\n')[0]?.slice(0, 250) ?? '';
