import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { doc, getDoc } from 'firebase/firestore';
import {
  validateImageUploadEligibility,
  type UploadEligibilityInput,
} from '@/src/lib/domainRules';
import { auth, db, storage } from '@/src/lib/firebase';
import type { UserPublic } from '@/src/types';

export { validateImageUploadEligibility, type UploadEligibilityInput };

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function uploadProductImage(
  file: File,
  sellerId: string,
  options?: { isAdmin?: boolean }
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to upload listing photos.');
  }

  let campusVerified = false;
  let isBlocked = false;
  const isAdmin = Boolean(options?.isAdmin);

  if (!isAdmin) {
    const profileSnap = await getDoc(doc(db, 'users', currentUser.uid));
    if (!profileSnap.exists()) {
      throw new Error('Student profile not found. Please sign in again.');
    }
    const profile = profileSnap.data() as UserPublic;
    campusVerified = Boolean(profile.campusVerified);
    isBlocked = Boolean(profile.isBlocked);
  }

  validateImageUploadEligibility({
    authUid: currentUser.uid,
    targetFolderUid: sellerId,
    emailVerified: Boolean(currentUser.emailVerified),
    campusVerified,
    isBlocked,
    isAdmin,
    fileType: file.type,
    fileSize: file.size,
  });

  const safeExt = MIME_TO_EXT[file.type] || 'jpg';
  const filePath = `listings/${sellerId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
  const storageRef = ref(storage, filePath);

  try {
    const result = await uploadBytes(storageRef, file, { contentType: file.type });
    return await getDownloadURL(result.ref);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('storage/unauthorized') || msg.includes('storage/unknown')) {
      throw new Error(
        'Firebase Storage upload was blocked by storage rules. Note: cross-service campus verification checks in storage.rules require either the (default) Firestore database or Auth custom claims.'
      );
    }
    throw new Error(`Image upload failed: ${msg}`);
  }
}
