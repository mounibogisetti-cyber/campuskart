import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Flag,
  Heart,
  MessageSquare,
  Repeat,
  CalendarDays,
  ShieldCheck,
  Ban,
  Edit3,
} from 'lucide-react';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { MediaFallback } from '@/src/components/CategoryVisual';
import { useApp } from '@/src/context/AppContext';
import {
  CONDITION_LABELS,
  LISTING_TYPE_LABELS,
  REPORT_REASONS,
  formatINR,
  getTodayISO,
  isSafeImageUrl,
} from '@/src/lib/constants';
import { getReadableErrorMessage } from '@/src/lib/firebase';
import { getPublicUserProfile } from '@/src/services/authService';
import { startOrOpenConversation } from '@/src/services/chatService';
import { fetchListingById, fetchListingsBySeller } from '@/src/services/listingService';
import {
  blockUser,
  createExchangeRequest,
  createRentalRequest,
  fetchListingAvailability,
  findConflictingSlot,
  submitListingReport,
} from '@/src/services/marketplaceService';
import { getPaymentProviderStatus } from '@/src/services/paymentService';
import type { AvailabilitySlot, Listing, UserPublic } from '@/src/types';

export function ProductDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user, emailVerified, publicProfile, isAdmin, canPublish, favouriteIds, toggleFavourite, showToast } = useApp();

  const [listing, setListing] = useState<Listing | null>(null);
  const [seller, setSeller] = useState<UserPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [imgErrors, setImgErrors] = useState<Record<number, boolean>>({});

  // Rental modal state
  const [showRentModal, setShowRentModal] = useState(false);
  const [rentStart, setRentStart] = useState('');
  const [rentEnd, setRentEnd] = useState('');
  const [rentMsg, setRentMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Exchange modal state
  const [showExchangeModal, setShowExchangeModal] = useState(false);
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [exchangeMsg, setExchangeMsg] = useState('');

  // Report modal state
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');

  // Block confirmation & rental availability slots
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [bookedSlots, setBookedSlots] = useState<AvailabilitySlot[]>([]);

  const paymentStatus = getPaymentProviderStatus();
  const todayISO = getTodayISO();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchListingById(id)
      .then(async (data) => {
        if (!active) return;
        setListing(data);
        if (data?.sellerId) {
          const pub = await getPublicUserProfile(data.sellerId).catch(() => null);
          if (active) setSeller(pub);
        }
        if (data?.listingType === 'rent') {
          const slots = await fetchListingAvailability(data.id).catch(() => []);
          if (active) setBookedSlots(slots);
        }
      })
      .catch((err) => {
        if (active) setError(getReadableErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const validImages = useMemo(
    () => (listing?.images || []).filter((u) => isSafeImageUrl(u)),
    [listing]
  );

  const isOwner = Boolean(user && listing && user.uid === listing.sellerId);
  const isFav = Boolean(listing && favouriteIds.has(listing.id));

  const rentalConflict = useMemo(() => {
    if (!rentStart || !rentEnd || rentEnd <= rentStart) return null;
    return findConflictingSlot(bookedSlots, rentStart, rentEnd);
  }, [bookedSlots, rentStart, rentEnd]);

  const rentalEstimate = useMemo(() => {
    if (!listing || listing.listingType !== 'rent' || !rentStart || !rentEnd) return null;
    if (rentStart < todayISO) return null;
    const start = new Date(rentStart);
    const end = new Date(rentEnd);
    const diffDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return null;
    const unit = listing.rentalUnit || 'month';
    const units =
      unit === 'day' ? diffDays : unit === 'week' ? Math.max(1, Math.ceil(diffDays / 7)) : Math.max(1, Math.ceil(diffDays / 30));
    const rentalFee = units * listing.price;
    return {
      diffDays,
      units,
      unit,
      rentalFee,
      totalWithDeposit: rentalFee + listing.securityDeposit,
    };
  }, [listing, rentStart, rentEnd, todayISO]);

  const requireAuth = (redirectAction: string) => {
    if (!user) {
      showToast(`Please sign in to ${redirectAction}.`, 'info');
      navigate('/auth', { state: { from: `/listing/${id}` } });
      return false;
    }
    return true;
  };

  const requireVerifiedStudent = (redirectAction: string) => {
    if (!requireAuth(redirectAction)) return false;
    if (publicProfile?.isBlocked) {
      showToast('Your account is currently suspended and cannot perform this action.', 'error');
      return false;
    }
    if (!canPublish) {
      showToast(
        emailVerified
          ? `Complete campus verification in Dashboard → Profile settings to ${redirectAction}.`
          : `Verify your email address and complete campus verification to ${redirectAction}.`,
        'info'
      );
      return false;
    }
    return true;
  };

  const handleMessageSeller = async () => {
    if (!listing || !requireVerifiedStudent('message the seller')) return;
    if (isOwner) {
      showToast('This is your own listing.', 'info');
      return;
    }
    try {
      setSubmitting(true);
      const convId = await startOrOpenConversation({
        currentUserId: user!.uid,
        currentUserName: publicProfile?.displayName || user!.displayName || 'Student',
        otherUserId: listing.sellerId,
        otherUserName: listing.sellerName,
        listingId: listing.id,
        listingTitle: listing.title,
      });
      navigate(`/dashboard?tab=messages&conv=${encodeURIComponent(convId)}`);
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenExchange = async () => {
    if (!listing || !requireVerifiedStudent('propose an exchange')) return;
    setShowExchangeModal(true);
    try {
      const mine = await fetchListingsBySeller(user!.uid, true);
      const eligible = mine.filter((m) => m.id !== listing.id);
      setMyListings(eligible);
      if (eligible.length > 0) setSelectedOfferId(eligible[0].id);
    } catch {
      setMyListings([]);
    }
  };

  const handleRentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!listing || !user || !rentalEstimate) return;
    setSubmitting(true);
    try {
      await createRentalRequest({
        listingId: listing.id,
        listingTitle: listing.title,
        ownerId: listing.sellerId,
        renterId: user.uid,
        renterName: publicProfile?.displayName || user.displayName || 'Student',
        renterCollege: publicProfile?.collegeName || 'Verified Campus',
        startDate: rentStart,
        endDate: rentEnd,
        rentalUnit: rentalEstimate.unit as 'day' | 'week' | 'month',
        unitPrice: listing.price,
        securityDeposit: listing.securityDeposit,
        totalEstimate: rentalEstimate.totalWithDeposit,
        message: rentMsg,
      });
      setShowRentModal(false);
      setRentMsg('');
      showToast('Rental request sent! Track approval in your dashboard.', 'success');
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExchangeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!listing || !user) return;
    const offered = myListings.find((m) => m.id === selectedOfferId);
    if (!offered) {
      showToast('Select one of your active listings to offer.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await createExchangeRequest({
        requestedListingId: listing.id,
        requestedListingTitle: listing.title,
        requestedOwnerId: listing.sellerId,
        offeredListingId: offered.id,
        offeredListingTitle: offered.title,
        proposerId: user.uid,
        proposerName: publicProfile?.displayName || user.displayName || 'Student',
        proposerCollege: publicProfile?.collegeName || 'Verified Campus',
        message: exchangeMsg,
      });
      setShowExchangeModal(false);
      setExchangeMsg('');
      showToast('Exchange proposal submitted!', 'success');
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!listing || !user) return;
    setSubmitting(true);
    try {
      await submitListingReport({
        listingId: listing.id,
        listingTitle: listing.title,
        reporterId: user.uid,
        reason: reportReason,
        details: reportDetails,
      });
      setShowReportModal(false);
      setReportDetails('');
      showToast('Listing reported for moderator review.', 'success');
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmBlockSeller = async () => {
    if (!listing || !user) return;
    try {
      await blockUser(user.uid, listing.sellerId, listing.sellerName);
      setShowBlockConfirm(false);
      showToast(`${listing.sellerName} has been blocked.`, 'info');
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 text-center text-sm text-slate-500">
        Loading listing details...
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-slate-900">
          Listing unavailable
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {error || 'This listing may have been removed or is no longer public.'}
        </p>
        <Link
          to="/marketplace"
          className="mt-6 inline-flex items-center px-5 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534]"
        >
          Back to marketplace
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <Link
        to="/marketplace"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#14532D] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to marketplace
      </Link>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Image gallery */}
        <div className="lg:col-span-7 space-y-3">
          <div className="aspect-[4/3] bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {validImages[activeImageIdx] && !imgErrors[activeImageIdx] ? (
              <img
                src={validImages[activeImageIdx]}
                alt={listing.title}
                referrerPolicy="no-referrer"
                onError={() => setImgErrors((prev) => ({ ...prev, [activeImageIdx]: true }))}
                className="w-full h-full object-cover"
              />
            ) : (
              <MediaFallback category={listing.category} title={listing.title} />
            )}
          </div>

          {validImages.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {validImages.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`w-20 h-16 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                    idx === activeImageIdx ? 'border-[#14532D]' : 'border-slate-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={img}
                    alt={`${listing.title} view ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Description */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 mt-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Item description
            </h2>
            <p className="mt-3 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {listing.description}
            </p>

            {listing.listingType === 'exchange' && listing.exchangeDesired && (
              <div className="mt-5 pt-5 border-t border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900">
                  Looking to exchange for
                </h3>
                <p className="mt-1 text-sm text-[#14532D]">{listing.exchangeDesired}</p>
              </div>
            )}

            {listing.listingType === 'rent' && (
              <div className="mt-5 pt-5 border-t border-slate-100 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Rental rate</p>
                    <p className="mt-0.5 font-medium text-slate-900 font-mono tabular-nums">
                      {formatINR(listing.price)} / {listing.rentalUnit || 'month'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Security deposit</p>
                    <p className="mt-0.5 font-medium text-slate-900 font-mono tabular-nums">
                      {formatINR(listing.securityDeposit)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Availability</p>
                    <p className="mt-0.5 font-medium text-slate-900">
                      {listing.availableFrom || 'Now'} {listing.availableTo ? `to ${listing.availableTo}` : ''}
                    </p>
                  </div>
                </div>
                {bookedSlots.length > 0 && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700">
                    <p className="font-medium text-slate-900">Already booked dates:</p>
                    <ul className="mt-1 space-y-0.5 font-mono tabular-nums">
                      {bookedSlots.map((slot) => (
                        <li key={slot.id}>
                          {slot.startDate} to {slot.endDate}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Contiguous Purchase / Action Module */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="font-medium text-[#166534]">{LISTING_TYPE_LABELS[listing.listingType]}</span>
              <span aria-hidden="true">·</span>
              <span>{listing.category}</span>
              <span aria-hidden="true">·</span>
              <span>{CONDITION_LABELS[listing.condition]}</span>
            </div>

            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-slate-900 leading-tight">
              {listing.title}
            </h1>

            <div className="mt-4 flex items-baseline justify-between gap-3">
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {listing.listingType === 'exchange'
                  ? 'Exchange'
                  : listing.listingType === 'rent'
                  ? `${formatINR(listing.price)} / ${listing.rentalUnit || 'month'}`
                  : formatINR(listing.price)}
              </p>
              <span className="text-xs font-medium text-slate-600 capitalize">
                Status: {listing.status}
              </span>
            </div>

            <p className="mt-2 text-xs text-slate-500">
              Campus: <span className="text-slate-800 font-medium">{listing.collegeName}</span>
            </p>

            {/* Primary Actions */}
            <div className="mt-6 space-y-2.5">
              {isOwner || isAdmin ? (
                <Link
                  to={`/sell/${listing.id}`}
                  className="w-full py-3 px-4 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors flex items-center justify-center gap-2"
                >
                  <Edit3 className="w-4 h-4" />
                  Edit listing
                </Link>
              ) : (
                <>
                  {listing.status !== 'active' && listing.status !== 'rented' && (
                    <div className="rounded-lg bg-slate-100 border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-700">
                      This item is currently {listing.status} and not accepting new requests.
                    </div>
                  )}

                  {listing.listingType === 'rent' && (listing.status === 'active' || listing.status === 'rented') && (
                    <button
                      type="button"
                      onClick={() => {
                        if (requireVerifiedStudent('request a rental')) setShowRentModal(true);
                      }}
                      className="w-full py-3 px-4 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CalendarDays className="w-4 h-4" />
                      Request rental dates
                    </button>
                  )}

                  {listing.listingType === 'exchange' && listing.status === 'active' && (
                    <button
                      type="button"
                      onClick={handleOpenExchange}
                      className="w-full py-3 px-4 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Repeat className="w-4 h-4" />
                      Propose exchange
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleMessageSeller}
                    className={`w-full py-3 px-4 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                      listing.listingType === 'sale'
                        ? 'bg-[#14532D] text-white hover:bg-[#166534]'
                        : 'border border-slate-200 bg-white text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    Message seller
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => toggleFavourite(listing.id)}
                className="w-full py-2.5 px-4 rounded-lg border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Heart className={`w-4 h-4 ${isFav ? 'fill-[#14532D] text-[#14532D]' : ''}`} />
                {isFav ? 'Saved to favourites' : 'Save to favourites'}
              </button>
            </div>

            {/* Honest payment notice */}
            <div className="mt-5 pt-5 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
              <strong className="text-slate-700 font-medium">Payment note: </strong>
              {paymentStatus.notice}
            </div>
          </div>

          {/* Seller card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="text-xs font-medium text-slate-500">Listed by</h2>
            <div className="mt-2 flex items-center justify-between gap-3">
              <div>
                <Link
                  to={`/seller/${listing.sellerId}`}
                  className="font-display text-base font-semibold text-slate-900 hover:text-[#14532D] transition-colors"
                >
                  {seller?.displayName || listing.sellerName}
                </Link>
                <p className="text-xs text-slate-500 mt-0.5">
                  {seller?.collegeName || listing.collegeName}
                  {seller?.department ? ` · ${seller.department}` : ''}
                  {seller?.yearOfStudy ? ` · ${seller.yearOfStudy}` : ''}
                </p>
              </div>
              {seller?.campusVerified && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#166534] shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                  Verified
                </span>
              )}
            </div>

            {!isOwner && (
              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    if (!requireAuth('report this listing')) return;
                    if (publicProfile?.isBlocked) {
                      showToast('Your account is suspended and cannot submit reports.', 'error');
                      return;
                    }
                    if (!emailVerified && !isAdmin) {
                      showToast('Verify your email address before reporting a listing.', 'info');
                      return;
                    }
                    setShowReportModal(true);
                  }}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Report listing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (requireAuth('block a user')) setShowBlockConfirm(true);
                  }}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Block user
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Rental Modal */}
      {showRentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6">
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Request rental
            </h2>
            <p className="mt-1 text-xs text-slate-600">{listing.title}</p>
            <form onSubmit={handleRentSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start date</label>
                  <input
                    type="date"
                    required
                    min={listing.availableFrom && listing.availableFrom > todayISO ? listing.availableFrom : todayISO}
                    max={listing.availableTo || undefined}
                    value={rentStart}
                    onChange={(e) => setRentStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">End date</label>
                  <input
                    type="date"
                    required
                    min={rentStart || todayISO}
                    max={listing.availableTo || undefined}
                    value={rentEnd}
                    onChange={(e) => setRentEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>
              </div>

              {rentalConflict && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                  These dates overlap an approved booking ({rentalConflict.startDate} to {rentalConflict.endDate}). Choose different dates.
                </div>
              )}

              {rentalEstimate && !rentalConflict && (
                <div className="rounded-lg bg-[#ECFDF5] p-3.5 text-sm space-y-1">
                  <div className="flex justify-between text-slate-700">
                    <span>
                      Rental ({rentalEstimate.units} {rentalEstimate.unit}
                      {rentalEstimate.units > 1 ? 's' : ''})
                    </span>
                    <span className="font-mono tabular-nums">{formatINR(rentalEstimate.rentalFee)}</span>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Refundable deposit</span>
                    <span className="font-mono tabular-nums">{formatINR(listing.securityDeposit)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-slate-900 pt-1.5 border-t border-[#A7F3D0]">
                    <span>Estimated handover total</span>
                    <span className="font-mono tabular-nums">{formatINR(rentalEstimate.totalWithDeposit)}</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Message to owner</label>
                <textarea
                  rows={3}
                  value={rentMsg}
                  onChange={(e) => setRentMsg(e.target.value)}
                  placeholder="Share pickup time preference or questions..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRentModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !rentalEstimate || Boolean(rentalConflict)}
                  className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Sending...' : 'Send request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Exchange Modal */}
      {showExchangeModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6">
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Propose an exchange
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Offer one of your active listings in exchange for {listing.title}.
            </p>
            <form onSubmit={handleExchangeSubmit} className="mt-5 space-y-4">
              {myListings.length === 0 ? (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-600">
                  You need at least one active listing to propose an exchange.
                  <Link to="/sell" className="block mt-2 text-[#14532D] font-medium hover:underline">
                    Create a listing first →
                  </Link>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Select item to offer
                  </label>
                  <select
                    value={selectedOfferId}
                    onChange={(e) => setSelectedOfferId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  >
                    {myListings.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Proposal note</label>
                <textarea
                  rows={3}
                  value={exchangeMsg}
                  onChange={(e) => setExchangeMsg(e.target.value)}
                  placeholder="Describe the condition or suggest where to meet on campus..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExchangeModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || myListings.length === 0}
                  className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Sending...' : 'Send proposal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6">
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Report listing
            </h2>
            <form onSubmit={handleReportSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reason</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                >
                  {REPORT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Details</label>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Provide any context for moderators..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-medium hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showBlockConfirm}
        title="Block this user?"
        message={`Blocking ${listing.sellerName} adds them to your blocked list in Dashboard Settings. You can unblock them anytime.`}
        confirmLabel="Block user"
        destructive
        onConfirm={handleConfirmBlockSeller}
        onCancel={() => setShowBlockConfirm(false)}
      />
    </div>
  );
}
