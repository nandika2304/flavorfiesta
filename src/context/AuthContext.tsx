import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { getFirebaseClient } from '../lib/firebase.ts';
import { api } from '../lib/api.ts';
import type { AppUser, UserCustomCover } from '../types.ts';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  appUser: AppUser | null;
  loading: boolean;
  favoriteIds: number[];
  customCovers: UserCustomCover[];
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | null>;
  toggleFavorite: (foodPlaceId: number) => Promise<boolean>;
  getEffectiveCoverUrl: (
    entityType: 'food_place' | 'area',
    entityId: number,
    fallbackUrl: string
  ) => string;
  hasCustomCover: (
    entityType: 'food_place' | 'area',
    entityId: number
  ) => boolean;
  refreshCustomCovers: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<number[]>([]);
  const [customCovers, setCustomCovers] = useState<UserCustomCover[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncUserProfile = useCallback(async (user: FirebaseUser | null) => {
    if (!user) {
      setAppUser(null);
      setFavoriteIds([]);
      setCustomCovers([]);
      setLoading(false);
      return;
    }

    try {
      const token = await user.getIdToken();
      const profile = await api.getMe(token);
      setAppUser(profile.user);
      setFavoriteIds(profile.favoriteIds || []);
      setCustomCovers(profile.customCovers || []);
    } catch (err) {
      console.error('Failed to sync profile:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    void getFirebaseClient()
      .then(({ auth }) => {
        if (!active) return;
        unsubscribe = onAuthStateChanged(auth, (user) => {
          setFirebaseUser(user);
          void syncUserProfile(user);
        });
      })
      .catch((err) => {
        console.error('Failed to initialize Firebase client:', err);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [syncUserProfile]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const { auth, googleAuthProvider } = await getFirebaseClient();
      const result = await signInWithPopup(auth, googleAuthProvider);
      setFirebaseUser(result.user);
      await syncUserProfile(result.user);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setAuthError(
          `Domain "${host}" is not authorized in Firebase Authentication. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`
        );
        return;
      }
      setAuthError('Unable to complete Google sign-in. Please allow popups and try again.');
    }
  }, [syncUserProfile]);

  const signOut = useCallback(async () => {
    const { auth } = await getFirebaseClient();
    await firebaseSignOut(auth);
    setFirebaseUser(null);
    setAppUser(null);
    setFavoriteIds([]);
    setCustomCovers([]);
  }, []);

  const getToken = useCallback(async () => {
    if (!firebaseUser) return null;
    return firebaseUser.getIdToken();
  }, [firebaseUser]);

  const refreshCustomCovers = useCallback(async () => {
    if (!firebaseUser) {
      setCustomCovers([]);
      return;
    }
    try {
      const token = await firebaseUser.getIdToken();
      const res = await api.getCustomCovers(token);
      setCustomCovers(res.customCovers || []);
    } catch (err) {
      console.error('Failed to refresh custom covers:', err);
    }
  }, [firebaseUser]);

  const getEffectiveCoverUrl = useCallback(
    (
      entityType: 'food_place' | 'area',
      entityId: number,
      fallbackUrl: string
    ) => {
      const found = customCovers.find(
        (c) => c.entityType === entityType && c.entityId === entityId
      );
      return found ? found.imageUrl : fallbackUrl;
    },
    [customCovers]
  );

  const hasCustomCover = useCallback(
    (entityType: 'food_place' | 'area', entityId: number) =>
      customCovers.some(
        (c) => c.entityType === entityType && c.entityId === entityId
      ),
    [customCovers]
  );

  const toggleFavorite = useCallback(
    async (foodPlaceId: number): Promise<boolean> => {
      if (!firebaseUser) {
        await signInWithGoogle();
        return false;
      }
      const token = await firebaseUser.getIdToken();
      const res = await api.toggleFavorite(token, foodPlaceId);
      setFavoriteIds((prev) =>
        res.favorited
          ? Array.from(new Set([...prev, foodPlaceId]))
          : prev.filter((id) => id !== foodPlaceId)
      );
      return res.favorited;
    },
    [firebaseUser, signInWithGoogle]
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        appUser,
        loading,
        favoriteIds,
        customCovers,
        authError,
        signInWithGoogle,
        signOut,
        getToken,
        toggleFavorite,
        getEffectiveCoverUrl,
        hasCustomCover,
        refreshCustomCovers,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
