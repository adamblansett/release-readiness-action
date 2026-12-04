import type { CheckResult, EngineContext } from '../../types/index.js';
import type { ReleaseReadinessConfig } from '../../config/schema.js';
import { matchesPattern } from '../../utils/path-utils.js';

const STORE_ELIGIBLE_EXTENSIONS = new Set([
  '.dart',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.swift',
  '.m',
  '.kt',
  '.java',
  '.plist',
  '.xml',
  '.json',
  '.yaml',
  '.yml',
  '.md',
]);

const STORE_TEST_EXCLUDES = [
  'test/**',
  'tests/**',
  '__tests__/**',
  'integration_test/**',
  '*.test.*',
  '*.spec.*',
  '*.example',
  '*.sample',
  '*.template',
  'node_modules/**',
  'dist/**',
  'build/**',
  '.dart_tool/**',
  'Pods/**',
];

const IAP_SDK_REGEX =
  /\b(?:purchases_flutter|react-native-purchases|in_app_purchase|react-native-iap|expo-in-app-purchases|com\.android\.billingclient|SKPaymentQueue|RevenueCat)\b|import\s+StoreKit\b/;

const RESTORE_PURCHASES_REGEX =
  /restorePurchases|restoreCompletedTransactions|AppStore\.sync|restore_purchases|restorePurchase|restore\s+purchases/i;

const SUBSCRIPTION_DISCLOSURE_REGEX =
  /(?:auto[- ]?renew|cancel\s+anytime|manage\s+subscription|subscription\s+terms|recurring\s+billing|eula)/i;

const PRIVACY_URL_REGEX = /https:\/\/[^\s"'`<>]*privacy[^\s"'`<>]*/i;
const TERMS_URL_REGEX = /https:\/\/[^\s"'`<>]*(?:terms|tos|eula)[^\s"'`<>]*/i;
const SUPPORT_URL_REGEX =
  /(?:https:\/\/[^\s"'`<>]*(?:support|help|contact)[^\s"'`<>]*|mailto:[^\s"'`<>]+@[^\s"'`<>]+)/i;
const ACCOUNT_DELETION_REGEX = /(?:delete[_-]?account|account[_-]?deletion|delete\s+account)/i;

function getEligibleFiles(
  context: EngineContext,
  excludePaths: string[],
): Array<{ relativePath: string; content: string }> {
  const result: Array<{ relativePath: string; content: string }> = [];
  const docSafeExcludes = excludePaths.filter(
    (p) => p !== 'docs/**' && p !== 'README.md' && p !== 'CHANGELOG.md',
  );
  const combinedExcludes = [...STORE_TEST_EXCLUDES, ...docSafeExcludes];

  for (const file of context.files) {
    const rel = file.relativePath;
    if (rel.endsWith('.lock') || rel.endsWith('package-lock.json') || rel === 'CHANGELOG.md') {
      continue;
    }
    if (!STORE_ELIGIBLE_EXTENSIONS.has(file.extension) && !rel.endsWith('Podfile')) {
      continue;
    }
    if (combinedExcludes.some((pat) => matchesPattern(rel, pat))) {
      continue;
    }
    const content = context.readFile(rel);
    if (content) {
      result.push({ relativePath: rel, content });
    }
  }

  return result;
}

export function runStoreComplianceChecks(
  context: EngineContext,
  config: ReleaseReadinessConfig['mobile']['storeCompliance'],
  excludePaths: string[],
  projectDetected: boolean,
): CheckResult[] {
  const results: CheckResult[] = [];
  const files = getEligibleFiles(context, excludePaths);

  // 1. Required URL & policy checks
  if (config.requirePrivacyPolicyUrl) {
    const matchFile = files.find((f) => PRIVACY_URL_REGEX.test(f.content));
    results.push(
      matchFile
        ? {
            id: 'MOB-STORE-PRIVACY-URL',
            category: 'mobile',
            name: 'Privacy Policy URL Presence',
            status: 'pass',
            severity: 'info',
            filePath: matchFile.relativePath,
            message: `Privacy policy HTTPS URL found in "${matchFile.relativePath}".`,
          }
        : {
            id: 'MOB-STORE-PRIVACY-URL',
            category: 'mobile',
            name: 'Privacy Policy URL Presence',
            status: 'fail',
            severity: 'error',
            message: 'No HTTPS privacy policy URL was found in application or documentation files.',
            remediation:
              'Add an accessible HTTPS privacy policy link in your app settings/paywall and store metadata.',
          },
    );
  }

  if (config.requireTermsUrl) {
    const matchFile = files.find((f) => TERMS_URL_REGEX.test(f.content));
    results.push(
      matchFile
        ? {
            id: 'MOB-STORE-TERMS-URL',
            category: 'mobile',
            name: 'Terms of Service / EULA URL Presence',
            status: 'pass',
            severity: 'info',
            filePath: matchFile.relativePath,
            message: `Terms/EULA HTTPS URL found in "${matchFile.relativePath}".`,
          }
        : {
            id: 'MOB-STORE-TERMS-URL',
            category: 'mobile',
            name: 'Terms of Service / EULA URL Presence',
            status: 'fail',
            severity: 'error',
            message: 'No HTTPS Terms of Service / EULA URL was found.',
            remediation:
              'Add an HTTPS Terms of Service / EULA link (required for auto-renewable App Store subscriptions).',
          },
    );
  }

  if (config.requireSupportUrl) {
    const matchFile = files.find((f) => SUPPORT_URL_REGEX.test(f.content));
    results.push(
      matchFile
        ? {
            id: 'MOB-STORE-SUPPORT-URL',
            category: 'mobile',
            name: 'Support Contact URL Presence',
            status: 'pass',
            severity: 'info',
            filePath: matchFile.relativePath,
            message: `Support URL or contact email found in "${matchFile.relativePath}".`,
          }
        : {
            id: 'MOB-STORE-SUPPORT-URL',
            category: 'mobile',
            name: 'Support Contact URL Presence',
            status: 'fail',
            severity: 'error',
            message: 'No HTTPS support URL or support mailto address was found.',
            remediation: 'Provide an accessible support URL or contact email in your app/docs.',
          },
    );
  }

  if (config.requireAccountDeletionReference) {
    const matchFile = files.find((f) => ACCOUNT_DELETION_REGEX.test(f.content));
    results.push(
      matchFile
        ? {
            id: 'MOB-STORE-ACCOUNT-DELETION',
            category: 'mobile',
            name: 'Account Deletion Flow Reference',
            status: 'pass',
            severity: 'info',
            filePath: matchFile.relativePath,
            message: `Account deletion reference found in "${matchFile.relativePath}".`,
          }
        : {
            id: 'MOB-STORE-ACCOUNT-DELETION',
            category: 'mobile',
            name: 'Account Deletion Flow Reference',
            status: 'fail',
            severity: 'error',
            message: 'No in-app or documented account deletion flow/URL reference was found.',
            remediation:
              'Implement and link an account deletion path (App Store Guideline 5.1.1(v) & Google Play Data Safety).',
          },
    );
  }

  for (const url of config.requiredUrls) {
    const matchFile = files.find((f) => f.content.includes(url));
    const safeId = url.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 48);
    results.push(
      matchFile
        ? {
            id: `MOB-STORE-REQ-URL-${safeId}`,
            category: 'mobile',
            name: `Required Store URL: ${url}`,
            status: 'pass',
            severity: 'info',
            filePath: matchFile.relativePath,
            message: `Required URL "${url}" found in "${matchFile.relativePath}".`,
          }
        : {
            id: `MOB-STORE-REQ-URL-${safeId}`,
            category: 'mobile',
            name: `Required Store URL: ${url}`,
            status: 'fail',
            severity: 'error',
            message: `Required store/legal URL "${url}" was not found in repository files.`,
            remediation: `Ensure "${url}" is referenced in your app UI or store metadata documentation.`,
          },
    );
  }

  // 2. Subscriptions & IAP guardrails
  if (config.checkSubscriptions && projectDetected) {
    const iapFile = files.find((f) => IAP_SDK_REGEX.test(f.content));
    if (!iapFile) {
      results.push({
        id: 'MOB-IAP-SKIP',
        category: 'mobile',
        name: 'In-App Purchase & Subscription Guardrails',
        status: 'skip',
        severity: 'info',
        message: 'No mobile IAP or subscription SDK usage detected; skipping IAP guardrails.',
      });
    } else {
      if (config.requireRestorePurchases) {
        const restoreFile = files.find((f) => RESTORE_PURCHASES_REGEX.test(f.content));
        results.push(
          restoreFile
            ? {
                id: 'MOB-IAP-RESTORE',
                category: 'mobile',
                name: 'Restore Purchases Flow',
                status: 'pass',
                severity: 'info',
                filePath: restoreFile.relativePath,
                message: `Restore purchases handling detected in "${restoreFile.relativePath}".`,
              }
            : {
                id: 'MOB-IAP-RESTORE',
                category: 'mobile',
                name: 'Restore Purchases Flow',
                status: 'fail',
                severity: 'error',
                filePath: iapFile.relativePath,
                message: `IAP/subscription SDK detected in "${iapFile.relativePath}", but no restore-purchases flow was found.`,
                remediation:
                  'Expose a working "Restore Purchases" button calling restorePurchases / StoreKit sync (App Store Guideline 3.1.1).',
              },
        );
      }

      if (config.requireSubscriptionDisclosures) {
        const disclosureFile = files.find((f) => SUBSCRIPTION_DISCLOSURE_REGEX.test(f.content));
        results.push(
          disclosureFile
            ? {
                id: 'MOB-IAP-DISCLOSURE',
                category: 'mobile',
                name: 'Subscription Terms & Renewal Disclosures',
                status: 'pass',
                severity: 'info',
                filePath: disclosureFile.relativePath,
                message: `Subscription renewal/cancellation disclosure text detected in "${disclosureFile.relativePath}".`,
              }
            : {
                id: 'MOB-IAP-DISCLOSURE',
                category: 'mobile',
                name: 'Subscription Terms & Renewal Disclosures',
                status: 'warn',
                severity: 'warning',
                filePath: iapFile.relativePath,
                message: `IAP/subscription SDK detected in "${iapFile.relativePath}", but no auto-renewal or cancellation disclosure wording was found.`,
                remediation:
                  'Include clear auto-renewal, cancellation, and subscription terms disclosures near your purchase UI.',
              },
        );
      }
    }
  }

  return results;
}
