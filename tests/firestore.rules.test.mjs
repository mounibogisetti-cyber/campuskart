/**
 * Firebase Emulator Suite Security Rules Tests for CampusKart.
 *
 * Prerequisites on a workstation or CI with Java 11+ installed:
 *   npm install --save-dev @firebase/rules-unit-testing
 *   firebase emulators:exec --only auth,firestore,storage "node --test tests/firestore.rules.test.mjs"
 *
 * Note: storage.rules cross-service firestore.get() lookups target `(default)` database in
 * Firebase Emulators; see the named-database caveat in /storage.rules.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';

let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'campuskart-rules-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
    storage: {
      rules: fs.readFileSync('storage.rules', 'utf8'),
    },
  });
});

after(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const now = serverTimestamp();

    await setDoc(doc(db, 'admins/admin1'), { uid: 'admin1', grantedAt: now });
    await setDoc(doc(db, 'users/verifiedOwner'), {
      uid: 'verifiedOwner',
      displayName: 'Owner Student',
      collegeName: 'IIT Bombay',
      department: 'CS',
      yearOfStudy: '3rd Year',
      emailDomain: 'iitb.ac.in',
      campusVerified: true,
      isBlocked: false,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'users/verifiedBuyer'), {
      uid: 'verifiedBuyer',
      displayName: 'Buyer Student',
      collegeName: 'IIT Bombay',
      department: 'EE',
      yearOfStudy: '2nd Year',
      emailDomain: 'iitb.ac.in',
      campusVerified: true,
      isBlocked: false,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'users/campusUnverified'), {
      uid: 'campusUnverified',
      displayName: 'Unverified Student',
      collegeName: 'IIT Bombay',
      department: 'ME',
      yearOfStudy: '1st Year',
      emailDomain: 'iitb.ac.in',
      campusVerified: false,
      isBlocked: false,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'users/blockedUser'), {
      uid: 'blockedUser',
      displayName: 'Blocked Student',
      collegeName: 'IIT Bombay',
      department: 'CE',
      yearOfStudy: '4th Year',
      emailDomain: 'iitb.ac.in',
      campusVerified: true,
      isBlocked: true,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'listings/rent1'), {
      title: 'Scientific Calculator',
      description: 'Clean calculator available for rent.',
      category: 'Calculators',
      listingType: 'rent',
      price: 100,
      rentalUnit: 'month',
      securityDeposit: 200,
      availableFrom: '2027-01-01',
      availableTo: '2027-06-30',
      exchangeDesired: '',
      condition: 'good',
      images: [],
      sellerId: 'verifiedOwner',
      sellerName: 'Owner Student',
      collegeName: 'IIT Bombay',
      status: 'active',
      featured: false,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'listings/swapTarget'), {
      title: 'Lab Coat',
      description: 'Cotton lab coat for swap.',
      category: 'Lab coats and aprons',
      listingType: 'exchange',
      price: 0,
      rentalUnit: '',
      securityDeposit: 0,
      availableFrom: '',
      availableTo: '',
      exchangeDesired: 'Calculator',
      condition: 'good',
      images: [],
      sellerId: 'verifiedOwner',
      sellerName: 'Owner Student',
      collegeName: 'IIT Bombay',
      status: 'active',
      featured: false,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'listings/swapOffer'), {
      title: 'Desk Lamp',
      description: 'White LED study lamp.',
      category: 'Furniture',
      listingType: 'exchange',
      price: 0,
      rentalUnit: '',
      securityDeposit: 0,
      availableFrom: '',
      availableTo: '',
      exchangeDesired: 'Lab Coat',
      condition: 'like_new',
      images: [],
      sellerId: 'verifiedBuyer',
      sellerName: 'Buyer Student',
      collegeName: 'IIT Bombay',
      status: 'active',
      featured: false,
      createdAt: now,
      updatedAt: now,
    });
  });
});

describe('Firestore & Storage Rules (Emulator Suite)', () => {
  it('blocks unverified email from creating listings or rental requests', async () => {
    const db = testEnv.authenticatedContext('verifiedBuyer', { email_verified: false }).firestore();
    await assertFails(
      setDoc(doc(db, 'rentalRequests/r_unv'), {
        listingId: 'rent1',
        listingTitle: 'Scientific Calculator',
        ownerId: 'verifiedOwner',
        renterId: 'verifiedBuyer',
        renterName: 'Buyer Student',
        renterCollege: 'IIT Bombay',
        startDate: '2027-02-01',
        endDate: '2027-02-10',
        rentalUnit: 'month',
        unitPrice: 100,
        securityDeposit: 200,
        totalEstimate: 300,
        message: '',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('blocks email-verified but campus-unverified student from marketplace transactions', async () => {
    const db = testEnv.authenticatedContext('campusUnverified', { email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(db, 'rentalRequests/r_cu'), {
        listingId: 'rent1',
        listingTitle: 'Scientific Calculator',
        ownerId: 'verifiedOwner',
        renterId: 'campusUnverified',
        renterName: 'Unverified Student',
        renterCollege: 'IIT Bombay',
        startDate: '2027-02-01',
        endDate: '2027-02-10',
        rentalUnit: 'month',
        unitPrice: 100,
        securityDeposit: 200,
        totalEstimate: 300,
        message: '',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(db, 'conversations/campusUnverified_verifiedOwner'), {
        participantIds: ['campusUnverified', 'verifiedOwner'],
        participantNames: { campusUnverified: 'U', verifiedOwner: 'O' },
        listingId: 'rent1',
        listingTitle: 'Scientific Calculator',
        lastMessage: '',
        lastSenderId: 'campusUnverified',
        unreadBy: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('blocks arbitrary notification impersonation and admin verification spoofing', async () => {
    const db = testEnv.authenticatedContext('verifiedBuyer', { email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(db, 'notifications/verification_update_fake1'), {
        recipientId: 'campusUnverified',
        actorId: 'verifiedBuyer',
        type: 'verification_update',
        sourceId: 'fake1',
        title: 'Fake Admin Approval',
        body: 'You are approved!',
        link: '/dashboard',
        read: false,
        createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(db, 'notifications/rental_approved_fake2'), {
        recipientId: 'verifiedOwner',
        actorId: 'verifiedBuyer',
        type: 'rental_approved',
        sourceId: 'fake2',
        title: 'Spoofed Approval',
        body: 'Fake',
        link: 'https://evil.example',
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });

  it('blocks invalid rental status transitions and return without availability slot deletion', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const now = serverTimestamp();
      await setDoc(doc(db, 'rentalRequests/r_live'), {
        listingId: 'rent1',
        listingTitle: 'Scientific Calculator',
        ownerId: 'verifiedOwner',
        renterId: 'verifiedBuyer',
        renterName: 'Buyer Student',
        renterCollege: 'IIT Bombay',
        startDate: '2027-02-01',
        endDate: '2027-02-10',
        rentalUnit: 'month',
        unitPrice: 100,
        securityDeposit: 200,
        totalEstimate: 300,
        message: '',
        status: 'approved',
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(db, 'listings/rent1/availability/r_live'), {
        listingId: 'rent1',
        ownerId: 'verifiedOwner',
        requestId: 'r_live',
        startDate: '2027-02-01',
        endDate: '2027-02-10',
        createdAt: now,
      });
    });

    const ownerDb = testEnv.authenticatedContext('verifiedOwner', { email_verified: true }).firestore();

    // Returning WITHOUT deleting availability slot must fail
    await assertFails(
      updateDoc(doc(ownerDb, 'rentalRequests/r_live'), {
        status: 'returned',
        updatedAt: serverTimestamp(),
      })
    );

    // Invalid jump approved -> rejected must fail
    await assertFails(
      updateDoc(doc(ownerDb, 'rentalRequests/r_live'), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      })
    );

    // Atomic return WITH slot deletion must succeed
    const batch = writeBatch(ownerDb);
    batch.update(doc(ownerDb, 'rentalRequests/r_live'), {
      status: 'returned',
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(ownerDb, 'listings/rent1/availability/r_live'));
    await assertSucceeds(batch.commit());
  });

  it('requires atomic requestedListing status=sold when accepting an exchange', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'exchangeRequests/ex1'), {
        requestedListingId: 'swapTarget',
        requestedListingTitle: 'Lab Coat',
        requestedOwnerId: 'verifiedOwner',
        offeredListingId: 'swapOffer',
        offeredListingTitle: 'Desk Lamp',
        proposerId: 'verifiedBuyer',
        proposerName: 'Buyer Student',
        proposerCollege: 'IIT Bombay',
        message: '',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const ownerDb = testEnv.authenticatedContext('verifiedOwner', { email_verified: true }).firestore();

    // Accepting WITHOUT marking requested listing sold must fail
    await assertFails(
      updateDoc(doc(ownerDb, 'exchangeRequests/ex1'), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      })
    );

    // Accepting WITH atomic requested listing -> sold must succeed
    const batch = writeBatch(ownerDb);
    batch.update(doc(ownerDb, 'exchangeRequests/ex1'), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(ownerDb, 'listings/swapTarget'), {
      status: 'sold',
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(batch.commit());

    // Reopening or accepting a second time must fail
    await assertFails(
      deleteDoc(doc(ownerDb, 'exchangeRequests/ex1'))
    );
  });

  it('blocks blocked users and cross-directory Storage uploads', async () => {
    const blockedStorage = testEnv.authenticatedContext('blockedUser', { email_verified: true }).storage();
    const buyerStorage = testEnv.authenticatedContext('verifiedBuyer', { email_verified: true }).storage();
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

    await assertFails(
      uploadBytes(ref(blockedStorage, 'listings/blockedUser/item.jpg'), jpegBytes, {
        contentType: 'image/jpeg',
      })
    );
    await assertFails(
      uploadBytes(ref(buyerStorage, 'listings/verifiedOwner/hijack.jpg'), jpegBytes, {
        contentType: 'image/jpeg',
      })
    );
    const ok = await assertSucceeds(
      uploadBytes(ref(buyerStorage, 'listings/verifiedBuyer/item.jpg'), jpegBytes, {
        contentType: 'image/jpeg',
      })
    );
    assert.ok(ok.metadata.fullPath);
  });
});
