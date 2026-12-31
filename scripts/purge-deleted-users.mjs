// Permanently removes deleted accounts from Firebase Auth + Firestore. Works on the free plan.
// Usage (dry run):  GOOGLE_APPLICATION_CREDENTIALS=key.json node scripts/purge-deleted-users.mjs
// Delete:           ... node scripts/purge-deleted-users.mjs --apply
// Specific emails:  ... node scripts/purge-deleted-users.mjs --email=a@x.com,b@y.com --apply
// Requires: npm --prefix functions install
import { createRequire } from 'node:module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const OWNER_EMAIL = 'ahmed.hamdan.eg@gmail.com';
const apply = process.argv.includes('--apply');
const emails = (process.argv.find((a) => a.startsWith('--email='))?.slice(8) || '')
  .toLowerCase().split(',').filter(Boolean);

const app = initializeApp({ credential: applicationDefault() });
const auth = getAuth(app);
const db = getFirestore(app, process.env.FIRESTORE_DATABASE_ID || '(default)');

const authUsers = [];
let pageToken;
do {
  const page = await auth.listUsers(1000, pageToken);
  authUsers.push(...page.users);
  pageToken = page.pageToken;
} while (pageToken);
const docs = new Map((await db.collection('users').get()).docs.map((d) => [d.id, d.data()]));

const targets = new Map();
for (const [uid, d] of docs) {
  const email = String(d.email || '').toLowerCase();
  if (emails.length ? emails.includes(email) : d.deleted === true) targets.set(uid, email);
}
for (const u of authUsers) {
  const email = (u.email || '').toLowerCase();
  if (emails.includes(email)) targets.set(u.uid, email);
}
for (const [uid, email] of targets) if (email === OWNER_EMAIL) targets.delete(uid);

console.log(`${apply ? 'Deleting' : 'Would delete'} ${targets.size} account(s):`);
for (const [uid, email] of targets) {
  console.log(`  ${email || '(no email)'}  ${uid}`);
  if (!apply) continue;
  await auth.deleteUser(uid).catch((e) => { if (e.code !== 'auth/user-not-found') throw e; });
  await db.collection('users').doc(uid).delete();
}

const orphans = authUsers.filter((u) => !docs.has(u.uid) && !targets.has(u.uid) && u.email !== OWNER_EMAIL);
if (orphans.length) {
  console.log('\nAuth accounts with no profile (review, then pass them with --email):');
  orphans.forEach((u) => console.log(`  ${u.email || u.uid}`));
}
