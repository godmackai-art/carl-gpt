import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import {
  createConversation,
  deleteAllUserFirestoreData,
  ensureUserProfile,
  saveMessage,
  syncDailyUsageSnapshot,
  updateConversation,
  updateUserProfileFields,
} from '../firebase/firestoreService';
import { apiFetch, migrateGuestSession } from '../services/api';
import type {
  AppConfigStatus,
  DailyTokenUsage,
  SubscriptionState,
  ThemePreference,
  UsageLimits,
  UsageMetrics,
  UserProfile,
  VoiceName,
} from '../types';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  subscription: SubscriptionState | null;
  usage: UsageMetrics | null;
  dailyUsage: DailyTokenUsage | null;
  limits: UsageLimits | null;
  configStatus: AppConfigStatus | null;
  isAdmin: boolean;
  authReady: boolean;
  migratedConversationId: string | null;
  clearMigratedConversationId: () => void;
  setDailyUsage: (next: DailyTokenUsage) => void;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshSubscription: (syncWithStripe?: boolean) => Promise<SubscriptionState | null>;
  refreshUsage: () => Promise<void>;
  updatePreferences: (updates: Partial<{
    displayName: string;
    photoURL: string;
    themePreference: ThemePreference;
    languagePreference: string;
    voicePreference: VoiceName;
    customInstructions: string;
    memoryEnabled: boolean;
    responseStyle: string;
    formattingPreference: string;
    interests: string;
  }>) => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setPreference: setThemePref } = useTheme();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionState | null>(null);
  const [usage, setUsage] = useState<UsageMetrics | null>(null);
  const [dailyUsage, setDailyUsageState] = useState<DailyTokenUsage | null>(null);
  const [limits, setLimits] = useState<UsageLimits | null>(null);
  const [configStatus, setConfigStatus] = useState<AppConfigStatus | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [migratedConversationId, setMigratedConversationId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/config/status', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setConfigStatus(data as AppConfigStatus);
      })
      .catch(() => {
        // leave null
      });
  }, []);

  const setDailyUsage = useCallback((next: DailyTokenUsage) => {
    setDailyUsageState(next);
    if (auth.currentUser) {
      void syncDailyUsageSnapshot(auth.currentUser.uid, next);
    }
  }, []);

  const refreshSubscription = useCallback(async (syncWithStripe = false) => {
    if (!auth.currentUser) return null;
    try {
      const data = await apiFetch<SubscriptionState>(
        `/api/user/subscription${syncWithStripe ? '?refresh=true' : ''}`,
      );
      setSubscription(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  const refreshUsage = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const data = await apiFetch<{
        usage: UsageMetrics;
        limits: UsageLimits;
        dailyUsage?: DailyTokenUsage;
      }>('/api/user/usage');
      setUsage(data.usage);
      setLimits(data.limits);
      if (data.dailyUsage) {
        setDailyUsageState(data.dailyUsage);
        void syncDailyUsageSnapshot(auth.currentUser.uid, data.dailyUsage);
      }
    } catch {
      // ignore non-fatal usage fetch errors
    }
  }, []);

  const attemptGuestMigration = useCallback(async (uid: string) => {
    try {
      const result = await migrateGuestSession();
      if (!result.migrated || !result.conversation || result.conversation.messages.length === 0) {
        return;
      }
      const { title, model, messages } = result.conversation;
      const conv = await createConversation(uid, title, model);
      let lastPreview = '';
      for (const msg of messages) {
        await saveMessage(uid, conv.conversationId, {
          role: msg.role,
          content: msg.content,
          model: msg.model || (msg.role === 'assistant' ? model : undefined),
          status: 'complete',
        });
        if (msg.role === 'assistant') {
          lastPreview = msg.content.slice(0, 140);
        }
      }
      await updateConversation(uid, conv.conversationId, {
        messageCount: messages.length,
        lastMessagePreview: lastPreview,
      });
      setMigratedConversationId(conv.conversationId);
    } catch {
      // Non-fatal: do not block login if guest migration fails or no guest session exists
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setSubscription(null);
        setUsage(null);
        setDailyUsageState(null);
        setLimits(null);
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      try {
        const prof = await ensureUserProfile({
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || user.email?.split('@')[0] || 'User',
          photoURL: user.photoURL,
          emailVerified: user.emailVerified,
        });
        setProfile(prof);
        if (prof.themePreference) {
          setThemePref(prof.themePreference);
        }
      } catch (err) {
        console.error('Failed to sync Firestore profile:', err);
      }

      try {
        const boot = await apiFetch<{
          user: { isAdmin: boolean };
          subscription: SubscriptionState;
          dailyUsage?: DailyTokenUsage;
        }>('/api/user/bootstrap', {
          method: 'POST',
          body: JSON.stringify({
            displayName: user.displayName || user.email?.split('@')[0] || 'User',
          }),
        });
        setIsAdmin(Boolean(boot.user?.isAdmin));
        setSubscription(boot.subscription);
        if (boot.dailyUsage) {
          setDailyUsageState(boot.dailyUsage);
          void syncDailyUsageSnapshot(user.uid, boot.dailyUsage);
        }
      } catch {
        // non-fatal during cold start
      }

      await attemptGuestMigration(user.uid);
      await refreshUsage();
      setAuthReady(true);
    });
    return unsubscribe;
  }, [attemptGuestMigration, refreshUsage, setThemePref]);

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: name.trim() });
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Verification email may fail in unconfigured sandboxes; user can resend later
    }
    await ensureUserProfile({
      uid: cred.user.uid,
      email: cred.user.email || email.trim(),
      displayName: name.trim(),
      photoURL: cred.user.photoURL,
      emailVerified: cred.user.emailVerified,
    });
  };

  const loginWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const logout = async () => {
    await signOut(auth);
  };

  const requestPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) throw new Error('Not signed in');
    await sendEmailVerification(auth.currentUser);
  };

  const updatePreferences = async (
    updates: Partial<{
      displayName: string;
      photoURL: string;
      themePreference: ThemePreference;
      languagePreference: string;
      voicePreference: VoiceName;
      customInstructions: string;
      memoryEnabled: boolean;
      responseStyle: string;
      formattingPreference: string;
      interests: string;
    }>,
  ) => {
    if (!auth.currentUser) return;
    await updateUserProfileFields(auth.currentUser.uid, updates);
    if (updates.displayName || updates.photoURL) {
      await updateProfile(auth.currentUser, {
        ...(updates.displayName ? { displayName: updates.displayName } : {}),
        ...(updates.photoURL ? { photoURL: updates.photoURL } : {}),
      });
    }
    if (updates.themePreference) {
      setThemePref(updates.themePreference);
    }
    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
  };

  const deleteAccount = async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('Not signed in.');
    await apiFetch('/api/user/delete', { method: 'POST' });
    await deleteAllUserFirestoreData(user.uid);
    await deleteUser(user);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        subscription,
        usage,
        dailyUsage,
        limits,
        configStatus,
        isAdmin,
        authReady,
        migratedConversationId,
        clearMigratedConversationId: () => setMigratedConversationId(null),
        setDailyUsage,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        requestPasswordReset,
        resendVerificationEmail,
        refreshSubscription,
        refreshUsage,
        updatePreferences,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
