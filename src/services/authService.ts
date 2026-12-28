import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getEmailDomain } from '@/src/lib/constants';
import { auth, db, googleProvider, handleFirestoreError } from '@/src/lib/firebase';
import {
  OperationType,
  type UserPrivate,
  type UserPublic,
  type VerificationRequest,
} from '@/src/types';

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  collegeName: string;
  department: string;
  yearOfStudy: string;
  phone?: string;
}

/**
 * Admin privileges are determined exclusively by a trusted, server-managed
 * Firestore document at /admins/{uid}. No hard-coded emails or client flags.
 */
export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserDocuments(
  user: User,
  defaults?: {
    fullName?: string;
    collegeName?: string;
    department?: string;
    yearOfStudy?: string;
    phone?: string;
  }
): Promise<{ publicProfile: UserPublic; privateProfile: UserPrivate }> {
  const pubRef = doc(db, 'users', user.uid);
  const privRef = doc(db, 'users', user.uid, 'private', 'info');
  const email = user.email || '';
  const emailDomain = getEmailDomain(email);

  let publicProfile: UserPublic | null = null;
  try {
    const pubSnap = await getDoc(pubRef);
    if (pubSnap.exists()) {
      publicProfile = pubSnap.data() as UserPublic;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
  }

  if (!publicProfile) {
    const adminFlag = await checkIsAdmin(user);
    const displayName = (defaults?.fullName || user.displayName || email.split('@')[0] || 'Student').slice(0, 80);
    const collegeName = (defaults?.collegeName || 'Pending Campus Profile').slice(0, 120);
    const department = (defaults?.department || '').slice(0, 80);
    const yearOfStudy = (defaults?.yearOfStudy || '').slice(0, 40);
    const payload: Record<string, unknown> = {
      uid: user.uid,
      displayName,
      collegeName,
      department,
      yearOfStudy,
      emailDomain,
      campusVerified: adminFlag,
      isBlocked: false,
      photoURL: (user.photoURL || '').slice(0, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(pubRef, payload);
      const snap = await getDoc(pubRef);
      publicProfile = snap.data() as UserPublic;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }
  }

  let privateProfile: UserPrivate | null = null;
  try {
    const privSnap = await getDoc(privRef);
    if (privSnap.exists()) {
      privateProfile = privSnap.data() as UserPrivate;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/info`);
  }

  if (!privateProfile) {
    const privPayload: Record<string, unknown> = {
      uid: user.uid,
      email: email.slice(0, 160),
      phone: (defaults?.phone || '').slice(0, 24),
      emailVerified: Boolean(user.emailVerified),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(privRef, privPayload);
      const snap = await getDoc(privRef);
      privateProfile = snap.data() as UserPrivate;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/info`);
    }
  } else if (privateProfile.emailVerified !== Boolean(user.emailVerified)) {
    try {
      await updateDoc(privRef, {
        emailVerified: Boolean(user.emailVerified),
        updatedAt: serverTimestamp(),
      });
      privateProfile = { ...privateProfile, emailVerified: Boolean(user.emailVerified) };
    } catch {
      // Non-fatal sync
    }
  }

  return { publicProfile, privateProfile };
}

export async function registerStudent(payload: RegisterPayload): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, payload.email.trim(), payload.password);
  await updateProfile(cred.user, { displayName: payload.fullName.trim() });
  await sendEmailVerification(cred.user);
  await ensureUserDocuments(cred.user, {
    fullName: payload.fullName.trim(),
    collegeName: payload.collegeName.trim(),
    department: payload.department.trim(),
    yearOfStudy: payload.yearOfStudy.trim(),
    phone: (payload.phone || '').trim(),
  });
  return cred.user;
}

export async function loginStudent(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await ensureUserDocuments(cred.user);
  return cred.user;
}

export async function loginWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  await ensureUserDocuments(cred.user);
  return cred.user;
}

export async function logoutStudent(): Promise<void> {
  await signOut(auth);
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('Please sign in first.');
  await sendEmailVerification(auth.currentUser);
}

export async function refreshAuthUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  return auth.currentUser;
}

export async function getPublicUserProfile(uid: string): Promise<UserPublic | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserPublic) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateStudentProfile(
  uid: string,
  updates: {
    displayName: string;
    collegeName: string;
    department: string;
    yearOfStudy: string;
    phone?: string;
  }
): Promise<void> {
  const pubPath = `users/${uid}`;
  const privPath = `users/${uid}/private/info`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, 80),
      collegeName: updates.collegeName.trim().slice(0, 120),
      department: updates.department.trim().slice(0, 80),
      yearOfStudy: updates.yearOfStudy.trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, pubPath);
  }

  if (typeof updates.phone === 'string') {
    try {
      await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
        phone: updates.phone.trim().slice(0, 24),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, privPath);
    }
  }
}

export async function fetchMyVerificationRequest(userId: string): Promise<VerificationRequest | null> {
  const path = 'verificationRequests';
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(5));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const all = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<VerificationRequest, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
    return all[0];
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function submitVerificationRequest(payload: {
  userId: string;
  displayName: string;
  collegeName: string;
  emailDomain: string;
  studentIdNote: string;
  department: string;
  yearOfStudy: string;
}): Promise<string> {
  const path = 'verificationRequests';
  const existing = await fetchMyVerificationRequest(payload.userId);
  if (existing && existing.status === 'pending') {
    throw new Error('You already have a pending campus verification request under review.');
  }
  try {
    const ref = await addDoc(collection(db, path), {
      userId: payload.userId,
      displayName: payload.displayName.trim().slice(0, 80),
      collegeName: payload.collegeName.trim().slice(0, 120),
      emailDomain: payload.emailDomain.trim().slice(0, 80),
      studentIdNote: payload.studentIdNote.trim().slice(0, 120),
      department: payload.department.trim().slice(0, 80),
      yearOfStudy: payload.yearOfStudy.trim().slice(0, 40),
      status: 'pending',
      reviewNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
