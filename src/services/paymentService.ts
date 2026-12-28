export interface PaymentIntentRequest {
  listingId: string;
  amountINR: number;
  purpose: 'purchase' | 'rental_deposit' | 'rental_fee';
}

export interface PaymentProviderStatus {
  onlinePaymentsEnabled: boolean;
  providerName: string;
  mode: 'campus_handover';
  notice: string;
}

/**
 * Architectural boundary for future integration with a licensed payment
 * provider (for example Razorpay or Stripe). Intentionally does not simulate
 * completed transactions in this release.
 */
export function getPaymentProviderStatus(): PaymentProviderStatus {
  return {
    onlinePaymentsEnabled: false,
    providerName: 'Not configured',
    mode: 'campus_handover',
    notice:
      'Online payments are disabled for this release. Coordinate pickup and settle directly on campus via UPI or cash after inspecting the item.',
  };
}
