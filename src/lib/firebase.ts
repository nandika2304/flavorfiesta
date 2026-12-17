import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

export interface FirebaseClientBundle {
  auth: Auth;
  googleAuthProvider: GoogleAuthProvider;
}

function getBuildTimeFirebaseConfig() {
  return {
    ...defaultFirebaseConfig,
    ...(import.meta.env.VITE_FIREBASE_API_KEY
      ? { apiKey: import.meta.env.VITE_FIREBASE_API_KEY }
      : {}),
    ...(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN
      ? { authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN }
      : {}),
    ...(import.meta.env.VITE_FIREBASE_PROJECT_ID
      ? { projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID }
      : {}),
    ...(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET
      ? { storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET }
      : {}),
    ...(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID
      ? { messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID }
      : {}),
    ...(import.meta.env.VITE_FIREBASE_APP_ID
      ? { appId: import.meta.env.VITE_FIREBASE_APP_ID }
      : {}),
  };
}

let clientPromise: Promise<FirebaseClientBundle> | null = null;

export function getFirebaseClient(): Promise<FirebaseClientBundle> {
  if (clientPromise) return clientPromise;

  clientPromise = (async () => {
    const baseConfig = getBuildTimeFirebaseConfig();
    let finalConfig = baseConfig;

    try {
      const res = await fetch('/api/public-config');
      if (res.ok) {
        const data = (await res.json()) as {
          firebaseConfig?: Partial<typeof baseConfig>;
        };
        if (data?.firebaseConfig?.apiKey && data?.firebaseConfig?.projectId) {
          finalConfig = {
            ...baseConfig,
            ...Object.fromEntries(
              Object.entries(data.firebaseConfig).filter(
                ([, val]) => typeof val === 'string' && val.trim().length > 0
              )
            ),
          };
        }
      }
    } catch {
      // Fall back to build-time/default config if runtime endpoint is unreachable
    }

    const app = getApps().length ? getApp() : initializeApp(finalConfig);
    const auth = getAuth(app);
    const googleAuthProvider = new GoogleAuthProvider();
    googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
    return { auth, googleAuthProvider };
  })();

  return clientPromise;
}
