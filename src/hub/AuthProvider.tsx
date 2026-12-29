import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AvatarConfig } from '../client/avatar/schema';
import { useClientStore } from '../client/store';
import { auth } from './firebase';
import {
  fetchPeersInfo,
  getMyPrivateEmail,
  getUserProfile,
  listMyOutfits,
  loadAvatarFromCloud,
  subscribeFriendships,
  updatePresence,
} from './socialService';

interface AuthSyncProps {
  onApplyAvatar: (config: AvatarConfig) => void;
}

/**
 * Auth readiness gate + cloud profile/avatar/friends/presence sync.
 * Keeps Firestore listeners strictly gated behind authReady && authUid,
 * and cleans up every listener on sign-out or unmount.
 */
export function AuthSync({ onApplyAvatar }: AuthSyncProps) {
  const authUid = useClientStore((s) => s.authUid);
  const authReady = useClientStore((s) => s.authReady);
  const hasProfile = useClientStore((s) => s.userProfile !== null);
  const placeName = useClientStore((s) => s.placeName);
  const myPresenceStatus = useClientStore((s) => s.myPresenceStatus);

  // Subscribe to Firebase Auth state changes
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      const store = useClientStore.getState();
      if (!user) {
        store.clearSocialSession();
        store.setAuthSnapshot({
          authReady: true,
          authUid: null,
          authEmail: null,
          authDisplayName: null,
          authPhotoUrl: null,
          authEmailVerified: false,
        });
        return;
      }

      store.setAuthSnapshot({
        authReady: true,
        authUid: user.uid,
        authEmail: user.email,
        authDisplayName: user.displayName,
        authPhotoUrl: user.photoURL,
        authEmailVerified: user.emailVerified,
      });

      store.setProfileLoading(true);
      try {
        const profile = await getUserProfile(user.uid);
        store.setUserProfile(profile);

        if (profile) {
          const [privEmail, cloudAvatar, outfits] = await Promise.all([
            getMyPrivateEmail(user.uid).catch(() => null),
            loadAvatarFromCloud(user.uid).catch(() => null),
            listMyOutfits(user.uid).catch(() => []),
          ]);
          store.setPrivateEmail(privEmail);
          store.setOutfits(outfits);

          if (cloudAvatar) {
            store.setAvatar(cloudAvatar);
            onApplyAvatar(cloudAvatar);
            store.setCloudAvatarState({ loaded: true, syncedAt: Date.now() });
          } else {
            store.setCloudAvatarState({ loaded: true, syncedAt: null });
          }
        }
      } catch (err) {
        store.setSocialNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'تعذر تحميل بيانات الحساب.',
        });
      } finally {
        store.setProfileLoading(false);
      }
    });
    return () => unsub();
  }, [onApplyAvatar]);

  // Live friendships listener + peer lookup (gated on authReady + uid + profile)
  useEffect(() => {
    if (!authReady || !authUid || !hasProfile) return;

    const unsub = subscribeFriendships(authUid, (items) => {
      const store = useClientStore.getState();
      store.setFriendships(items);

      const peerIds = items
        .map((f) => (f.requesterId === authUid ? f.addresseeId : f.requesterId))
        .filter((id) => id !== authUid);

      if (peerIds.length > 0) {
        void fetchPeersInfo(peerIds).then(({ profiles, presence }) => {
          useClientStore.getState().mergePeerData(profiles, presence);
        });
      }
    });

    return () => unsub();
  }, [authReady, authUid, hasProfile]);

  // Lightweight online presence heartbeat (every 60s + focus/visibility changes)
  useEffect(() => {
    if (!authReady || !authUid || !hasProfile) return;

    const pushStatus = (status: 'online' | 'away' | 'offline'): void => {
      void updatePresence(authUid, status, placeName).catch(() => {
        // Ignore transient offline/unload failures
      });
    };

    pushStatus(myPresenceStatus);

    const onVisibility = (): void => {
      pushStatus(document.hidden ? 'away' : myPresenceStatus);
    };

    const intervalId = window.setInterval(() => {
      if (!document.hidden) {
        pushStatus(myPresenceStatus);
      }
    }, 60_000);

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authReady, authUid, hasProfile, myPresenceStatus, placeName]);

  return null;
}
