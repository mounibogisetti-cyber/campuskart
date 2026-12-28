import type { Timestamp } from 'firebase/firestore';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export type ListingType = 'sale' | 'rent' | 'exchange';
export type RentalUnit = 'day' | 'week' | 'month' | '';
export type ItemCondition = 'new' | 'like_new' | 'good' | 'fair';
export type ListingStatus = 'active' | 'paused' | 'sold' | 'rented' | 'removed';
export type RentalStatus = 'pending' | 'approved' | 'rejected' | 'returned' | 'cancelled';
export type ExchangeStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';
export type ReportStatus = 'open' | 'reviewed' | 'dismissed' | 'action_taken';
export type VerificationStatus = 'pending' | 'approved' | 'rejected';
export type NotificationType =
  | 'message'
  | 'rental_request'
  | 'rental_approved'
  | 'rental_rejected'
  | 'rental_returned'
  | 'exchange_proposal'
  | 'exchange_accepted'
  | 'exchange_rejected'
  | 'verification_update';

export interface UserPublic {
  uid: string;
  displayName: string;
  collegeName: string;
  department: string;
  yearOfStudy: string;
  emailDomain: string;
  campusVerified: boolean;
  isBlocked: boolean;
  photoURL?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserPrivate {
  uid: string;
  email: string;
  phone?: string;
  emailVerified: boolean;
  updatedAt?: Timestamp | null;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  displayName: string;
  collegeName: string;
  emailDomain: string;
  studentIdNote: string;
  department: string;
  yearOfStudy: string;
  status: VerificationStatus;
  reviewNote: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CollegeVerificationConfig {
  collegeName: string;
  emailDomain: string;
  requireManualReview: boolean;
}

export interface AvailabilitySlot {
  id: string;
  listingId: string;
  ownerId: string;
  requestId: string;
  startDate: string;
  endDate: string;
  createdAt?: Timestamp | null;
}

export interface BookingLedgerEntry {
  startDate: string;
  endDate: string;
}

export interface BookingLedger {
  listingId: string;
  version: number;
  slots: Record<string, BookingLedgerEntry>;
  updatedAt?: Timestamp | null;
}

export interface Listing {
  id: string;
  title: string;
  description: string;
  category: string;
  listingType: ListingType;
  price: number;
  rentalUnit: RentalUnit;
  securityDeposit: number;
  availableFrom: string;
  availableTo: string;
  exchangeDesired: string;
  condition: ItemCondition;
  images: string[];
  sellerId: string;
  sellerName: string;
  collegeName: string;
  status: ListingStatus;
  featured: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ListingDraft {
  title: string;
  description: string;
  category: string;
  listingType: ListingType;
  price: number;
  rentalUnit: RentalUnit;
  securityDeposit: number;
  availableFrom: string;
  availableTo: string;
  exchangeDesired: string;
  condition: ItemCondition;
  images: string[];
  collegeName: string;
}

export interface Favourite {
  id: string;
  userId: string;
  listingId: string;
  createdAt?: Timestamp | null;
}

export interface RentalRequest {
  id: string;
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
  status: RentalStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ExchangeRequest {
  id: string;
  requestedListingId: string;
  requestedListingTitle: string;
  requestedOwnerId: string;
  offeredListingId: string;
  offeredListingTitle: string;
  proposerId: string;
  proposerName: string;
  proposerCollege: string;
  message: string;
  status: ExchangeStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  participantNames: Record<string, string>;
  listingId: string;
  listingTitle: string;
  lastMessage: string;
  lastSenderId: string;
  unreadBy: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt?: Timestamp | null;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  type: NotificationType;
  sourceId: string;
  conversationId?: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt?: Timestamp | null;
}

export interface Report {
  id: string;
  listingId: string;
  listingTitle: string;
  reporterId: string;
  reason: string;
  details: string;
  status: ReportStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BlockedUser {
  id: string;
  blockerId: string;
  blockedId: string;
  blockedName: string;
  createdAt?: Timestamp | null;
}

export interface AdminSettings {
  approvedDomains: string[];
  collegeConfigs?: CollegeVerificationConfig[];
  categories: string[];
  allowPublicRegistration: boolean;
  updatedAt?: Timestamp | null;
}
