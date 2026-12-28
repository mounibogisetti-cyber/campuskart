import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { VALIDATION_LIMITS, isSafeImageUrl } from '@/src/lib/constants';
import { db, handleFirestoreError } from '@/src/lib/firebase';
import {
  OperationType,
  type Listing,
  type ListingDraft,
  type ListingStatus,
} from '@/src/types';

function mapListing(id: string, data: Record<string, unknown>): Listing {
  return {
    id,
    title: String(data.title || ''),
    description: String(data.description || ''),
    category: String(data.category || ''),
    listingType: (data.listingType as Listing['listingType']) || 'sale',
    price: Number(data.price || 0),
    rentalUnit: (data.rentalUnit as Listing['rentalUnit']) || '',
    securityDeposit: Number(data.securityDeposit || 0),
    availableFrom: String(data.availableFrom || ''),
    availableTo: String(data.availableTo || ''),
    exchangeDesired: String(data.exchangeDesired || ''),
    condition: (data.condition as Listing['condition']) || 'good',
    images: Array.isArray(data.images) ? (data.images as string[]) : [],
    sellerId: String(data.sellerId || ''),
    sellerName: String(data.sellerName || ''),
    collegeName: String(data.collegeName || ''),
    status: (data.status as ListingStatus) || 'active',
    featured: Boolean(data.featured),
    createdAt: (data.createdAt as Listing['createdAt']) || null,
    updatedAt: (data.updatedAt as Listing['updatedAt']) || null,
  };
}

function sanitizeDraft(draft: ListingDraft) {
  const safeImages = draft.images
    .map((u) => u.trim())
    .filter((u) => isSafeImageUrl(u))
    .slice(0, VALIDATION_LIMITS.IMAGE_MAX_COUNT);

  return {
    title: draft.title.trim().slice(0, VALIDATION_LIMITS.TITLE_MAX),
    description: draft.description.trim().slice(0, VALIDATION_LIMITS.DESC_MAX),
    category: draft.category.trim().slice(0, 60),
    listingType: draft.listingType,
    price: Math.max(0, Math.min(1000000, Number(draft.price) || 0)),
    rentalUnit: draft.listingType === 'rent' ? draft.rentalUnit || 'month' : '',
    securityDeposit:
      draft.listingType === 'rent'
        ? Math.max(0, Math.min(500000, Number(draft.securityDeposit) || 0))
        : 0,
    availableFrom: draft.listingType === 'rent' ? draft.availableFrom.slice(0, 20) : '',
    availableTo: draft.listingType === 'rent' ? draft.availableTo.slice(0, 20) : '',
    exchangeDesired:
      draft.listingType === 'exchange' ? draft.exchangeDesired.trim().slice(0, 240) : '',
    condition: draft.condition,
    images: safeImages,
    collegeName: draft.collegeName.trim().slice(0, VALIDATION_LIMITS.COLLEGE_MAX),
  };
}

export async function fetchActiveListings(maxItems = 80): Promise<Listing[]> {
  const path = 'listings';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'active'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapListing(d.id, d.data() as Record<string, unknown>));
    return items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchListingById(listingId: string): Promise<Listing | null> {
  const path = `listings/${listingId}`;
  try {
    const snap = await getDoc(doc(db, 'listings', listingId));
    return snap.exists() ? mapListing(snap.id, snap.data() as Record<string, unknown>) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchListingsBySeller(sellerId: string, onlyActive = false): Promise<Listing[]> {
  const path = 'listings';
  try {
    const q = onlyActive
      ? query(
          collection(db, path),
          where('sellerId', '==', sellerId),
          where('status', '==', 'active'),
          limit(50)
        )
      : query(collection(db, path), where('sellerId', '==', sellerId), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapListing(d.id, d.data() as Record<string, unknown>));
    return items.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllListingsForAdmin(maxItems = 100): Promise<Listing[]> {
  const path = 'listings';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapListing(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createListing(
  draft: ListingDraft,
  seller: { uid: string; displayName: string }
): Promise<string> {
  const path = 'listings';
  const clean = sanitizeDraft(draft);
  try {
    const docRef = await addDoc(collection(db, path), {
      ...clean,
      sellerId: seller.uid,
      sellerName: seller.displayName.trim().slice(0, 80) || 'Student',
      status: 'active',
      featured: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateListing(listingId: string, draft: ListingDraft): Promise<void> {
  const path = `listings/${listingId}`;
  const clean = sanitizeDraft(draft);
  try {
    await updateDoc(doc(db, 'listings', listingId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateListingStatus(
  listingId: string,
  status: ListingStatus
): Promise<void> {
  const path = `listings/${listingId}`;
  try {
    await updateDoc(doc(db, 'listings', listingId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleListingFeatured(
  listingId: string,
  featured: boolean
): Promise<void> {
  const path = `listings/${listingId}`;
  try {
    await updateDoc(doc(db, 'listings', listingId), {
      featured,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteListing(listingId: string): Promise<void> {
  const path = `listings/${listingId}`;
  try {
    await deleteDoc(doc(db, 'listings', listingId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
