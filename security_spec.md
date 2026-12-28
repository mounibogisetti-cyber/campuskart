# CampusKart Security Specification

## 1. Data Invariants
1. **PII Isolation**: Student email and phone numbers live strictly in `/users/{userId}/private/info` and can only be read by `request.auth.uid == userId` or an admin. Public `/users/{userId}` documents contain zero PII.
2. **Role & Privilege Isolation**: Clients cannot set `isAdmin`, `role`, `campusVerified: true`, or `isBlocked: true` on their own public profiles. Admin identity is determined exclusively by a server/Console-managed `/admins/{uid}` document (`allow create, update, delete: if false;` from clients).
3. **Tiered Student-Only Access Matrix**:
   - **Public (unauthenticated)**: Browse `active`/`rented`/`sold` listings, non-PII availability slots, non-PII booking ledger, public seller cards, and marketplace config.
   - **Active email-verified (`isEmailVerified && !isBlocked`)**: Save favourites, submit moderation reports, submit campus verification requests.
   - **Verified student (`isEmailVerified && campusVerified && !isBlocked`)**: Create/update listings, upload product images, create/transition rental requests, create/transition exchange requests, start conversations, and send messages.
4. **Rental Concurrency & State Integrity**:
   - Allowed transitions strictly: `pending -> approved | rejected | cancelled`, `approved -> returned`. Terminal states (`rejected`, `returned`, `cancelled`) cannot be reopened.
   - Approvals and returns execute inside Firestore `runTransaction()` reading/writing the single per-listing contention doc `/listings/{listingId}/bookingState/ledger` (strictly monotonic `version == existing.version + 1`), `/listings/{listingId}/availability/{requestId}`, `/listings/{listingId}`, `/rentalRequests/{requestId}`, and the event-bound notification atomically.
   - `firestore.rules` enforces `getAfter()` so approving requires creating the matching availability slot and setting listing `status == 'rented'`, and returning requires deleting the availability slot (`!existsAfter()`).
   - Pricing fields (`unitPrice`, `securityDeposit`, `rentalUnit`) and `availableFrom`/`availableTo` bounds are validated against the live listing on create.
5. **Exchange Acceptance Concurrency**:
   - Allowed transitions strictly: `pending -> accepted | rejected | cancelled`.
   - Acceptance executes inside Firestore `runTransaction()` reading both listings and the exchange request, validating existence, ownership, and `status == 'active'` on both, then atomically marking the exchange `accepted` and the owner's `requestedListingId` as `sold`.
   - `firestore.rules` enforces `getAfter(requestedListing).data.status == 'sold'`, ensuring concurrent acceptances cannot both succeed while preserving the rule that the proposer updates their own offered listing.
6. **Event-Bound Anti-Spam Notifications**:
   - Standalone arbitrary notification creation is disallowed. Every notification requires a deterministic ID (`{type}_{sourceId}`), safe internal `link`, and atomic `getAfter()` proof of the matching authorized source event. `verification_update` is strictly `isAdmin()`.
   - Users can read/delete only their own notifications and update only the `read` field.
7. **Storage Rules (`/storage.rules`)**:
   - Requires authenticated, email-verified, `campusVerified == true`, non-blocked owners uploading `image/jpeg|png|webp` (`<= 5 MB`) with safe filenames into `/listings/{uid}/`, immutable (`update: if false;`), or admins.
   - *Named-database note*: Cross-service `firestore.get()` in Storage rules targets `(default)` only; on named database `ai-studio-9a4a7a98-3c01-4580-8e97-ca291f109b04`, these rules fail closed until either using `(default)` or mirroring flags into Auth Custom Claims via a trusted backend/Cloud Function.

## 2. Adversarial Test Matrix
1. **Overlapping Rental Approvals**: Two concurrent approvals for overlapping dates on the same listing → serialized on `bookingState/ledger`; exactly 1 succeeds, 1 aborts with overlap conflict.
2. **Concurrent Exchange Acceptances**: Two concurrent acceptances for the same `requestedListingId` → serialized on `requestedListingId`; exactly 1 succeeds, 1 aborts (`status != 'active'`).
3. **Unverified Email Transactions**: User with `email_verified: false` creating listing/rental/exchange/chat/favourite/report → `PERMISSION_DENIED`.
4. **Campus-Unverified Transactions**: User with `email_verified: true, campusVerified: false` creating listing/rental/exchange/chat/message → `PERMISSION_DENIED`.
5. **Blocked User Upload / Activity**: User with `isBlocked: true` uploading images or creating transactions → `PERMISSION_DENIED`.
6. **Cross-Directory Upload**: Student A uploading into `/listings/{studentB}/photo.jpg` → `PERMISSION_DENIED`.
7. **Notification Impersonation / Spam**: Student creating `verification_update`, spoofed `rental_approved`, duplicate notification, or external phishing `link` → `PERMISSION_DENIED`.
8. **Invalid Rental Transition**: `pending -> returned` or `rejected -> approved` → `PERMISSION_DENIED`.
9. **Rental Return Without Slot Cleanup**: Updating rental `approved -> returned` without deleting `/listings/{id}/availability/{requestId}` in the same transaction → `PERMISSION_DENIED`.
10. **Price Tampering on Rental Request**: Creating a rental request with `unitPrice: 0` when listing price is `250` → `PERMISSION_DENIED`.

