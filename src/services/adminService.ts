import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_APPROVED_DOMAINS,
  DEFAULT_CATEGORIES,
  DEFAULT_COLLEGE_CONFIGS,
  STARTER_CATALOG_DRAFTS,
} from '@/src/lib/constants';
import { db, handleFirestoreError } from '@/src/lib/firebase';
import { buildNotificationPayload } from '@/src/services/notificationService';
import {
  OperationType,
  type AdminSettings,
  type CollegeVerificationConfig,
  type Report,
  type ReportStatus,
  type UserPublic,
  type VerificationRequest,
} from '@/src/types';

export interface AdminStats {
  totalStudents: number;
  totalListings: number;
  activeListings: number;
  soldListings: number;
  rentalRequests: number;
  openReports: number;
  pendingVerifications: number;
}

export async function fetchAdminSettings(): Promise<AdminSettings> {
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'config'));
    if (snap.exists()) {
      const data = snap.data() as AdminSettings;
      return {
        approvedDomains: data.approvedDomains || DEFAULT_APPROVED_DOMAINS,
        collegeConfigs: data.collegeConfigs || DEFAULT_COLLEGE_CONFIGS,
        categories: data.categories || DEFAULT_CATEGORIES,
        allowPublicRegistration: data.allowPublicRegistration ?? true,
        updatedAt: data.updatedAt,
      };
    }
    return {
      approvedDomains: DEFAULT_APPROVED_DOMAINS,
      collegeConfigs: DEFAULT_COLLEGE_CONFIGS,
      categories: DEFAULT_CATEGORIES,
      allowPublicRegistration: true,
    };
  } catch {
    return {
      approvedDomains: DEFAULT_APPROVED_DOMAINS,
      collegeConfigs: DEFAULT_COLLEGE_CONFIGS,
      categories: DEFAULT_CATEGORIES,
      allowPublicRegistration: true,
    };
  }
}

export async function saveAdminSettings(settings: {
  approvedDomains: string[];
  collegeConfigs: CollegeVerificationConfig[];
  categories: string[];
  allowPublicRegistration: boolean;
}): Promise<void> {
  const path = 'adminSettings/config';
  try {
    await setDoc(doc(db, 'adminSettings', 'config'), {
      approvedDomains: settings.approvedDomains.map((d) => d.trim().toLowerCase()).filter(Boolean).slice(0, 100),
      collegeConfigs: settings.collegeConfigs.slice(0, 100),
      categories: settings.categories.map((c) => c.trim()).filter(Boolean).slice(0, 40),
      allowPublicRegistration: settings.allowPublicRegistration,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchAdminStats(): Promise<AdminStats> {
  try {
    const [usersC, listingsC, activeC, soldC, rentalsC, reportsC, verifyC] = await Promise.all([
      getCountFromServer(collection(db, 'users')),
      getCountFromServer(collection(db, 'listings')),
      getCountFromServer(query(collection(db, 'listings'), where('status', '==', 'active'))),
      getCountFromServer(query(collection(db, 'listings'), where('status', '==', 'sold'))),
      getCountFromServer(collection(db, 'rentalRequests')),
      getCountFromServer(query(collection(db, 'reports'), where('status', '==', 'open'))),
      getCountFromServer(query(collection(db, 'verificationRequests'), where('status', '==', 'pending'))),
    ]);
    return {
      totalStudents: usersC.data().count,
      totalListings: listingsC.data().count,
      activeListings: activeC.data().count,
      soldListings: soldC.data().count,
      rentalRequests: rentalsC.data().count,
      openReports: reportsC.data().count,
      pendingVerifications: verifyC.data().count,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminStats');
  }
}

export async function fetchAllUsersForAdmin(maxItems = 100): Promise<UserPublic[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxItems)));
    return snap.docs.map((d) => d.data() as UserPublic);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllVerificationRequests(maxItems = 100): Promise<VerificationRequest[]> {
  const path = 'verificationRequests';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxItems)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<VerificationRequest, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function reviewVerificationRequest(
  req: VerificationRequest,
  decision: 'approved' | 'rejected',
  reviewNote: string,
  adminUid: string
): Promise<void> {
  const path = `verificationRequests/${req.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'verificationRequests', req.id), {
      status: decision,
      reviewNote: reviewNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    if (decision === 'approved') {
      batch.update(doc(db, 'users', req.userId), {
        campusVerified: true,
        updatedAt: serverTimestamp(),
      });
    }
    const notif = buildNotificationPayload({
      recipientId: req.userId,
      actorId: adminUid,
      type: 'verification_update',
      sourceId: req.id,
      title: decision === 'approved' ? 'Campus verification approved' : 'Verification needs attention',
      body:
        decision === 'approved'
          ? 'Your student account is verified. You can now publish listings on CampusKart.'
          : reviewNote.trim() || 'Your campus verification request was declined. Update your details and resubmit.',
      link: '/dashboard?tab=profile',
    });
    batch.set(doc(db, 'notifications', notif.id), notif.data);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserVerification(uid: string, campusVerified: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      campusVerified,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserBlockedStatus(uid: string, isBlocked: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isBlocked,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchAllReportsForAdmin(maxItems = 100): Promise<Report[]> {
  const path = 'reports';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxItems)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Report, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateReportStatus(reportId: string, status: ReportStatus): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteReport(reportId: string): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'reports', reportId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Explicit admin-only action to populate starter campus listings once.
 */
export async function seedStarterListings(adminUser: {
  uid: string;
  displayName: string;
}): Promise<number> {
  const path = 'listings';
  let added = 0;
  for (const draft of STARTER_CATALOG_DRAFTS) {
    try {
      await addDoc(collection(db, path), {
        ...draft,
        sellerId: adminUser.uid,
        sellerName: adminUser.displayName || 'CampusKart Moderator',
        status: 'active',
        featured: added < 3,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      added += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
  return added;
}
