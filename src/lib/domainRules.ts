import type {
  BookingLedgerEntry,
  ExchangeStatus,
  NotificationType,
  RentalStatus,
} from '@/src/types';

export const ALLOWED_RENTAL_TRANSITIONS: Record<RentalStatus, readonly RentalStatus[]> = {
  pending: ['approved', 'rejected', 'cancelled'],
  approved: ['returned'],
  rejected: [],
  returned: [],
  cancelled: [],
};

export const ALLOWED_EXCHANGE_TRANSITIONS: Record<ExchangeStatus, readonly ExchangeStatus[]> = {
  pending: ['accepted', 'rejected', 'cancelled'],
  accepted: [],
  rejected: [],
  cancelled: [],
};

export const ALLOWED_NOTIFICATION_TYPES: readonly NotificationType[] = [
  'message',
  'rental_request',
  'rental_approved',
  'rental_rejected',
  'rental_returned',
  'exchange_proposal',
  'exchange_accepted',
  'exchange_rejected',
  'verification_update',
] as const;

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const INTERNAL_LINK_REGEX = /^\/[a-zA-Z0-9/_?=&%-]*$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export class DomainRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainRuleError';
  }
}

export function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function assertValidRentalTransition(
  currentStatus: RentalStatus,
  nextStatus: RentalStatus
): void {
  const allowed = ALLOWED_RENTAL_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new DomainRuleError(
      `Invalid rental transition from "${currentStatus}" to "${nextStatus}".`
    );
  }
}

export function assertValidExchangeTransition(
  currentStatus: ExchangeStatus,
  nextStatus: ExchangeStatus
): void {
  const allowed = ALLOWED_EXCHANGE_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new DomainRuleError(
      `Invalid exchange transition from "${currentStatus}" to "${nextStatus}".`
    );
  }
}

export function findLedgerConflict(
  slots: Record<string, BookingLedgerEntry>,
  startDate: string,
  endDate: string,
  ignoreRequestId?: string
): { requestId: string; startDate: string; endDate: string } | null {
  for (const [requestId, range] of Object.entries(slots)) {
    if (requestId === ignoreRequestId) continue;
    if (datesOverlap(startDate, endDate, range.startDate, range.endDate)) {
      return { requestId, startDate: range.startDate, endDate: range.endDate };
    }
  }
  return null;
}

export interface UploadEligibilityInput {
  authUid: string | null;
  targetFolderUid: string;
  emailVerified: boolean;
  campusVerified: boolean;
  isBlocked: boolean;
  isAdmin: boolean;
  fileType: string;
  fileSize: number;
}

export function validateImageUploadEligibility(input: UploadEligibilityInput): void {
  if (!input.authUid) {
    throw new DomainRuleError('Please sign in to upload listing photos.');
  }
  if (!input.isAdmin) {
    if (input.authUid !== input.targetFolderUid) {
      throw new DomainRuleError('You can only upload images into your own student directory.');
    }
    if (!input.emailVerified) {
      throw new DomainRuleError('Please verify your email address before uploading listing photos.');
    }
    if (input.isBlocked) {
      throw new DomainRuleError('Your account is suspended and cannot upload images.');
    }
    if (!input.campusVerified) {
      throw new DomainRuleError('Campus verification is required before uploading listing photos.');
    }
  }
  if (!ALLOWED_IMAGE_TYPES.includes(input.fileType)) {
    throw new DomainRuleError('Only JPEG, PNG, or WebP images are supported.');
  }
  if (input.fileSize <= 0 || input.fileSize > IMAGE_MAX_BYTES) {
    throw new DomainRuleError('Each image must be non-empty and 5 MB or smaller.');
  }
}

export function isValidInternalLink(link: string): boolean {
  return link === '' || (link.length <= 200 && INTERNAL_LINK_REGEX.test(link));
}

export function validateNotificationFields(payload: {
  recipientId: string;
  actorId: string;
  type: NotificationType;
  sourceId: string;
  conversationId?: string;
  link: string;
}): void {
  if (!payload.recipientId || !payload.actorId) {
    throw new DomainRuleError('Notification requires both recipient and actor IDs.');
  }
  if (payload.recipientId === payload.actorId) {
    throw new DomainRuleError('Cannot send a notification to yourself.');
  }
  if (!ALLOWED_NOTIFICATION_TYPES.includes(payload.type)) {
    throw new DomainRuleError(`Unsupported notification type: ${payload.type}`);
  }
  if (!payload.sourceId || !SAFE_ID_REGEX.test(payload.sourceId)) {
    throw new DomainRuleError('Notification requires a valid sourceId.');
  }
  if (
    payload.type === 'message' &&
    (!payload.conversationId || !SAFE_ID_REGEX.test(payload.conversationId))
  ) {
    throw new DomainRuleError('Message notifications require a valid conversationId.');
  }
  if (!isValidInternalLink(payload.link)) {
    throw new DomainRuleError('Notification links must be safe internal application paths.');
  }
}
