import { describe, it, expect } from 'vitest';
import { runMobileChecks } from '../../src/checks/mobile/index.js';
import { DEFAULT_CONFIG } from '../../src/config/defaults.js';
import type { CollectedFile, EngineContext } from '../../src/types/index.js';
import type { ReleaseReadinessConfig } from '../../src/config/schema.js';

function createMockContext(files: Record<string, string>): EngineContext {
  const collected: CollectedFile[] = Object.keys(files).map((path) => ({
    relativePath: path,
    absolutePath: `/mock/${path}`,
    sizeBytes: Buffer.byteLength(files[path] || '', 'utf-8'),
    extension: path.includes('.') ? `.${path.split('.').pop()?.toLowerCase()}` : '',
  }));

  return {
    workingDirectory: '/mock',
    files: collected,
    hasFile: (p) => Boolean(files[p]),
    readFile: (p) => files[p] ?? null,
    readJson: <T>(p: string) => {
      try {
        return files[p] ? (JSON.parse(files[p]!) as T) : null;
      } catch {
        return null;
      }
    },
    getFileSize: (p) => (files[p] ? Buffer.byteLength(files[p]!, 'utf-8') : null),
  };
}

function mobileConfig(
  overrides: Partial<ReleaseReadinessConfig['mobile']> = {},
): ReleaseReadinessConfig['mobile'] {
  return {
    ...DEFAULT_CONFIG.mobile,
    enabled: true,
    ...overrides,
  };
}

describe('Mobile & App Store Compliance Checks', () => {
  it('returns no results when mobile checks are disabled by default', () => {
    const context = createMockContext({
      'android/app/src/main/AndroidManifest.xml': '<manifest android:debuggable="true" />',
    });

    const results = runMobileChecks(context, DEFAULT_CONFIG.mobile);
    expect(results).toEqual([]);
  });

  it('warns when enabled on a repository without mobile project files', () => {
    const context = createMockContext({
      'README.md': '# Web App',
    });

    const results = runMobileChecks(context, mobileConfig());
    expect(results.some((r) => r.id === 'MOB-NO-PROJECT' && r.status === 'warn')).toBe(true);
  });

  describe('iOS Checks', () => {
    it('passes for compliant Info.plist, PrivacyInfo.xcprivacy, and production entitlements', () => {
      const context = createMockContext({
        'ios/Runner/Info.plist': `<plist><dict>
          <key>CFBundleShortVersionString</key><string>1.2.0</string>
          <key>CFBundleVersion</key><string>12</string>
          <key>NSMicrophoneUsageDescription</key><string>Record pronunciation audio for speech feedback.</string>
        </dict></plist>`,
        'ios/Runner/PrivacyInfo.xcprivacy':
          '<plist><dict><key>NSPrivacyTracking</key><false/></dict></plist>',
        'ios/Runner/Runner.entitlements':
          '<plist><dict><key>aps-environment</key><string>production</string></dict></plist>',
      });

      const results = runMobileChecks(context, mobileConfig({ platforms: ['ios'] }));
      expect(results.filter((r) => r.status === 'fail')).toHaveLength(0);
      expect(results.some((r) => r.id === 'MOB-IOS-PRIVACY-MANIFEST' && r.status === 'pass')).toBe(
        true,
      );
      expect(results.some((r) => r.id === 'MOB-IOS-ATS' && r.status === 'pass')).toBe(true);
    });

    it('catches missing PrivacyInfo.xcprivacy, empty/placeholder usage strings, ATS bypass, ATT missing string, and entitlements', () => {
      const context = createMockContext({
        'ios/Runner/Info.plist': `<plist><dict>
          <key>CFBundleShortVersionString</key><string>1.0.0</string>
          <key>CFBundleVersion</key><string>1</string>
          <key>NSCameraUsageDescription</key><string>TODO</string>
          <key>NSAllowsArbitraryLoads</key><true/>
        </dict></plist>`,
        'ios/Runner/Runner.entitlements': `<plist><dict>
          <key>aps-environment</key><string>development</string>
          <key>com.apple.developer.applesignin</key><array/>
        </dict></plist>`,
        'lib/tracking.dart': "import 'package:app_tracking_transparency/att.dart';",
      });

      const results = runMobileChecks(
        context,
        mobileConfig({
          platforms: ['ios'],
          ios: {
            ...DEFAULT_CONFIG.mobile.ios,
            requireNonExemptEncryptionFlag: true,
            allowedEntitlements: ['aps-environment'],
          },
        }),
      );

      expect(results.some((r) => r.id === 'MOB-IOS-PRIVACY-MANIFEST' && r.status === 'fail')).toBe(
        true,
      );
      expect(
        results.some(
          (r) => r.id === 'MOB-IOS-USAGE-DESC-NSCameraUsageDescription' && r.status === 'fail',
        ),
      ).toBe(true);
      expect(results.some((r) => r.id === 'MOB-IOS-ATT-DESC' && r.status === 'fail')).toBe(true);
      expect(results.some((r) => r.id === 'MOB-IOS-ATS' && r.status === 'fail')).toBe(true);
      expect(results.some((r) => r.id === 'MOB-IOS-ENCRYPTION' && r.status === 'fail')).toBe(true);
      expect(results.some((r) => r.id === 'MOB-IOS-APS-DEV' && r.status === 'warn')).toBe(true);
      expect(
        results.some(
          (r) =>
            r.id === 'MOB-IOS-UNAPPROVED-ENTITLEMENT-com_apple_developer_applesignin' &&
            r.status === 'fail',
        ),
      ).toBe(true);
    });
  });

  describe('Android Checks', () => {
    it('passes for compliant AndroidManifest.xml and build.gradle.kts', () => {
      const context = createMockContext({
        'android/app/src/main/AndroidManifest.xml': `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
          <uses-permission android:name="android.permission.INTERNET" />
          <application android:label="Divinari" />
        </manifest>`,
        'android/app/build.gradle.kts': `android {
          defaultConfig {
            applicationId = "app.divinari.android"
            minSdk = 24
            targetSdk = 35
            versionCode = 10
            versionName = "1.2.0"
          }
        }`,
      });

      const results = runMobileChecks(context, mobileConfig({ platforms: ['android'] }));
      expect(results.filter((r) => r.status === 'fail')).toHaveLength(0);
      expect(results.some((r) => r.id === 'MOB-ANDROID-TARGET-SDK' && r.status === 'pass')).toBe(
        true,
      );
      expect(results.some((r) => r.id === 'MOB-ANDROID-APP-ID' && r.status === 'pass')).toBe(true);
    });

    it('flags debuggable, cleartext traffic, forbidden/unapproved permissions, low targetSdk, example appId, and signing secrets without leaking values', () => {
      const fakeSigningPw = 'MySuperSecretKeystorePw99';
      const context = createMockContext({
        'android/app/src/main/AndroidManifest.xml': `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
          <uses-permission android:name="android.permission.QUERY_ALL_PACKAGES" />
          <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
          <application android:debuggable="true" android:usesCleartextTraffic="true" />
        </manifest>`,
        'android/app/build.gradle': `android {
          defaultConfig {
            applicationId "com.example.demo"
            targetSdkVersion 33
          }
          signingConfigs {
            release {
              storePassword "${fakeSigningPw}"
            }
          }
        }`,
      });

      const results = runMobileChecks(
        context,
        mobileConfig({
          platforms: ['android'],
          android: {
            ...DEFAULT_CONFIG.mobile.android,
            allowedPermissions: ['android.permission.INTERNET'],
          },
        }),
      );

      expect(results.some((r) => r.id === 'MOB-ANDROID-DEBUGGABLE' && r.status === 'fail')).toBe(
        true,
      );
      expect(results.some((r) => r.id === 'MOB-ANDROID-CLEARTEXT' && r.status === 'fail')).toBe(
        true,
      );
      expect(
        results.some((r) => r.id.startsWith('MOB-ANDROID-FORBIDDEN-PERM') && r.status === 'fail'),
      ).toBe(true);
      expect(
        results.some((r) => r.id.startsWith('MOB-ANDROID-UNAPPROVED-PERM') && r.status === 'fail'),
      ).toBe(true);
      expect(results.some((r) => r.id === 'MOB-ANDROID-TARGET-SDK' && r.status === 'fail')).toBe(
        true,
      );
      expect(results.some((r) => r.id === 'MOB-ANDROID-APP-ID' && r.status === 'fail')).toBe(true);

      const sigRes = results.find((r) => r.id === 'MOB-ANDROID-SIGNING-SECRET');
      expect(sigRes?.status).toBe('fail');
      expect(sigRes?.message).not.toContain(fakeSigningPw);
    });
  });

  describe('Flutter, Expo, & Release Hygiene', () => {
    it('validates Flutter version, cross-platform version alignment, test keys, and local URLs', () => {
      const syntheticPkTest = ['pk', 'test', '51AbcdefghijklmnopqrstuvwxyzA'].join('_');
      const context = createMockContext({
        'pubspec.yaml': 'name: divinari\nversion: 1.2.3+4\n',
        'ios/Runner/Info.plist': `<plist><dict>
          <key>CFBundleShortVersionString</key><string>1.2.0</string>
          <key>CFBundleVersion</key><string>4</string>
        </dict></plist>`,
        'ios/Runner/PrivacyInfo.xcprivacy': '<plist><dict/></plist>',
        'lib/api.dart': `const base = 'http://10.0.2.2:8080';\nconst stripe = '${syntheticPkTest}';`,
        'test/api_test.dart': `const local = 'http://localhost:3000';`,
      });

      const results = runMobileChecks(context, mobileConfig());

      expect(results.some((r) => r.id === 'MOB-FLUTTER-VERSION' && r.status === 'pass')).toBe(true);
      expect(results.some((r) => r.id === 'MOB-VERSION-ALIGN' && r.status === 'fail')).toBe(true);

      const testKeyRes = results.find((r) => r.id === 'MOB-RELEASE-TEST-KEY');
      expect(testKeyRes?.status).toBe('fail');
      expect(testKeyRes?.message).not.toContain('Abcdefghijklmnopqrstuvwxyz');

      const localUrlResults = results.filter((r) => r.id === 'MOB-RELEASE-LOCAL-URL');
      expect(localUrlResults).toHaveLength(1);
      expect(localUrlResults[0]?.filePath).toBe('lib/api.dart');
    });

    it('validates Expo app.json metadata, bundle IDs, and privacy manifests', () => {
      const context = createMockContext({
        'package.json': JSON.stringify({
          name: 'divinari-expo',
          version: '2.0.0',
          dependencies: { expo: '^54.0.0' },
        }),
        'app.json': JSON.stringify({
          expo: {
            name: 'Divinari',
            slug: 'divinari',
            version: '2.0.0',
            ios: {
              bundleIdentifier: 'app.divinari.ios',
              privacyManifests: { NSPrivacyTracking: false },
            },
            android: {
              package: 'app.divinari.android',
            },
          },
        }),
      });

      const results = runMobileChecks(context, mobileConfig());
      expect(results.filter((r) => r.status === 'fail')).toHaveLength(0);
      expect(results.some((r) => r.id === 'MOB-EXPO-META' && r.status === 'pass')).toBe(true);
      expect(results.some((r) => r.id === 'MOB-EXPO-IDENTIFIERS' && r.status === 'pass')).toBe(
        true,
      );
      expect(results.some((r) => r.id === 'MOB-EXPO-PRIVACY' && r.status === 'pass')).toBe(true);
      expect(results.some((r) => r.id === 'MOB-VERSION-ALIGN' && r.status === 'pass')).toBe(true);
    });
  });

  describe('Store URLs & IAP Guardrails', () => {
    it('enforces required URLs, account deletion, restore purchases, and disclosures when IAP SDK is present', () => {
      const incompleteCtx = createMockContext({
        'pubspec.yaml': 'name: app\nversion: 1.0.0+1\ndependencies:\n  purchases_flutter: ^8.0.0\n',
        'lib/paywall.dart': 'Future<void> buy() async {}',
      });

      const incompleteResults = runMobileChecks(
        incompleteCtx,
        mobileConfig({
          platforms: ['flutter'],
          storeCompliance: {
            ...DEFAULT_CONFIG.mobile.storeCompliance,
            requirePrivacyPolicyUrl: true,
            requireTermsUrl: true,
            requireSupportUrl: true,
            requireAccountDeletionReference: true,
            requiredUrls: ['https://divinari.app/privacy'],
          },
        }),
      );

      expect(
        incompleteResults.some((r) => r.id === 'MOB-STORE-PRIVACY-URL' && r.status === 'fail'),
      ).toBe(true);
      expect(
        incompleteResults.some((r) => r.id === 'MOB-STORE-TERMS-URL' && r.status === 'fail'),
      ).toBe(true);
      expect(
        incompleteResults.some((r) => r.id === 'MOB-STORE-SUPPORT-URL' && r.status === 'fail'),
      ).toBe(true);
      expect(
        incompleteResults.some((r) => r.id === 'MOB-STORE-ACCOUNT-DELETION' && r.status === 'fail'),
      ).toBe(true);
      expect(incompleteResults.some((r) => r.id === 'MOB-IAP-RESTORE' && r.status === 'fail')).toBe(
        true,
      );
      expect(
        incompleteResults.some((r) => r.id === 'MOB-IAP-DISCLOSURE' && r.status === 'warn'),
      ).toBe(true);

      const completeCtx = createMockContext({
        'pubspec.yaml': 'name: app\nversion: 1.0.0+1\ndependencies:\n  purchases_flutter: ^8.0.0\n',
        'lib/paywall.dart': `
          const p = 'https://divinari.app/privacy';
          const t = 'https://divinari.app/terms';
          const s = 'https://divinari.app/support';
          const d = 'Auto-renewing subscription; cancel anytime in account settings.';
          void restorePurchases() {}
          void deleteAccount() {}
        `,
      });

      const completeResults = runMobileChecks(
        completeCtx,
        mobileConfig({
          platforms: ['flutter'],
          storeCompliance: {
            ...DEFAULT_CONFIG.mobile.storeCompliance,
            requirePrivacyPolicyUrl: true,
            requireTermsUrl: true,
            requireSupportUrl: true,
            requireAccountDeletionReference: true,
            requiredUrls: ['https://divinari.app/privacy'],
          },
        }),
      );

      expect(
        completeResults.filter((r) => r.status === 'fail' || r.status === 'warn'),
      ).toHaveLength(0);
      expect(completeResults.some((r) => r.id === 'MOB-IAP-RESTORE' && r.status === 'pass')).toBe(
        true,
      );
    });
  });
});
