import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { OperationType, type FirestoreErrorInfo } from '@/src/types';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export function getReadableErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as FirestoreErrorInfo;
    if (parsed.error.includes('Quota exceeded')) {
      return 'Daily database quota exceeded. Quota resets at midnight Pacific time.';
    }
    if (parsed.error.includes('Missing or insufficient permissions')) {
      return 'You do not have permission to perform this action. Please check your verification status or sign in again.';
    }
    return parsed.error;
  } catch {
    if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
      return 'Incorrect email or password. Please try again.';
    }
    if (raw.includes('auth/invalid-email')) {
      return 'Please enter a valid email address.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (raw.includes('auth/weak-password')) {
      return 'Password should be at least 6 characters long.';
    }
    if (raw.includes('auth/user-not-found')) {
      return 'No account found with this email address.';
    }
    if (raw.includes('auth/too-many-requests')) {
      return 'Too many attempts. Please wait a few minutes and try again.';
    }
    if (raw.includes('auth/network-request-failed')) {
      return 'Network connection error. Please check your internet and try again.';
    }
    if (raw.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in Firebase Authentication. You can sign in with Google right now, or enable Email/Password in the Firebase Console.';
    }
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'Sign-in window was closed before completing.';
    }
    if (raw.includes('Quota exceeded')) {
      return 'Daily database quota exceeded. Quota resets at midnight Pacific time.';
    }
    return raw;
  }
}

testConnection();
