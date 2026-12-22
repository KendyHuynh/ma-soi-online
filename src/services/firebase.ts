import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import { initializeFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
  databaseId: (import.meta.env.VITE_FIREBASE_DATABASE_ID as string | undefined)?.trim() || undefined,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.authDomain &&
    firebaseConfig.appId,
);

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

export function getFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} {
  if (!isFirebaseConfigured) {
    throw new Error(
      'Chưa cấu hình biến môi trường Firebase (.env). Vui lòng dùng Chế độ Test Cục Bộ hoặc điền .env.',
    );
  }
  if (!appInstance) {
    appInstance = initializeApp({
      apiKey: firebaseConfig.apiKey!,
      authDomain: firebaseConfig.authDomain!,
      projectId: firebaseConfig.projectId!,
      storageBucket: firebaseConfig.storageBucket,
      messagingSenderId: firebaseConfig.messagingSenderId,
      appId: firebaseConfig.appId!,
    });
    authInstance = getAuth(appInstance);
    dbInstance = firebaseConfig.databaseId
      ? initializeFirestore(
          appInstance,
          { experimentalAutoDetectLongPolling: true },
          firebaseConfig.databaseId,
        )
      : initializeFirestore(appInstance, {
          experimentalAutoDetectLongPolling: true,
        });
  }
  return {
    app: appInstance,
    auth: authInstance!,
    db: dbInstance!,
  };
}

export async function ensureAnonymousAuth(): Promise<string> {
  const { auth } = getFirebaseServices();
  if (auth.currentUser) {
    return auth.currentUser.uid;
  }
  const cred = await signInAnonymously(auth);
  return cred.user.uid;
}

export function formatFirebaseError(err: unknown, fallback: string): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  const message = err instanceof Error ? err.message : '';
  const lower = `${code} ${message}`.toLowerCase();

  if (
    code === 'auth/operation-not-allowed' ||
    code === 'auth/admin-restricted-operation'
  ) {
    return `Chưa bật đăng nhập Anonymous trên Firebase Console (Authentication → Sign-in method → Anonymous → Enable). (${code})`;
  }
  if (code === 'auth/unauthorized-domain') {
    return `Tên miền này chưa được phép trên Firebase Auth. Hãy thêm "kendyhuynh.github.io" vào Authentication → Settings → Authorized domains. (${code})`;
  }
  if (code === 'permission-denied' || lower.includes('missing or insufficient permissions')) {
    return `Firestore từ chối quyền truy cập. Hãy kiểm tra tab Security (Rules) của database "${firebaseConfig.databaseId ?? '(default)'}" đã dán đúng firestore.rules và bấm Publish. (${code || 'permission-denied'})`;
  }
  if (
    code === 'unavailable' ||
    lower.includes('client is offline') ||
    lower.includes('failed to get document')
  ) {
    return `Không kết nối được Firestore (database "${firebaseConfig.databaseId ?? '(default)'}"). Hãy kiểm tra mạng internet hoặc cấu hình Database ID trên Firebase Console. (${code || message})`;
  }

  if (message) {
    return code && !message.includes(code) ? `${message} (${code})` : message;
  }
  return fallback;
}
