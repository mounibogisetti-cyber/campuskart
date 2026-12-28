import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { DEFAULT_APPROVED_DOMAINS, DEFAULT_CATEGORIES, DEFAULT_COLLEGE_CONFIGS } from '@/src/lib/constants';
import { auth } from '@/src/lib/firebase';
import { fetchAdminSettings } from '@/src/services/adminService';
import { checkIsAdmin, ensureUserDocuments, refreshAuthUser } from '@/src/services/authService';
import { addFavourite, fetchUserFavourites, removeFavourite } from '@/src/services/marketplaceService';
import { subscribeToNotifications } from '@/src/services/notificationService';
import type { AdminSettings, NotificationItem, UserPrivate, UserPublic } from '@/src/types';

interface AppContextValue {
  authReady: boolean;
  user: User | null;
  emailVerified: boolean;
  publicProfile: UserPublic | null;
  privateProfile: UserPrivate | null;
  isAdmin: boolean;
  canPublish: boolean;
  settings: AdminSettings;
  favouriteIds: Set<string>;
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  toggleFavourite: (listingId: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  toast: { message: string; type: 'success' | 'error' | 'info' } | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  clearToast: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [publicProfile, setPublicProfile] = useState<UserPublic | null>(null);
  const [privateProfile, setPrivateProfile] = useState<UserPrivate | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [favouriteIds, setFavouriteIds] = useState<Set<string>>(new Set());
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [settings, setSettings] = useState<AdminSettings>({
    approvedDomains: DEFAULT_APPROVED_DOMAINS,
    collegeConfigs: DEFAULT_COLLEGE_CONFIGS,
    categories: DEFAULT_CATEGORIES,
    allowPublicRegistration: true,
  });
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshSettings = useCallback(async () => {
    const loaded = await fetchAdminSettings();
    setSettings(loaded);
  }, []);

  const hydrateUser = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setEmailVerified(false);
      setPublicProfile(null);
      setPrivateProfile(null);
      setIsAdmin(false);
      setFavouriteIds(new Set());
      setNotifications([]);
      return;
    }
    setEmailVerified(Boolean(firebaseUser.emailVerified));
    try {
      const [{ publicProfile: pub, privateProfile: priv }, adminFlag, favs] = await Promise.all([
        ensureUserDocuments(firebaseUser),
        checkIsAdmin(firebaseUser),
        fetchUserFavourites(firebaseUser.uid).catch(() => []),
      ]);
      setPublicProfile(pub);
      setPrivateProfile(priv);
      setIsAdmin(adminFlag);
      setFavouriteIds(new Set(favs.map((f) => f.listingId)));
    } catch (err) {
      console.error('Failed to hydrate user profile:', err);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      await hydrateUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, [hydrateUser]);

  // Real-time notifications listener
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) {
      setNotifications([]);
      return;
    }
    const unsub = subscribeToNotifications(
      uid,
      (items) => setNotifications(items),
      () => setNotifications([])
    );
    return unsub;
  }, [authReady, uid]);

  const refreshProfile = useCallback(async () => {
    const updated = await refreshAuthUser();
    // Preserve the real Firebase User class instance (do NOT shallow-spread it)
    setUser(updated);
    setEmailVerified(Boolean(updated?.emailVerified));
    await hydrateUser(updated);
  }, [hydrateUser]);

  const toggleFavourite = useCallback(
    async (listingId: string) => {
      if (!user) {
        showToast('Please sign in to save favourites.', 'info');
        return;
      }
      if (publicProfile?.isBlocked) {
        showToast('Your account is suspended and cannot save favourites.', 'error');
        return;
      }
      if (!emailVerified && !isAdmin) {
        showToast('Verify your email address to save favourites.', 'info');
        return;
      }
      const already = favouriteIds.has(listingId);
      setFavouriteIds((prev) => {
        const next = new Set(prev);
        if (already) next.delete(listingId);
        else next.add(listingId);
        return next;
      });
      try {
        if (already) {
          await removeFavourite(user.uid, listingId);
          showToast('Removed from favourites.', 'info');
        } else {
          await addFavourite(user.uid, listingId);
          showToast('Saved to favourites.', 'success');
        }
      } catch {
        setFavouriteIds((prev) => {
          const next = new Set(prev);
          if (already) next.add(listingId);
          else next.delete(listingId);
          return next;
        });
        showToast('Could not update favourites. Please try again.', 'error');
      }
    },
    [user, publicProfile, emailVerified, isAdmin, favouriteIds, showToast]
  );

  const canPublish = useMemo(() => {
    if (!user || !publicProfile) return false;
    if (publicProfile.isBlocked) return false;
    if (isAdmin) return true;
    return Boolean(emailVerified && publicProfile.campusVerified);
  }, [user, publicProfile, isAdmin, emailVerified]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      authReady,
      user,
      emailVerified,
      publicProfile,
      privateProfile,
      isAdmin,
      canPublish,
      settings,
      favouriteIds,
      notifications,
      unreadNotificationsCount,
      toggleFavourite,
      refreshProfile,
      refreshSettings,
      toast,
      showToast,
      clearToast,
    }),
    [
      authReady,
      user,
      emailVerified,
      publicProfile,
      privateProfile,
      isAdmin,
      canPublish,
      settings,
      favouriteIds,
      notifications,
      unreadNotificationsCount,
      toggleFavourite,
      refreshProfile,
      refreshSettings,
      toast,
      showToast,
      clearToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
