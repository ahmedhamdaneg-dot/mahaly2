#!/usr/bin/env node
/**
 * Phase 45-B1: i18n Hardcoded Arabic Audit Script
 * Scans src/components and src/config for remaining hardcoded Arabic strings,
 * counts t() translation calls per screen, computes coverage %, and optionally
 * writes src/i18n/auditSnapshot.json for the Owner Panel i18n audit tab.
 *
 * Usage:
 *   node scripts/audit-i18n.mjs
 *   node scripts/audit-i18n.mjs --write
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TARGET_DIRS = ['src/components', 'src/config'];
const B1_SCOPE_FILES = new Set([
  'src/components/UnifiedBluePortalLayout.tsx',
  'src/components/LoginScreen.tsx',
  'src/components/AppHeader.tsx',
  'src/components/HomeLauncherView.tsx',
  'src/components/PageBackBar.tsx',
  'src/components/HomeSkeleton.tsx',
  'src/components/ErrorBoundary.tsx',
  'src/components/ConfirmModal.tsx',
  'src/components/AppearancePanel.tsx',
  'src/components/SettingsView.tsx',
]);

const B3_SCOPE_FILES = new Set([
  'src/components/PurchasesView.tsx',
  'src/components/PurchaseReturnsView.tsx',
  'src/components/PurchaseOrdersView.tsx',
  'src/components/ReceiptsView.tsx',
  'src/components/DisbursementsView.tsx',
  'src/components/TreasuryView.tsx',
  'src/components/ChequesInstallmentsView.tsx',
  'src/components/InvoicesView.tsx',
  'src/components/ProfitLossView.tsx',
  'src/components/TaxesView.tsx',
  'src/components/ReportsView.tsx',
  'src/components/SalesAnalyticsView.tsx',
  'src/components/DailyMovementsView.tsx',
  'src/components/PartnersView.tsx',
  'src/components/PartnerWithdrawalsView.tsx',
  'src/components/PartnerMonthlyReportView.tsx',
  'src/components/partners/OwnerReportView.tsx',
  'src/components/partners/PartnerContractView.tsx',
  'src/components/partners/PartnerStatementView.tsx',
  'src/components/partners/WhatIfSimulatorTab.tsx',
]);

const B4_SCOPE_FILES = new Set([
  'src/components/WhatsAppSendModal.tsx',
  'src/components/AuditLogView.tsx',
  'src/components/SessionLockModal.tsx',
  'src/components/ForcedPasswordChangeModal.tsx',
  'src/components/DataIntegrityView.tsx',
  'src/components/OnboardingTourModal.tsx',
  'src/components/WhatsNewView.tsx',
  'src/components/UserGuideView.tsx',
  'src/components/NotFoundPage.tsx',
  'src/components/LegalConsentModal.tsx',
  'src/components/PublicLegalPage.tsx',
  'src/components/PWAInstallButton.tsx',
  'src/components/BarcodeScannerModal.tsx',
  'src/components/BarcodeLabelsModal.tsx',
  'src/components/OpeningBalancesWizardModal.tsx',
  'src/components/OwnerNewRequestToast.tsx',
  'src/components/StoreLogo.tsx',
  'src/components/layout/AdaptiveLayout.tsx',
  'src/components/AppRouter.tsx',
  'src/components/DeliveriesView.tsx',
  'src/components/WarrantiesView.tsx',
  'src/components/CustomerProjectsView.tsx',
  'src/components/UsersRolesView.tsx',
]);

const IN_SCOPE_FILES = new Set([...B1_SCOPE_FILES, ...B3_SCOPE_FILES, ...B4_SCOPE_FILES]);

const ARABIC_RE = /[\u0600-\u06FF]/;
const T_CALL_RE = /\b(?:t|tUi|tGlobal)\s*\(\s*['"`][a-zA-Z0-9_.-]+['"`]/g;
const LITERAL_RE = /(['"`])((?:\\.|(?!\1)[^\\\n])*[\u0600-\u06FF](?:\\.|(?!\1)[^\\\n])*)\1|>([^<{]*[\u0600-\u06FF][^<{]*)</g;

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function scanFile(absPath) {
  const rel = path.relative(ROOT, absPath).replace(/\\/g, '/');
  const raw = fs.readFileSync(absPath, 'utf8');
  const code = stripComments(raw);
  const tMatches = code.match(T_CALL_RE) || [];
  const tCalls = tMatches.length;

  const hardcodedSet = new Set();
  const samples = [];
  let m;
  LITERAL_RE.lastIndex = 0;
  while ((m = LITERAL_RE.exec(code)) !== null) {
    const candidate = (m[2] ?? m[3] ?? '').trim();
    if (!candidate || !ARABIC_RE.test(candidate)) continue;
    // Skip pure Arabic letter regex ranges or single punctuation
    if (candidate.length <= 1) continue;
    if (/^[أ-ي\s-]+$/.test(candidate) && candidate.length <= 3) continue;
    if (!hardcodedSet.has(candidate)) {
      hardcodedSet.add(candidate);
      if (samples.length < 4) samples.push(candidate.slice(0, 42));
    }
  }

  const hardcodedCount = hardcodedSet.size;
  const total = tCalls + hardcodedCount;
  const coveragePct = total === 0 ? 100 : Math.round((tCalls / total) * 100);
  const scope = B1_SCOPE_FILES.has(rel)
    ? 'B1'
    : B3_SCOPE_FILES.has(rel)
      ? 'B3'
      : B4_SCOPE_FILES.has(rel)
        ? 'B4'
        : 'later';
  const inScope = scope !== 'later';

  return {
    file: rel,
    screen: path.basename(rel, path.extname(rel)),
    scope,
    inScope,
    tCalls,
    hardcodedCount,
    coveragePct,
    samples,
  };
}

const files = TARGET_DIRS.flatMap((d) => walk(path.join(ROOT, d)));
const entries = files
  .map(scanFile)
  .filter((e) => e.inScope || e.hardcodedCount > 0 || e.tCalls > 0)
  .sort((a, b) => {
    const order = { B1: 0, B3: 1, B4: 2, later: 3 };
    if (order[a.scope] !== order[b.scope]) return order[a.scope] - order[b.scope];
    return b.hardcodedCount - a.hardcodedCount;
  });

function summarize(list) {
  const tCalls = list.reduce((s, e) => s + e.tCalls, 0);
  const hardcodedCount = list.reduce((s, e) => s + e.hardcodedCount, 0);
  const coveragePct =
    tCalls + hardcodedCount === 0
      ? 100
      : Math.round((tCalls / (tCalls + hardcodedCount)) * 100);
  return { screens: list.length, tCalls, hardcodedCount, coveragePct };
}

const b1Entries = entries.filter((e) => e.scope === 'B1');
const b3Entries = entries.filter((e) => e.scope === 'B3');
const b4Entries = entries.filter((e) => e.scope === 'B4');
const inScopeEntries = entries.filter((e) => e.inScope);
const b1Summary = summarize(b1Entries);
const b3Summary = summarize(b3Entries);
const b4Summary = summarize(b4Entries);
const inScopeSummary = summarize(inScopeEntries);
const overallSummary = summarize(entries);

const snapshot = {
  generatedAt: new Date().toISOString(),
  b1Summary,
  b3Summary,
  b4Summary,
  inScopeSummary,
  overallSummary,
  entries,
};

if (process.argv.includes('--write')) {
  const outPath = path.join(ROOT, 'src/i18n/auditSnapshot.json');
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(`Wrote i18n audit snapshot to ${path.relative(ROOT, outPath)}`);
}

console.log('\n=== Phase 45-B1/B3/B4 i18n Audit Summary ===');
console.log(
  `B1 scope (${b1Summary.screens} screens): ${b1Summary.coveragePct}% covered (${b1Summary.tCalls} t() calls, ${b1Summary.hardcodedCount} hardcoded Arabic strings)`
);
console.log(
  `B3 scope (${b3Summary.screens} screens): ${b3Summary.coveragePct}% covered (${b3Summary.tCalls} t() calls, ${b3Summary.hardcodedCount} hardcoded Arabic strings)`
);
console.log(
  `B4 scope (${b4Summary.screens} screens): ${b4Summary.coveragePct}% covered (${b4Summary.tCalls} t() calls, ${b4Summary.hardcodedCount} hardcoded Arabic strings)`
);
console.log(
  `Combined (${inScopeSummary.screens} screens): ${inScopeSummary.coveragePct}% covered (${inScopeSummary.tCalls} t() calls, ${inScopeSummary.hardcodedCount} hardcoded Arabic strings)`
);
console.log(
  `Overall  (${overallSummary.screens} files):   ${overallSummary.coveragePct}% covered (${overallSummary.tCalls} t() calls, ${overallSummary.hardcodedCount} hardcoded Arabic strings)\n`
);
console.log('Screen'.padEnd(32) + 'Scope'.padEnd(8) + 't()'.padStart(6) + 'Hard'.padStart(7) + 'Cov%'.padStart(7));
console.log('-'.repeat(60));
for (const e of b4Entries) {
  console.log(
    e.screen.padEnd(32) +
      e.scope.padEnd(8) +
      String(e.tCalls).padStart(6) +
      String(e.hardcodedCount).padStart(7) +
      `${e.coveragePct}%`.padStart(7)
  );
  if (e.hardcodedCount > 0) {
    console.log('   samples:', e.samples.join(' | '));
  }
}
