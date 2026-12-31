import { Analytics, getAnalytics, isSupported } from 'firebase/analytics';
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged } from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { FIREBASE_PUBLIC_CONFIG, isProductionBuild } from './config/appConfig';

const app = initializeApp(FIREBASE_PUBLIC_CONFIG);
export const firebaseApp = app;

export let analytics: Analytics | null = null;
if (typeof window !== 'undefined' && FIREBASE_PUBLIC_CONFIG.measurementId) {
  void isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      // ignore if analytics is blocked or unsupported
    });
}

function createPersistentFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
        },
        FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId
      );
    } catch {
      return getFirestore(app, FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId);
    }
  }
}

export const db = createPersistentFirestore();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      displayName?: string | null;
      email?: string | null;
      photoUrl?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  if (!isProductionBuild()) {
    console.error('Firestore Error:', {
      operationType: errInfo.operationType,
      path: errInfo.path,
      error: errInfo.error,
    });
  }
  throw new Error(JSON.stringify(errInfo));
}

let connectionChecked = false;
async function testConnection() {
  if (connectionChecked) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return;
  }
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (
      msg.includes('the client is offline') ||
      msg.includes('could not reach cloud firestore') ||
      msg.includes('unavailable')
    ) {
      if (!isProductionBuild()) {
        console.warn('Firestore operating in persistent offline cache mode.');
      }
    }
  }
}

if (typeof window !== 'undefined') {
  const unsubCheck = onAuthStateChanged(auth, (user) => {
    if (user && user.emailVerified) {
      void testConnection();
      unsubCheck();
    }
  });
}
