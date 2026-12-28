import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DomainRuleError,
  assertValidExchangeTransition,
  assertValidRentalTransition,
  findLedgerConflict,
  validateImageUploadEligibility,
  validateNotificationFields,
} from '../src/lib/domainRules.ts';

/**
 * Minimal in-memory optimistic concurrency control (OCC) store mimicking Firestore
 * runTransaction() read-version tracking and automatic retry on commit conflict.
 */
class OccStore {
  private docs = new Map<string, { version: number; data: Record<string, unknown> }>();

  seed(path: string, data: Record<string, unknown>): void {
    this.docs.set(path, { version: 1, data: structuredClone(data) });
  }

  read(path: string): Record<string, unknown> | null {
    const entry = this.docs.get(path);
    return entry ? structuredClone(entry.data) : null;
  }

  async runTransaction<T>(
    fn: (tx: {
      get: (path: string) => Promise<Record<string, unknown> | null>;
      set: (path: string, data: Record<string, unknown>) => void;
      delete: (path: string) => void;
    }) => Promise<T>,
    maxRetries = 5
  ): Promise<T> {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const readVersions = new Map<string, number>();
      const writes = new Map<string, Record<string, unknown> | null>();

      const tx = {
        get: async (path: string) => {
          // Yield to allow two concurrent calls to interleave their read phases
          await Promise.resolve();
          const entry = this.docs.get(path);
          readVersions.set(path, entry ? entry.version : 0);
          return entry ? structuredClone(entry.data) : null;
        },
        set: (path: string, data: Record<string, unknown>) => {
          writes.set(path, structuredClone(data));
        },
        delete: (path: string) => {
          writes.set(path, null);
        },
      };

      const result = await fn(tx);

      // Verify none of the read documents changed since tx.get()
      let conflict = false;
      for (const [path, seenVersion] of readVersions.entries()) {
        const current = this.docs.get(path);
        const currentVersion = current ? current.version : 0;
        if (currentVersion !== seenVersion) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;

      // Commit all writes atomically
      for (const [path, data] of writes.entries()) {
        const prev = this.docs.get(path);
        const nextVersion = prev ? prev.version + 1 : 1;
        if (data === null) {
          this.docs.delete(path);
        } else {
          this.docs.set(path, { version: nextVersion, data });
        }
      }
      return result;
    }
    throw new Error('Transaction aborted after max OCC retries.');
  }
}

async function approveRentalTx(store: OccStore, requestId: string, actorId: string) {
  return store.runTransaction(async (tx) => {
    const req = await tx.get(`rentalRequests/${requestId}`);
    if (!req) throw new DomainRuleError('Request not found');
    assertValidRentalTransition(req.status as 'pending', 'approved');
    if (req.ownerId !== actorId) throw new DomainRuleError('Not owner');

    const listingPath = `listings/${req.listingId}`;
    const ledgerPath = `listings/${req.listingId}/bookingState/ledger`;
    const slotPath = `listings/${req.listingId}/availability/${requestId}`;

    const [listing, ledger, slot] = await Promise.all([
      tx.get(listingPath),
      tx.get(ledgerPath),
      tx.get(slotPath),
    ]);
    if (!listing || listing.listingType !== 'rent' || !['active', 'rented'].includes(String(listing.status))) {
      throw new DomainRuleError('Listing not eligible');
    }
    if (slot) throw new DomainRuleError('Slot already exists');

    const slots = ledger ? { ...(ledger.slots as Record<string, { startDate: string; endDate: string }>) } : {};
    const conflict = findLedgerConflict(slots, String(req.startDate), String(req.endDate), requestId);
    if (conflict) {
      throw new DomainRuleError(`Overlaps ${conflict.requestId}`);
    }

    slots[requestId] = { startDate: String(req.startDate), endDate: String(req.endDate) };
    tx.set(ledgerPath, {
      listingId: req.listingId,
      version: ledger ? Number(ledger.version) + 1 : 1,
      slots,
    });
    tx.set(slotPath, {
      listingId: req.listingId,
      ownerId: req.ownerId,
      requestId,
      startDate: req.startDate,
      endDate: req.endDate,
    });
    tx.set(listingPath, { ...listing, status: 'rented' });
    tx.set(`rentalRequests/${requestId}`, { ...req, status: 'approved' });
  });
}

async function returnRentalTx(store: OccStore, requestId: string, actorId: string) {
  return store.runTransaction(async (tx) => {
    const req = await tx.get(`rentalRequests/${requestId}`);
    if (!req) throw new DomainRuleError('Request not found');
    assertValidRentalTransition(req.status as 'approved', 'returned');
    if (req.ownerId !== actorId) throw new DomainRuleError('Not owner');

    const listingPath = `listings/${req.listingId}`;
    const ledgerPath = `listings/${req.listingId}/bookingState/ledger`;
    const slotPath = `listings/${req.listingId}/availability/${requestId}`;

    const [listing, ledger] = await Promise.all([tx.get(listingPath), tx.get(ledgerPath)]);
    if (!listing) throw new DomainRuleError('Listing missing');

    const slots = ledger ? { ...(ledger.slots as Record<string, { startDate: string; endDate: string }>) } : {};
    delete slots[requestId];

    tx.delete(slotPath);
    tx.set(ledgerPath, {
      listingId: req.listingId,
      version: ledger ? Number(ledger.version) + 1 : 1,
      slots,
    });
    if (Object.keys(slots).length === 0 && listing.status === 'rented') {
      tx.set(listingPath, { ...listing, status: 'active' });
    }
    tx.set(`rentalRequests/${requestId}`, { ...req, status: 'returned' });
  });
}

async function acceptExchangeTx(store: OccStore, exchangeId: string, actorId: string) {
  return store.runTransaction(async (tx) => {
    const ex = await tx.get(`exchangeRequests/${exchangeId}`);
    if (!ex) throw new DomainRuleError('Exchange not found');
    assertValidExchangeTransition(ex.status as 'pending', 'accepted');
    if (ex.requestedOwnerId !== actorId) throw new DomainRuleError('Not owner');

    const reqListingPath = `listings/${ex.requestedListingId}`;
    const offListingPath = `listings/${ex.offeredListingId}`;
    const [reqListing, offListing] = await Promise.all([tx.get(reqListingPath), tx.get(offListingPath)]);

    if (!reqListing || reqListing.sellerId !== actorId || reqListing.status !== 'active') {
      throw new DomainRuleError('Requested listing no longer active');
    }
    if (!offListing || offListing.sellerId !== ex.proposerId || offListing.status !== 'active') {
      throw new DomainRuleError('Offered listing no longer active');
    }

    tx.set(`exchangeRequests/${exchangeId}`, { ...ex, status: 'accepted' });
    tx.set(reqListingPath, { ...reqListing, status: 'sold' });
  });
}

describe('CampusKart transactional concurrency & security invariants', () => {
  it('prevents two overlapping concurrent rental approvals from both succeeding', async () => {
    const store = new OccStore();
    store.seed('listings/l1', { sellerId: 'owner1', listingType: 'rent', status: 'active' });
    store.seed('rentalRequests/r1', {
      listingId: 'l1',
      ownerId: 'owner1',
      renterId: 'renter1',
      startDate: '2027-01-10',
      endDate: '2027-01-20',
      status: 'pending',
    });
    store.seed('rentalRequests/r2', {
      listingId: 'l1',
      ownerId: 'owner1',
      renterId: 'renter2',
      startDate: '2027-01-15',
      endDate: '2027-01-25',
      status: 'pending',
    });

    const results = await Promise.allSettled([
      approveRentalTx(store, 'r1', 'owner1'),
      approveRentalTx(store, 'r2', 'owner1'),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);

    const ledger = store.read('listings/l1/bookingState/ledger');
    assert.equal(ledger?.version, 1);
    assert.equal(Object.keys((ledger?.slots as Record<string, unknown>) || {}).length, 1);
  });

  it('allows two non-overlapping concurrent rental approvals and serializes ledger version', async () => {
    const store = new OccStore();
    store.seed('listings/l1', { sellerId: 'owner1', listingType: 'rent', status: 'active' });
    store.seed('rentalRequests/r1', {
      listingId: 'l1',
      ownerId: 'owner1',
      renterId: 'renter1',
      startDate: '2027-01-01',
      endDate: '2027-01-05',
      status: 'pending',
    });
    store.seed('rentalRequests/r2', {
      listingId: 'l1',
      ownerId: 'owner1',
      renterId: 'renter2',
      startDate: '2027-01-10',
      endDate: '2027-01-15',
      status: 'pending',
    });

    const results = await Promise.allSettled([
      approveRentalTx(store, 'r1', 'owner1'),
      approveRentalTx(store, 'r2', 'owner1'),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 2);

    const ledger = store.read('listings/l1/bookingState/ledger');
    assert.equal(ledger?.version, 2);
    assert.equal(Object.keys((ledger?.slots as Record<string, unknown>) || {}).length, 2);

    // Returning only r1 must keep listing rented while r2 remains booked
    await returnRentalTx(store, 'r1', 'owner1');
    assert.equal(store.read('listings/l1/availability/r1'), null);
    assert.equal(store.read('listings/l1')?.status, 'rented');

    // Returning r2 must delete its slot and reopen listing to active
    await returnRentalTx(store, 'r2', 'owner1');
    assert.equal(store.read('listings/l1/availability/r2'), null);
    assert.equal(store.read('listings/l1')?.status, 'active');
    assert.equal(store.read('rentalRequests/r2')?.status, 'returned');
  });

  it('prevents two concurrent exchange acceptances for the same requested listing', async () => {
    const store = new OccStore();
    store.seed('listings/target', { sellerId: 'owner1', status: 'active' });
    store.seed('listings/offerA', { sellerId: 'propA', status: 'active' });
    store.seed('listings/offerB', { sellerId: 'propB', status: 'active' });
    store.seed('exchangeRequests/e1', {
      requestedListingId: 'target',
      requestedOwnerId: 'owner1',
      offeredListingId: 'offerA',
      proposerId: 'propA',
      status: 'pending',
    });
    store.seed('exchangeRequests/e2', {
      requestedListingId: 'target',
      requestedOwnerId: 'owner1',
      offeredListingId: 'offerB',
      proposerId: 'propB',
      status: 'pending',
    });

    const results = await Promise.allSettled([
      acceptExchangeTx(store, 'e1', 'owner1'),
      acceptExchangeTx(store, 'e2', 'owner1'),
    ]);

    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
    assert.equal(store.read('listings/target')?.status, 'sold');
    // Proposer offered listings must remain untouched until proposer confirms
    assert.equal(store.read('listings/offerA')?.status, 'active');
    assert.equal(store.read('listings/offerB')?.status, 'active');
  });

  it('rejects invalid rental status transitions', () => {
    assert.throws(() => assertValidRentalTransition('pending', 'returned'), DomainRuleError);
    assert.throws(() => assertValidRentalTransition('rejected', 'approved'), DomainRuleError);
    assert.throws(() => assertValidRentalTransition('cancelled', 'approved'), DomainRuleError);
    assert.throws(() => assertValidRentalTransition('approved', 'rejected'), DomainRuleError);
    assert.throws(() => assertValidRentalTransition('returned', 'approved'), DomainRuleError);
    assert.doesNotThrow(() => assertValidRentalTransition('pending', 'approved'));
    assert.doesNotThrow(() => assertValidRentalTransition('pending', 'rejected'));
    assert.doesNotThrow(() => assertValidRentalTransition('pending', 'cancelled'));
    assert.doesNotThrow(() => assertValidRentalTransition('approved', 'returned'));
  });

  it('enforces Storage upload eligibility consistently with storage.rules', () => {
    const valid = {
      authUid: 'studentA',
      targetFolderUid: 'studentA',
      emailVerified: true,
      campusVerified: true,
      isBlocked: false,
      isAdmin: false,
      fileType: 'image/webp',
      fileSize: 1024 * 500,
    };
    assert.doesNotThrow(() => validateImageUploadEligibility(valid));
    // Unverified email
    assert.throws(() => validateImageUploadEligibility({ ...valid, emailVerified: false }), DomainRuleError);
    // Email-verified but campus-unverified
    assert.throws(() => validateImageUploadEligibility({ ...valid, campusVerified: false }), DomainRuleError);
    // Blocked user
    assert.throws(() => validateImageUploadEligibility({ ...valid, isBlocked: true }), DomainRuleError);
    // Uploading into another student directory
    assert.throws(() => validateImageUploadEligibility({ ...valid, targetFolderUid: 'studentB' }), DomainRuleError);
    // Disallowed MIME type
    assert.throws(() => validateImageUploadEligibility({ ...valid, fileType: 'image/svg+xml' }), DomainRuleError);
    // Oversized file (>5 MB)
    assert.throws(() => validateImageUploadEligibility({ ...valid, fileSize: 5 * 1024 * 1024 + 1 }), DomainRuleError);
    // Admin allowed securely
    assert.doesNotThrow(() =>
      validateImageUploadEligibility({ ...valid, authUid: 'admin1', isAdmin: true, campusVerified: false })
    );
  });

  it('validates notification payloads and blocks external phishing links', () => {
    assert.doesNotThrow(() =>
      validateNotificationFields({
        recipientId: 'userB',
        actorId: 'userA',
        type: 'rental_approved',
        sourceId: 'req123',
        link: '/dashboard?tab=rentals',
      })
    );
    // Self notification blocked
    assert.throws(
      () =>
        validateNotificationFields({
          recipientId: 'userA',
          actorId: 'userA',
          type: 'rental_approved',
          sourceId: 'req123',
          link: '/dashboard',
        }),
      DomainRuleError
    );
    // External phishing link blocked
    assert.throws(
      () =>
        validateNotificationFields({
          recipientId: 'userB',
          actorId: 'userA',
          type: 'rental_approved',
          sourceId: 'req123',
          link: 'https://evil.example/phish',
        }),
      DomainRuleError
    );
    // Message notification missing conversationId blocked
    assert.throws(
      () =>
        validateNotificationFields({
          recipientId: 'userB',
          actorId: 'userA',
          type: 'message',
          sourceId: 'msg123',
          link: '/dashboard?tab=messages',
        }),
      DomainRuleError
    );
  });
});
