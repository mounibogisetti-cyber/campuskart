import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { datesOverlap, getTodayISO } from '@/src/lib/constants';
import {
  ALLOWED_EXCHANGE_TRANSITIONS,
  ALLOWED_RENTAL_TRANSITIONS,
  DomainRuleError,
  assertValidExchangeTransition,
  assertValidRentalTransition,
  findLedgerConflict,
} from '@/src/lib/domainRules';
import { db, handleFirestoreError } from '@/src/lib/firebase';
import { buildNotificationPayload } from '@/src/services/notificationService';
import {
  OperationType,
  type AvailabilitySlot,
  type BlockedUser,
  type BookingLedger,
  type BookingLedgerEntry,
  type ExchangeRequest,
  type ExchangeStatus,
  type Favourite,
  type Listing,
  type RentalRequest,
  type RentalStatus,
} from '@/src/types';

export {
  ALLOWED_EXCHANGE_TRANSITIONS,
  ALLOWED_RENTAL_TRANSITIONS,
  DomainRuleError,
  assertValidExchangeTransition,
  assertValidRentalTransition,
  findLedgerConflict,
};

function handleServiceError(err: unknown, op: OperationType, path: string): never {
  if (err instanceof DomainRuleError) {
    throw err;
  }
  handleFirestoreError(err, op, path);
}

// ---------- Favourites ----------
export async function fetchUserFavourites(userId: string): Promise<Favourite[]> {
  const path = 'favourites';
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Favourite, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addFavourite(userId: string, listingId: string): Promise<void> {
  const favId = `${userId}_${listingId}`;
  const path = `favourites/${favId}`;
  try {
    await setDoc(doc(db, 'favourites', favId), {
      userId,
      listingId,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeFavourite(userId: string, listingId: string): Promise<void> {
  const favId = `${userId}_${listingId}`;
  const path = `favourites/${favId}`;
  try {
    await deleteDoc(doc(db, 'favourites', favId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Availability Slots (Non-PII Overlap Display) ----------
export async function fetchListingAvailability(listingId: string): Promise<AvailabilitySlot[]> {
  const path = `listings/${listingId}/availability`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AvailabilitySlot, 'id'>),
      }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function findConflictingSlot(
  slots: AvailabilitySlot[],
  startDate: string,
  endDate: string,
  ignoreRequestId?: string
): AvailabilitySlot | null {
  return (
    slots.find(
      (slot) =>
        slot.requestId !== ignoreRequestId &&
        datesOverlap(startDate, endDate, slot.startDate, slot.endDate)
    ) || null
  );
}

// ---------- Rental Requests (Transactional) ----------
export async function createRentalRequest(payload: {
  listingId: string;
  listingTitle: string;
  ownerId: string;
  renterId: string;
  renterName: string;
  renterCollege: string;
  startDate: string;
  endDate: string;
  rentalUnit: 'day' | 'week' | 'month';
  unitPrice: number;
  securityDeposit: number;
  totalEstimate: number;
  message: string;
}): Promise<string> {
  const today = getTodayISO();
  if (payload.startDate < today) {
    throw new DomainRuleError('Rental start date cannot be in the past.');
  }
  if (payload.endDate <= payload.startDate) {
    throw new DomainRuleError('Rental end date must be after the start date.');
  }
  if (payload.ownerId === payload.renterId) {
    throw new DomainRuleError('You cannot request to rent your own listing.');
  }

  // Pre-read legacy slots only as a fallback when bookingState/ledger does not yet exist.
  const legacySlots = await fetchListingAvailability(payload.listingId).catch(() => []);
  const reqRef = doc(collection(db, 'rentalRequests'));
  const listingRef = doc(db, 'listings', payload.listingId);
  const ledgerRef = doc(db, 'listings', payload.listingId, 'bookingState', 'ledger');

  try {
    await runTransaction(db, async (tx) => {
      const [listingSnap, ledgerSnap] = await Promise.all([
        tx.get(listingRef),
        tx.get(ledgerRef),
      ]);
      if (!listingSnap.exists()) {
        throw new DomainRuleError('This listing is no longer available.');
      }
      const listing = listingSnap.data() as Listing;
      if (listing.listingType !== 'rent' || !['active', 'rented'].includes(listing.status)) {
        throw new DomainRuleError('This listing is not currently open for rental requests.');
      }
      if (listing.sellerId !== payload.ownerId) {
        throw new DomainRuleError('Listing ownership changed. Please refresh and try again.');
      }
      if (listing.availableFrom && payload.startDate < listing.availableFrom) {
        throw new DomainRuleError(`This item is only available starting ${listing.availableFrom}.`);
      }
      if (listing.availableTo && payload.endDate > listing.availableTo) {
        throw new DomainRuleError(`This item is only available until ${listing.availableTo}.`);
      }

      const activeSlots: Record<string, BookingLedgerEntry> = ledgerSnap.exists()
        ? (ledgerSnap.data() as BookingLedger).slots || {}
        : Object.fromEntries(
            legacySlots.map((s) => [s.requestId, { startDate: s.startDate, endDate: s.endDate }])
          );
      const conflict = findLedgerConflict(activeSlots, payload.startDate, payload.endDate);
      if (conflict) {
        throw new DomainRuleError(
          `Those dates overlap an existing approved booking (${conflict.startDate} to ${conflict.endDate}).`
        );
      }

      tx.set(reqRef, {
        listingId: payload.listingId,
        listingTitle: listing.title.slice(0, 120),
        ownerId: listing.sellerId,
        renterId: payload.renterId,
        renterName: payload.renterName.slice(0, 80),
        renterCollege: payload.renterCollege.slice(0, 120),
        startDate: payload.startDate,
        endDate: payload.endDate,
        rentalUnit: (listing.rentalUnit || payload.rentalUnit) as 'day' | 'week' | 'month',
        unitPrice: listing.price,
        securityDeposit: listing.securityDeposit,
        totalEstimate: payload.totalEstimate,
        message: payload.message.trim().slice(0, 600),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const notif = buildNotificationPayload({
        recipientId: listing.sellerId,
        actorId: payload.renterId,
        type: 'rental_request',
        sourceId: reqRef.id,
        title: 'New rental request',
        body: `${payload.renterName} requested ${listing.title} (${payload.startDate} to ${payload.endDate}).`,
        link: '/dashboard?tab=rentals',
      });
      tx.set(doc(db, 'notifications', notif.id), notif.data);
    });
    return reqRef.id;
  } catch (err) {
    handleServiceError(err, OperationType.CREATE, `rentalRequests/${reqRef.id}`);
  }
}

export async function fetchUserRentalRequests(userId: string): Promise<{
  incoming: RentalRequest[];
  outgoing: RentalRequest[];
}> {
  const path = 'rentalRequests';
  try {
    const [inSnap, outSnap] = await Promise.all([
      getDocs(query(collection(db, path), where('ownerId', '==', userId), limit(50))),
      getDocs(query(collection(db, path), where('renterId', '==', userId), limit(50))),
    ]);
    const sortDesc = (a: RentalRequest, b: RentalRequest) =>
      (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0);
    return {
      incoming: inSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<RentalRequest, 'id'>) }))
        .sort(sortDesc),
      outgoing: outSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<RentalRequest, 'id'>) }))
        .sort(sortDesc),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Atomically transitions rental request status using a Firestore transaction.
 * For approvals/returns, reads and increments the single per-listing contention document
 * (/listings/{id}/bookingState/ledger) inside the transaction so concurrent approvals
 * for overlapping dates cannot both commit.
 */
export async function updateRentalStatus(
  request: RentalRequest,
  nextStatus: RentalStatus,
  actorId: string
): Promise<void> {
  const reqRef = doc(db, 'rentalRequests', request.id);
  const listingRef = doc(db, 'listings', request.listingId);
  const slotRef = doc(db, 'listings', request.listingId, 'availability', request.id);
  const ledgerRef = doc(db, 'listings', request.listingId, 'bookingState', 'ledger');

  // Pre-load legacy availability docs ONLY as a seed fallback if bookingState/ledger does not exist yet.
  const needsLedger = nextStatus === 'approved' || nextStatus === 'returned';
  const legacySlots = needsLedger
    ? await fetchListingAvailability(request.listingId).catch(() => [])
    : [];

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new DomainRuleError('Rental request no longer exists.');
      }
      const liveReq = { id: reqSnap.id, ...(reqSnap.data() as Omit<RentalRequest, 'id'>) };

      assertValidRentalTransition(liveReq.status, nextStatus);

      if (nextStatus === 'cancelled') {
        if (liveReq.renterId !== actorId) {
          throw new DomainRuleError('Only the renter can cancel a pending request.');
        }
        tx.update(reqRef, {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        return;
      }

      if (liveReq.ownerId !== actorId) {
        throw new DomainRuleError('Only the listing owner can manage this rental request.');
      }

      if (nextStatus === 'rejected') {
        tx.update(reqRef, {
          status: 'rejected',
          updatedAt: serverTimestamp(),
        });
        const notif = buildNotificationPayload({
          recipientId: liveReq.renterId,
          actorId,
          type: 'rental_rejected',
          sourceId: liveReq.id,
          title: 'Rental request declined',
          body: `Your request for ${liveReq.listingTitle} was declined.`,
          link: '/dashboard?tab=rentals',
        });
        tx.set(doc(db, 'notifications', notif.id), notif.data);
        return;
      }

      // Approve or Return: read listing, ledger, and slot atomically inside the transaction.
      const [listingSnap, ledgerSnap, slotSnap] = await Promise.all([
        tx.get(listingRef),
        tx.get(ledgerRef),
        tx.get(slotRef),
      ]);

      if (!listingSnap.exists()) {
        throw new DomainRuleError('The listing no longer exists.');
      }
      const listing = listingSnap.data() as Listing;
      if (listing.sellerId !== actorId) {
        throw new DomainRuleError('Listing ownership mismatch.');
      }

      const currentLedger = ledgerSnap.exists() ? (ledgerSnap.data() as BookingLedger) : null;
      const baseSlots: Record<string, BookingLedgerEntry> = currentLedger
        ? { ...(currentLedger.slots || {}) }
        : Object.fromEntries(
            legacySlots.map((s) => [s.requestId, { startDate: s.startDate, endDate: s.endDate }])
          );
      const nextVersion = currentLedger ? currentLedger.version + 1 : 1;

      if (nextStatus === 'approved') {
        if (listing.listingType !== 'rent' || !['active', 'rented'].includes(listing.status)) {
          throw new DomainRuleError('This listing is not currently eligible for rental.');
        }
        if (slotSnap.exists()) {
          throw new DomainRuleError('An availability slot already exists for this request.');
        }
        const conflict = findLedgerConflict(
          baseSlots,
          liveReq.startDate,
          liveReq.endDate,
          liveReq.id
        );
        if (conflict) {
          throw new DomainRuleError(
            `Cannot approve: overlaps an approved booking from ${conflict.startDate} to ${conflict.endDate}.`
          );
        }

        baseSlots[liveReq.id] = {
          startDate: liveReq.startDate,
          endDate: liveReq.endDate,
        };

        tx.set(ledgerRef, {
          listingId: liveReq.listingId,
          version: nextVersion,
          slots: baseSlots,
          updatedAt: serverTimestamp(),
        });
        tx.set(slotRef, {
          listingId: liveReq.listingId,
          ownerId: liveReq.ownerId,
          requestId: liveReq.id,
          startDate: liveReq.startDate,
          endDate: liveReq.endDate,
          createdAt: serverTimestamp(),
        });
        tx.update(listingRef, {
          status: 'rented',
          updatedAt: serverTimestamp(),
        });
        tx.update(reqRef, {
          status: 'approved',
          updatedAt: serverTimestamp(),
        });
        const notif = buildNotificationPayload({
          recipientId: liveReq.renterId,
          actorId,
          type: 'rental_approved',
          sourceId: liveReq.id,
          title: 'Rental approved',
          body: `Your request for ${liveReq.listingTitle} (${liveReq.startDate} to ${liveReq.endDate}) was approved.`,
          link: '/dashboard?tab=rentals',
        });
        tx.set(doc(db, 'notifications', notif.id), notif.data);
        return;
      }

      if (nextStatus === 'returned') {
        delete baseSlots[liveReq.id];
        const remainingCount = Object.keys(baseSlots).length;

        // Always delete the corresponding availability slot atomically.
        tx.delete(slotRef);
        tx.set(ledgerRef, {
          listingId: liveReq.listingId,
          version: nextVersion,
          slots: baseSlots,
          updatedAt: serverTimestamp(),
        });
        if (remainingCount === 0 && listing.status === 'rented') {
          tx.update(listingRef, {
            status: 'active',
            updatedAt: serverTimestamp(),
          });
        }
        tx.update(reqRef, {
          status: 'returned',
          updatedAt: serverTimestamp(),
        });
        const notif = buildNotificationPayload({
          recipientId: liveReq.renterId,
          actorId,
          type: 'rental_returned',
          sourceId: liveReq.id,
          title: 'Return confirmed',
          body: `The owner confirmed return of ${liveReq.listingTitle}.`,
          link: '/dashboard?tab=rentals',
        });
        tx.set(doc(db, 'notifications', notif.id), notif.data);
      }
    });
  } catch (err) {
    handleServiceError(err, OperationType.UPDATE, `rentalRequests/${request.id}`);
  }
}

// ---------- Exchange Requests (Transactional) ----------
export async function createExchangeRequest(payload: {
  requestedListingId: string;
  requestedListingTitle: string;
  requestedOwnerId: string;
  offeredListingId: string;
  offeredListingTitle: string;
  proposerId: string;
  proposerName: string;
  proposerCollege: string;
  message: string;
}): Promise<string> {
  if (payload.requestedListingId === payload.offeredListingId) {
    throw new DomainRuleError('You cannot exchange a listing with itself.');
  }
  if (payload.requestedOwnerId === payload.proposerId) {
    throw new DomainRuleError('You cannot propose an exchange with yourself.');
  }

  const exRef = doc(collection(db, 'exchangeRequests'));
  const reqListingRef = doc(db, 'listings', payload.requestedListingId);
  const offListingRef = doc(db, 'listings', payload.offeredListingId);

  try {
    await runTransaction(db, async (tx) => {
      const [reqSnap, offSnap] = await Promise.all([
        tx.get(reqListingRef),
        tx.get(offListingRef),
      ]);
      if (!reqSnap.exists()) {
        throw new DomainRuleError('The requested listing no longer exists.');
      }
      const requested = reqSnap.data() as Listing;
      if (requested.status !== 'active') {
        throw new DomainRuleError('The requested listing is no longer available for exchange.');
      }
      if (!offSnap.exists()) {
        throw new DomainRuleError('Your offered listing could not be found.');
      }
      const offered = offSnap.data() as Listing;
      if (offered.sellerId !== payload.proposerId) {
        throw new DomainRuleError('You can only offer listings that you own.');
      }
      if (offered.status !== 'active') {
        throw new DomainRuleError('Your offered listing must be active to propose an exchange.');
      }

      tx.set(exRef, {
        requestedListingId: payload.requestedListingId,
        requestedListingTitle: requested.title.slice(0, 120),
        requestedOwnerId: requested.sellerId,
        offeredListingId: payload.offeredListingId,
        offeredListingTitle: offered.title.slice(0, 120),
        proposerId: payload.proposerId,
        proposerName: payload.proposerName.slice(0, 80),
        proposerCollege: payload.proposerCollege.slice(0, 120),
        message: payload.message.trim().slice(0, 600),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const notif = buildNotificationPayload({
        recipientId: requested.sellerId,
        actorId: payload.proposerId,
        type: 'exchange_proposal',
        sourceId: exRef.id,
        title: 'New exchange proposal',
        body: `${payload.proposerName} offered ${offered.title} for ${requested.title}.`,
        link: '/dashboard?tab=exchanges',
      });
      tx.set(doc(db, 'notifications', notif.id), notif.data);
    });
    return exRef.id;
  } catch (err) {
    handleServiceError(err, OperationType.CREATE, `exchangeRequests/${exRef.id}`);
  }
}

export async function fetchUserExchangeRequests(userId: string): Promise<{
  incoming: ExchangeRequest[];
  outgoing: ExchangeRequest[];
}> {
  const path = 'exchangeRequests';
  try {
    const [inSnap, outSnap] = await Promise.all([
      getDocs(query(collection(db, path), where('requestedOwnerId', '==', userId), limit(50))),
      getDocs(query(collection(db, path), where('proposerId', '==', userId), limit(50))),
    ]);
    const sortDesc = (a: ExchangeRequest, b: ExchangeRequest) =>
      (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0);
    return {
      incoming: inSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ExchangeRequest, 'id'>) }))
        .sort(sortDesc),
      outgoing: outSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ExchangeRequest, 'id'>) }))
        .sort(sortDesc),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Atomically transitions an exchange request inside a Firestore transaction.
 * Concurrent acceptances for the same requestedListingId serialize on that listing doc,
 * guaranteeing at most one exchange can succeed while leaving the proposer responsible for
 * confirming the status of their own offered listing.
 */
export async function updateExchangeStatus(
  exchange: ExchangeRequest,
  nextStatus: ExchangeStatus,
  actorId: string
): Promise<void> {
  const exRef = doc(db, 'exchangeRequests', exchange.id);
  const reqListingRef = doc(db, 'listings', exchange.requestedListingId);
  const offListingRef = doc(db, 'listings', exchange.offeredListingId);

  try {
    await runTransaction(db, async (tx) => {
      const exSnap = await tx.get(exRef);
      if (!exSnap.exists()) {
        throw new DomainRuleError('Exchange proposal no longer exists.');
      }
      const liveEx = { id: exSnap.id, ...(exSnap.data() as Omit<ExchangeRequest, 'id'>) };

      assertValidExchangeTransition(liveEx.status, nextStatus);

      if (nextStatus === 'cancelled') {
        if (liveEx.proposerId !== actorId) {
          throw new DomainRuleError('Only the proposer can cancel this exchange.');
        }
        tx.update(exRef, {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        return;
      }

      if (liveEx.requestedOwnerId !== actorId) {
        throw new DomainRuleError('Only the listing owner can respond to this exchange.');
      }

      if (nextStatus === 'rejected') {
        tx.update(exRef, {
          status: 'rejected',
          updatedAt: serverTimestamp(),
        });
        const notif = buildNotificationPayload({
          recipientId: liveEx.proposerId,
          actorId,
          type: 'exchange_rejected',
          sourceId: liveEx.id,
          title: 'Exchange declined',
          body: `Your offer for ${liveEx.requestedListingTitle} was declined.`,
          link: '/dashboard?tab=exchanges',
        });
        tx.set(doc(db, 'notifications', notif.id), notif.data);
        return;
      }

      // Accept: verify both listings exist, are active, and belong to the right owners.
      const [reqSnap, offSnap] = await Promise.all([
        tx.get(reqListingRef),
        tx.get(offListingRef),
      ]);
      if (!reqSnap.exists()) {
        throw new DomainRuleError('Your requested listing no longer exists.');
      }
      const requested = reqSnap.data() as Listing;
      if (requested.sellerId !== actorId) {
        throw new DomainRuleError('You do not own the requested listing.');
      }
      if (requested.status !== 'active') {
        throw new DomainRuleError('Your listing is no longer active and cannot be exchanged.');
      }
      if (!offSnap.exists()) {
        throw new DomainRuleError('The offered listing no longer exists.');
      }
      const offered = offSnap.data() as Listing;
      if (offered.sellerId !== liveEx.proposerId) {
        throw new DomainRuleError('The offered listing is no longer owned by the proposer.');
      }
      if (offered.status !== 'active') {
        throw new DomainRuleError('The offered listing is no longer active.');
      }

      tx.update(exRef, {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      // Atomically claim the owner's requested listing so no competing exchange can succeed.
      // Per business rule, the proposer confirms the status of their own offered listing.
      tx.update(reqListingRef, {
        status: 'sold',
        updatedAt: serverTimestamp(),
      });
      const notif = buildNotificationPayload({
        recipientId: liveEx.proposerId,
        actorId,
        type: 'exchange_accepted',
        sourceId: liveEx.id,
        title: 'Exchange accepted',
        body: `Your offer (${liveEx.offeredListingTitle}) for ${liveEx.requestedListingTitle} was accepted. Please pause or mark your item swapped.`,
        link: '/dashboard?tab=exchanges',
      });
      tx.set(doc(db, 'notifications', notif.id), notif.data);
    });
  } catch (err) {
    handleServiceError(err, OperationType.UPDATE, `exchangeRequests/${exchange.id}`);
  }
}

// ---------- Reports ----------
export async function submitListingReport(payload: {
  listingId: string;
  listingTitle: string;
  reporterId: string;
  reason: string;
  details: string;
}): Promise<void> {
  const path = 'reports';
  try {
    const ref = doc(collection(db, path));
    await setDoc(ref, {
      listingId: payload.listingId,
      listingTitle: payload.listingTitle.slice(0, 120),
      reporterId: payload.reporterId,
      reason: payload.reason.slice(0, 80),
      details: payload.details.trim().slice(0, 1000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---------- Blocked Users ----------
export async function fetchBlockedUsers(userId: string): Promise<BlockedUser[]> {
  const path = 'blockedUsers';
  try {
    const q = query(collection(db, path), where('blockerId', '==', userId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BlockedUser, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function blockUser(
  blockerId: string,
  blockedId: string,
  blockedName: string
): Promise<void> {
  const id = `${blockerId}_${blockedId}`;
  const path = `blockedUsers/${id}`;
  try {
    await setDoc(doc(db, 'blockedUsers', id), {
      blockerId,
      blockedId,
      blockedName: blockedName.slice(0, 80) || 'Student',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  const id = `${blockerId}_${blockedId}`;
  const path = `blockedUsers/${id}`;
  try {
    await deleteDoc(doc(db, 'blockedUsers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
