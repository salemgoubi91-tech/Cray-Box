import {
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AvatarConfig, AvatarConfigSchema } from '../client/avatar/schema';
import { createUuid } from '../shared/math';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  BioSchema,
  DisplayNameSchema,
  FriendshipRecord,
  FriendshipStatus,
  makeFriendshipPairId,
  normalizeUsername,
  OutfitInputSchema,
  OutfitRecord,
  PLACE_NAME_MAX,
  PresenceRecord,
  PresenceStatus,
  PublicUserProfile,
  sanitizeAvatarForCloud,
  sanitizeHttpsUrl,
  sortedUidPair,
  UsernameSchema,
  UserProfileCreateSchema,
} from './socialSchemas';

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function mapUserProfile(uid: string, raw: Record<string, unknown>): PublicUserProfile {
  const balancesRaw =
    raw.balances && typeof raw.balances === 'object'
      ? (raw.balances as Record<string, unknown>)
      : {};
  return {
    uid,
    username: typeof raw.username === 'string' ? raw.username : '',
    displayName: typeof raw.displayName === 'string' ? raw.displayName : 'لاعب',
    bio: typeof raw.bio === 'string' ? raw.bio : '',
    avatarPhotoUrl:
      typeof raw.avatarPhotoUrl === 'string' ? sanitizeHttpsUrl(raw.avatarPhotoUrl) : '',
    role:
      raw.role === 'creator' || raw.role === 'moderator' || raw.role === 'admin'
        ? raw.role
        : 'player',
    balances: {
      spendable:
        typeof balancesRaw.spendable === 'number' && Number.isFinite(balancesRaw.spendable)
          ? Math.max(0, Math.floor(balancesRaw.spendable))
          : 0,
      earned:
        typeof balancesRaw.earned === 'number' && Number.isFinite(balancesRaw.earned)
          ? Math.max(0, Math.floor(balancesRaw.earned))
          : 0,
    },
    createdAtMs: tsToMs(raw.createdAt),
    updatedAtMs: tsToMs(raw.updatedAt),
  };
}

function mapFriendship(pairId: string, raw: Record<string, unknown>): FriendshipRecord | null {
  const requesterId = typeof raw.requesterId === 'string' ? raw.requesterId : '';
  const addresseeId = typeof raw.addresseeId === 'string' ? raw.addresseeId : '';
  const membersRaw = Array.isArray(raw.members) ? raw.members : [];
  if (
    !requesterId ||
    !addresseeId ||
    membersRaw.length !== 2 ||
    typeof membersRaw[0] !== 'string' ||
    typeof membersRaw[1] !== 'string'
  ) {
    return null;
  }
  const status: FriendshipStatus =
    raw.status === 'accepted' || raw.status === 'blocked' ? raw.status : 'pending';
  return {
    pairId,
    requesterId,
    addresseeId,
    members: [membersRaw[0], membersRaw[1]],
    status,
    blockedBy: typeof raw.blockedBy === 'string' ? raw.blockedBy : null,
    createdAtMs: tsToMs(raw.createdAt),
    updatedAtMs: tsToMs(raw.updatedAt),
  };
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAccount(uid: string | null, placeName: string): Promise<void> {
  if (uid) {
    try {
      await updatePresence(uid, 'offline', placeName);
    } catch {
      // Best-effort offline update before clearing auth session
    }
  }
  await signOut(auth);
}

export async function getUserProfile(uid: string): Promise<PublicUserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapUserProfile(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getMyPrivateEmail(uid: string): Promise<string | null> {
  const path = `users/${uid}/private/account`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return typeof data.email === 'string' ? data.email : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function isUsernameAvailable(rawUsername: string): Promise<boolean> {
  const username = UsernameSchema.parse(normalizeUsername(rawUsername));
  const path = `usernames/${username}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function registerUserProfile(
  user: User,
  rawUsername: string,
  rawDisplayName: string,
  currentPlaceName: string,
): Promise<PublicUserProfile> {
  const username = UsernameSchema.parse(normalizeUsername(rawUsername));
  const displayName = DisplayNameSchema.parse(rawDisplayName);
  const avatarPhotoUrl = sanitizeHttpsUrl(user.photoURL);

  const validated = UserProfileCreateSchema.parse({
    uid: user.uid,
    username,
    displayName,
    bio: '',
    avatarPhotoUrl,
    role: 'player',
    balances: { spendable: 0, earned: 0 },
  });

  const userRef = doc(db, 'users', user.uid);
  const usernameRef = doc(db, 'usernames', username);
  const privateRef = doc(db, 'users', user.uid, 'private', 'account');
  const presenceRef = doc(db, 'presence', user.uid);

  try {
    await runTransaction(db, async (tx) => {
      const existingUsername = await tx.get(usernameRef);
      if (existingUsername.exists()) {
        throw new Error('USERNAME_TAKEN');
      }
      const existingUser = await tx.get(userRef);
      if (existingUser.exists()) {
        throw new Error('PROFILE_ALREADY_EXISTS');
      }

      tx.set(usernameRef, {
        uid: user.uid,
        username,
        createdAt: serverTimestamp(),
      });

      tx.set(userRef, {
        uid: validated.uid,
        username: validated.username,
        displayName: validated.displayName,
        bio: validated.bio,
        avatarPhotoUrl: validated.avatarPhotoUrl ?? '',
        role: 'player',
        balances: { spendable: 0, earned: 0 },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (user.email) {
        tx.set(privateRef, {
          uid: user.uid,
          email: user.email,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(presenceRef, {
        uid: user.uid,
        status: 'online',
        currentPlaceName: currentPlaceName.slice(0, PLACE_NAME_MAX),
        lastSeenAt: serverTimestamp(),
      });
    });

    const created = await getUserProfile(user.uid);
    if (!created) {
      throw new Error('تعذر قراءة الملف بعد إنشائه.');
    }
    return created;
  } catch (error) {
    if (error instanceof Error && (error.message === 'USERNAME_TAKEN' || error.message === 'PROFILE_ALREADY_EXISTS')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function updateMyProfile(
  uid: string,
  input: { displayName: string; bio: string; avatarPhotoUrl?: string },
): Promise<void> {
  const displayName = DisplayNameSchema.parse(input.displayName);
  const bio = BioSchema.parse(input.bio);
  const patch: Record<string, unknown> = {
    displayName,
    bio,
    updatedAt: serverTimestamp(),
  };
  if (input.avatarPhotoUrl !== undefined) {
    patch.avatarPhotoUrl = sanitizeHttpsUrl(input.avatarPhotoUrl);
  }
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAvatarToCloud(uid: string, config: AvatarConfig): Promise<AvatarConfig> {
  const clean = sanitizeAvatarForCloud(config);
  const path = `avatars/${uid}`;
  try {
    await setDoc(doc(db, 'avatars', uid), {
      uid,
      rigType: clean.rigType,
      bodyColors: clean.bodyColors,
      scales: clean.scales,
      shirtId: clean.shirtId,
      pantsId: clean.pantsId,
      tshirtId: clean.tshirtId,
      accessories: clean.accessories,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadAvatarFromCloud(uid: string): Promise<AvatarConfig | null> {
  const path = `avatars/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'avatars', uid));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    const parsed = AvatarConfigSchema.safeParse({
      rigType: raw.rigType,
      bodyColors: raw.bodyColors,
      scales: raw.scales,
      shirtId: raw.shirtId,
      pantsId: raw.pantsId,
      tshirtId: raw.tshirtId,
      accessories: raw.accessories,
    });
    return parsed.success ? parsed.data : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveOutfit(
  uid: string,
  name: string,
  description: string,
  avatarConfig: AvatarConfig,
): Promise<OutfitRecord> {
  const cleanConfig = sanitizeAvatarForCloud(avatarConfig);
  const validated = OutfitInputSchema.parse({
    name,
    description,
    avatarConfig: cleanConfig,
  });
  const id = createUuid();
  const path = `outfits/${id}`;
  try {
    await setDoc(doc(db, 'outfits', id), {
      userId: uid,
      name: validated.name,
      description: validated.description,
      avatarConfig: validated.avatarConfig,
      createdAt: serverTimestamp(),
    });
    return {
      id,
      userId: uid,
      name: validated.name,
      description: validated.description,
      avatarConfig: validated.avatarConfig,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listMyOutfits(uid: string): Promise<OutfitRecord[]> {
  const path = 'outfits';
  try {
    const q = query(
      collection(db, 'outfits'),
      where('userId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    const out: OutfitRecord[] = [];
    for (const d of snap.docs) {
      const raw = d.data() as Record<string, unknown>;
      const parsed = AvatarConfigSchema.safeParse(raw.avatarConfig);
      if (!parsed.success) continue;
      out.push({
        id: d.id,
        userId: String(raw.userId ?? uid),
        name: String(raw.name ?? ''),
        description: String(raw.description ?? ''),
        avatarConfig: parsed.data,
        createdAtMs: tsToMs(raw.createdAt),
      });
    }
    return out.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteOutfitById(outfitId: string): Promise<void> {
  const path = `outfits/${outfitId}`;
  try {
    await deleteDoc(doc(db, 'outfits', outfitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function lookupUserByUsername(
  rawUsername: string,
): Promise<{ profile: PublicUserProfile; presence: PresenceRecord | null } | null> {
  const username = UsernameSchema.parse(normalizeUsername(rawUsername));
  const claimPath = `usernames/${username}`;
  try {
    const claimSnap = await getDoc(doc(db, 'usernames', username));
    if (!claimSnap.exists()) return null;
    const claim = claimSnap.data() as Record<string, unknown>;
    const targetUid = typeof claim.uid === 'string' ? claim.uid : '';
    if (!targetUid) return null;
    const profile = await getUserProfile(targetUid);
    if (!profile) return null;
    const presence = await getPresence(targetUid);
    return { profile, presence };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, claimPath);
  }
}

export async function getPresence(uid: string): Promise<PresenceRecord | null> {
  const path = `presence/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'presence', uid));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    const status: PresenceStatus =
      raw.status === 'online' || raw.status === 'away' ? raw.status : 'offline';
    return {
      uid: snap.id,
      status,
      currentPlaceName: typeof raw.currentPlaceName === 'string' ? raw.currentPlaceName : '',
      lastSeenAtMs: tsToMs(raw.lastSeenAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updatePresence(
  uid: string,
  status: PresenceStatus,
  currentPlaceName: string,
): Promise<void> {
  const path = `presence/${uid}`;
  try {
    const ref = doc(db, 'presence', uid);
    const snap = await getDoc(ref);
    const payload = {
      uid,
      status,
      currentPlaceName: currentPlaceName.slice(0, PLACE_NAME_MAX),
      lastSeenAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, {
        status: payload.status,
        currentPlaceName: payload.currentPlaceName,
        lastSeenAt: payload.lastSeenAt,
      });
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function sendFriendRequest(myUid: string, targetUid: string): Promise<void> {
  const pairId = makeFriendshipPairId(myUid, targetUid);
  const members = sortedUidPair(myUid, targetUid);
  const path = `friendships/${pairId}`;
  try {
    await setDoc(doc(db, 'friendships', pairId), {
      requesterId: myUid,
      addresseeId: targetUid,
      members,
      status: 'pending',
      blockedBy: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptFriendRequest(pairId: string): Promise<void> {
  const path = `friendships/${pairId}`;
  try {
    await updateDoc(doc(db, 'friendships', pairId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function blockUser(myUid: string, otherUid: string): Promise<void> {
  const pairId = makeFriendshipPairId(myUid, otherUid);
  const path = `friendships/${pairId}`;
  try {
    const ref = doc(db, 'friendships', pairId);
    const mineSnap = await getDocs(
      query(collection(db, 'friendships'), where('members', 'array-contains', myUid), limit(50)),
    );
    const existsAlready = mineSnap.docs.some((d) => d.id === pairId);
    if (existsAlready) {
      await updateDoc(ref, {
        status: 'blocked',
        blockedBy: myUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      // Rules enforce create with status=='pending'; transition immediately to blocked.
      const members = sortedUidPair(myUid, otherUid);
      await setDoc(ref, {
        requesterId: myUid,
        addresseeId: otherUid,
        members,
        status: 'pending',
        blockedBy: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(ref, {
        status: 'blocked',
        blockedBy: myUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeFriendship(pairId: string): Promise<void> {
  const path = `friendships/${pairId}`;
  try {
    await deleteDoc(doc(db, 'friendships', pairId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeFriendships(
  uid: string,
  onData: (items: FriendshipRecord[]) => void,
): Unsubscribe {
  const path = 'friendships';
  const q = query(
    collection(db, 'friendships'),
    where('members', 'array-contains', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: FriendshipRecord[] = [];
      for (const d of snapshot.docs) {
        const mapped = mapFriendship(d.id, d.data() as Record<string, unknown>);
        if (mapped) items.push(mapped);
      }
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function fetchPeersInfo(uids: string[]): Promise<{
  profiles: Record<string, PublicUserProfile>;
  presence: Record<string, PresenceRecord>;
}> {
  const unique = Array.from(new Set(uids)).slice(0, 50);
  const profiles: Record<string, PublicUserProfile> = {};
  const presence: Record<string, PresenceRecord> = {};

  await Promise.all(
    unique.map(async (uid) => {
      try {
        const [p, pr] = await Promise.all([getUserProfile(uid), getPresence(uid)]);
        if (p) profiles[uid] = p;
        if (pr) presence[uid] = pr;
      } catch {
        // Ignore individual peer lookup failures so remaining friends still render
      }
    }),
  );

  return { profiles, presence };
}

export interface SecurityProbeResult {
  id: string;
  labelAr: string;
  rejected: boolean;
  code: string;
}

function isPermissionDenied(err: unknown): { denied: boolean; code: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
    return { denied: true, code: 'permission-denied' };
  }
  return { denied: false, code: msg.slice(0, 80) };
}

/**
 * Executes real forbidden client mutations against Firestore Security Rules
 * to prove protected fields (role, balances, ghost fields, cross-user avatar) are blocked.
 */
export async function runLiveSecurityProbe(myUid: string): Promise<SecurityProbeResult[]> {
  const results: SecurityProbeResult[] = [];
  const otherUid = `probe_foreign_${myUid.slice(0, 8)}`;

  const probes: Array<{ id: string; labelAr: string; run: () => Promise<void> }> = [
    {
      id: 'role_escalation',
      labelAr: 'منع ترقية الصلاحية (role → admin)',
      run: () =>
        updateDoc(doc(db, 'users', myUid), {
          role: 'admin',
          updatedAt: serverTimestamp(),
        }),
    },
    {
      id: 'balance_forgery',
      labelAr: 'منع تعديل الرصيد (balances → 999999)',
      run: () =>
        updateDoc(doc(db, 'users', myUid), {
          balances: { spendable: 999999, earned: 0 },
          updatedAt: serverTimestamp(),
        }),
    },
    {
      id: 'ghost_field',
      labelAr: 'منع حقول غير معرّفة (isVerified: true)',
      run: () =>
        updateDoc(doc(db, 'users', myUid), {
          isVerified: true,
          updatedAt: serverTimestamp(),
        }),
    },
    {
      id: 'cross_user_avatar',
      labelAr: 'منع تعديل أفاتار لاعب آخر',
      run: () =>
        setDoc(doc(db, 'avatars', otherUid), {
          uid: otherUid,
          rigType: 'R6',
          bodyColors: {
            head: '#ffffff',
            torso: '#ffffff',
            leftArm: '#ffffff',
            rightArm: '#ffffff',
            leftLeg: '#ffffff',
            rightLeg: '#ffffff',
          },
          scales: { height: 1, width: 1, depth: 1, head: 1, proportion: 0, bodyType: 0 },
          shirtId: 'none',
          pantsId: 'none',
          tshirtId: 'none',
          accessories: { Hat: null, Hair: null, Back: null, Waist: null, Grip: null },
          updatedAt: serverTimestamp(),
        }),
    },
    {
      id: 'cross_user_pii',
      labelAr: 'منع قراءة البريد الخاص لمستخدم آخر',
      run: async () => {
        await getDoc(doc(db, 'users', otherUid, 'private', 'account'));
      },
    },
  ];

  for (const probe of probes) {
    try {
      await probe.run();
      results.push({
        id: probe.id,
        labelAr: probe.labelAr,
        rejected: false,
        code: 'UNEXPECTEDLY_ALLOWED',
      });
    } catch (err) {
      const check = isPermissionDenied(err);
      results.push({
        id: probe.id,
        labelAr: probe.labelAr,
        rejected: check.denied,
        code: check.code,
      });
    }
  }

  return results;
}
