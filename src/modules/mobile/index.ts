// Mobile web adds projects; journeys use the web module's fixtures. Native apps get nativeApp.
export { test } from './native';
export { mobileModule } from './module';
export {
  a11y,
  inWebview,
  nativeSession,
  withNativeSession,
  type Connect,
  type NativeDriver,
  type NativeElement,
  type NativeFixtures,
  type RemoteOptions,
} from './native';
export {
  buildName,
  mobileOptionsSchema,
  mobileProjects,
  nativeSchema,
  type MobileOptions,
  type NativeOptions,
} from './projects';
