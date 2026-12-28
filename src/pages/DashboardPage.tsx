import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck, Plus, LogOut } from 'lucide-react';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { MessagesPanel } from '@/src/components/MessagesPanel';
import { ProductCard } from '@/src/components/ProductCard';
import { useApp } from '@/src/context/AppContext';
import { YEAR_OF_STUDY_OPTIONS, formatINR, formatRelativeDate } from '@/src/lib/constants';
import { getReadableErrorMessage } from '@/src/lib/firebase';
import {
  fetchMyVerificationRequest,
  logoutStudent,
  requestPasswordReset,
  resendVerificationEmail,
  submitVerificationRequest,
  updateStudentProfile,
} from '@/src/services/authService';
import { subscribeToConversations } from '@/src/services/chatService';
import {
  deleteListing,
  fetchListingById,
  fetchListingsBySeller,
  updateListingStatus,
} from '@/src/services/listingService';
import {
  fetchBlockedUsers,
  fetchUserExchangeRequests,
  fetchUserRentalRequests,
  unblockUser,
  updateExchangeStatus,
  updateRentalStatus,
} from '@/src/services/marketplaceService';
import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/src/services/notificationService';
import type {
  BlockedUser,
  Conversation,
  ExchangeRequest,
  Listing,
  NotificationItem,
  RentalRequest,
  VerificationRequest,
} from '@/src/types';

type DashboardTab =
  | 'listings'
  | 'messages'
  | 'notifications'
  | 'rentals'
  | 'exchanges'
  | 'favourites'
  | 'profile'
  | 'settings';

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  action: () => Promise<void>;
}

export function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    user,
    emailVerified,
    publicProfile,
    privateProfile,
    canPublish,
    favouriteIds,
    notifications,
    unreadNotificationsCount,
    refreshProfile,
    showToast,
  } = useApp();

  const initialTab = (searchParams.get('tab') as DashboardTab) || 'listings';
  const [tab, setTab] = useState<DashboardTab>(initialTab);
  const [selectedConvId, setSelectedConvId] = useState(searchParams.get('conv') || '');

  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [favouriteListings, setFavouriteListings] = useState<Listing[]>([]);
  const [rentalsIn, setRentalsIn] = useState<RentalRequest[]>([]);
  const [rentalsOut, setRentalsOut] = useState<RentalRequest[]>([]);
  const [exchangesIn, setExchangesIn] = useState<ExchangeRequest[]>([]);
  const [exchangesOut, setExchangesOut] = useState<ExchangeRequest[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [verificationReq, setVerificationReq] = useState<VerificationRequest | null>(null);
  const [studentIdNote, setStudentIdNote] = useState('');
  const [submittingVerify, setSubmittingVerify] = useState(false);
  const [loading, setLoading] = useState(true);

  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Profile form
  const [displayName, setDisplayName] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [department, setDepartment] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState(YEAR_OF_STUDY_OPTIONS[0]);
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    const t = searchParams.get('tab') as DashboardTab | null;
    if (t) setTab(t);
    const c = searchParams.get('conv');
    if (c) setSelectedConvId(c);
  }, [searchParams]);

  useEffect(() => {
    if (publicProfile) {
      setDisplayName(publicProfile.displayName || '');
      setCollegeName(publicProfile.collegeName || '');
      setDepartment(publicProfile.department || '');
      setYearOfStudy(publicProfile.yearOfStudy || YEAR_OF_STUDY_OPTIONS[0]);
    }
    if (privateProfile) {
      setPhone(privateProfile.phone || '');
    }
  }, [publicProfile, privateProfile]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [mine, rentData, exData, blocked, vReq] = await Promise.all([
        fetchListingsBySeller(user.uid, false).catch(() => []),
        fetchUserRentalRequests(user.uid).catch(() => ({ incoming: [], outgoing: [] })),
        fetchUserExchangeRequests(user.uid).catch(() => ({ incoming: [], outgoing: [] })),
        fetchBlockedUsers(user.uid).catch(() => []),
        fetchMyVerificationRequest(user.uid).catch(() => null),
      ]);
      setMyListings(mine);
      setRentalsIn(rentData.incoming);
      setRentalsOut(rentData.outgoing);
      setExchangesIn(exData.incoming);
      setExchangesOut(exData.outgoing);
      setBlockedUsers(blocked);
      setVerificationReq(vReq);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeToConversations(user.uid, (list) => {
      setConversations(list);
      if (!selectedConvId && list[0]) setSelectedConvId(list[0].id);
    });
    return unsub;
  }, [user?.uid]);

  useEffect(() => {
    if (tab !== 'favourites') return;
    const ids = Array.from(favouriteIds);
    if (ids.length === 0) {
      setFavouriteListings([]);
      return;
    }
    Promise.all(ids.map((fid) => fetchListingById(fid).catch(() => null))).then((items) => {
      setFavouriteListings(items.filter((x): x is Listing => Boolean(x)));
    });
  }, [tab, favouriteIds]);

  const unreadMsgCount = useMemo(
    () => (user ? conversations.filter((c) => c.unreadBy?.includes(user.uid)).length : 0),
    [conversations, user]
  );

  const handleTabChange = (next: DashboardTab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const runConfirmed = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.action();
      setConfirmState(null);
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      await updateStudentProfile(user.uid, {
        displayName,
        collegeName,
        department,
        yearOfStudy,
        phone,
      });
      await refreshProfile();
      showToast('Profile saved.', 'success');
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitVerification = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !publicProfile) return;
    if (!emailVerified) {
      showToast('Please verify your email address first.', 'error');
      return;
    }
    if (studentIdNote.trim().length < 2) {
      showToast('Enter your roll number or student ID note.', 'error');
      return;
    }
    setSubmittingVerify(true);
    try {
      await submitVerificationRequest({
        userId: user.uid,
        displayName: publicProfile.displayName,
        collegeName: publicProfile.collegeName,
        emailDomain: publicProfile.emailDomain,
        studentIdNote,
        department: publicProfile.department,
        yearOfStudy: publicProfile.yearOfStudy,
      });
      setStudentIdNote('');
      showToast('Verification request submitted for admin review.', 'success');
      await loadData();
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setSubmittingVerify(false);
    }
  };

  const handleListingStatus = async (listingId: string, status: Listing['status']) => {
    try {
      await updateListingStatus(listingId, status);
      setMyListings((prev) =>
        prev.map((item) => (item.id === listingId ? { ...item, status } : item))
      );
      showToast(`Listing marked as ${status}.`, 'success');
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    }
  };

  const handleRentalAction = async (req: RentalRequest, status: RentalRequest['status']) => {
    if (!user) return;
    try {
      await updateRentalStatus(req, status, user.uid);
      await loadData();
      showToast(`Rental request marked ${status}.`, 'success');
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    }
  };

  const handleExchangeAction = async (ex: ExchangeRequest, status: ExchangeRequest['status']) => {
    if (!user) return;
    try {
      await updateExchangeStatus(ex, status, user.uid);
      await loadData();
      showToast(`Exchange proposal marked ${status}.`, 'success');
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    }
  };

  const handleOpenNotification = async (n: NotificationItem) => {
    if (!n.read) {
      await markNotificationRead(n.id).catch(() => undefined);
    }
    if (n.link) {
      navigate(n.link);
    }
  };

  const handleLogout = async () => {
    await logoutStudent();
    navigate('/');
    showToast('Signed out.', 'info');
  };

  const tabs: { id: DashboardTab; label: string; count?: number }[] = [
    { id: 'listings', label: 'My listings', count: myListings.length },
    { id: 'messages', label: 'Conversations', count: unreadMsgCount || undefined },
    { id: 'notifications', label: 'Notifications', count: unreadNotificationsCount || undefined },
    { id: 'rentals', label: 'Rentals', count: rentalsIn.filter((r) => r.status === 'pending').length || undefined },
    { id: 'exchanges', label: 'Exchanges', count: exchangesIn.filter((r) => r.status === 'pending').length || undefined },
    { id: 'favourites', label: 'Favourites', count: favouriteIds.size || undefined },
    { id: 'profile', label: 'Profile settings' },
    { id: 'settings', label: 'Account' },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-3xl font-semibold text-slate-900">
              {publicProfile?.displayName || 'Student Dashboard'}
            </h1>
            {canPublish && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#166534]">
                <ShieldCheck className="w-4 h-4" />
                Verified
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {[publicProfile?.collegeName, publicProfile?.department, publicProfile?.yearOfStudy]
              .filter(Boolean)
              .join(' · ') || user?.email}
          </p>
        </div>

        <Link
          to="/sell"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New listing
        </Link>
      </div>

      {!canPublish && (
        <div className="mt-6 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#14532D]">
            {publicProfile?.isBlocked
              ? 'Your account is currently suspended. Marketplace publishing, messaging, rentals, and exchanges are disabled.'
              : emailVerified
              ? verificationReq?.status === 'pending'
                ? 'Your campus verification request is pending admin review.'
                : 'Email verified! Submit your student ID note in Profile settings to unlock listing creation, chat, rentals, and exchanges.'
              : 'Verify your email address and complete campus verification to unlock publishing, messaging, rentals, and exchanges.'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            {!emailVerified ? (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await resendVerificationEmail();
                    showToast('Verification email sent.', 'success');
                  } catch (err) {
                    showToast(getReadableErrorMessage(err), 'error');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-[#14532D] text-white text-xs font-medium hover:bg-[#166534] cursor-pointer"
              >
                Send verification
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleTabChange('profile')}
                className="px-3 py-1.5 rounded-lg bg-[#14532D] text-white text-xs font-medium hover:bg-[#166534] cursor-pointer"
              >
                Verify enrollment
              </button>
            )}
            <button
              type="button"
              onClick={() => refreshProfile()}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#A7F3D0] text-[#14532D] text-xs font-medium cursor-pointer"
            >
              Refresh
            </button>
          </div>
        </div>
      )}

      {/* Horizontal tabs */}
      <div className="mt-7 flex items-center gap-1 border-b border-slate-200 overflow-x-auto pb-px">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => handleTabChange(t.id)}
            className={`px-3.5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? 'border-[#14532D] text-[#14532D]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
            {t.count ? <span className="ml-1.5 font-mono text-xs text-slate-500">({t.count})</span> : null}
          </button>
        ))}
      </div>

      <div className="mt-7">
        {/* My Listings */}
        {tab === 'listings' && (
          loading ? (
            <p className="text-sm text-slate-500">Loading your listings...</p>
          ) : myListings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                You have not posted any listings yet
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Sell unused calculators, textbooks, lab coats, or hostel furniture to fellow students.
              </p>
              <Link
                to="/sell"
                className="mt-5 inline-flex items-center px-5 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534]"
              >
                Create your first listing
              </Link>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {myListings.map((item) => (
                <div key={item.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <Link
                      to={`/listing/${item.id}`}
                      className="font-display text-base font-semibold text-slate-900 hover:text-[#14532D]"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {item.category} · {item.listingType === 'exchange' ? 'Exchange' : formatINR(item.price)}
                      {item.listingType === 'rent' ? ` / ${item.rentalUnit || 'month'}` : ''} · Status: {item.status}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Link
                      to={`/sell/${item.id}`}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                    >
                      Edit
                    </Link>
                    {item.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => handleListingStatus(item.id, 'paused')}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                      >
                        Pause
                      </button>
                    )}
                    {item.status === 'paused' && (
                      <button
                        type="button"
                        onClick={() => handleListingStatus(item.id, 'active')}
                        className="px-3 py-1.5 rounded-lg border border-[#A7F3D0] text-[#14532D] hover:bg-[#ECFDF5] font-medium cursor-pointer"
                      >
                        Reactivate
                      </button>
                    )}
                    {item.status !== 'sold' && item.listingType !== 'rent' && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            title: 'Mark item as sold?',
                            message: `This removes "${item.title}" from active marketplace browsing.`,
                            confirmLabel: 'Mark sold',
                            action: () => handleListingStatus(item.id, 'sold'),
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#ECFDF5] text-[#14532D] font-medium cursor-pointer"
                      >
                        Mark sold
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          title: 'Delete listing?',
                          message: `Permanently delete "${item.title}"? This cannot be undone.`,
                          confirmLabel: 'Delete',
                          destructive: true,
                          action: async () => {
                            await deleteListing(item.id);
                            setMyListings((prev) => prev.filter((x) => x.id !== item.id));
                            showToast('Listing deleted.', 'info');
                          },
                        })
                      }
                      className="px-3 py-1.5 rounded-lg text-red-700 hover:bg-red-50 font-medium cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {/* Messages */}
        {tab === 'messages' && (
          <MessagesPanel
            conversations={conversations}
            selectedConvId={selectedConvId}
            onSelectConv={setSelectedConvId}
          />
        )}

        {/* Notifications */}
        {tab === 'notifications' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent notifications
              </h2>
              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead(notifications)}
                  className="text-xs font-medium text-[#14532D] hover:underline cursor-pointer"
                >
                  Mark all read
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-500">
                You are all caught up. Updates for messages, rentals, and exchanges appear here in real time.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {notifications.map((n) => (
                  <li
                    key={n.id}
                    className={`p-4 sm:px-5 flex items-start justify-between gap-4 ${
                      n.read ? 'bg-white' : 'bg-[#ECFDF5]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenNotification(n)}
                      className="text-left flex-1 cursor-pointer"
                    >
                      <p className={`text-sm ${n.read ? 'text-slate-800 font-medium' : 'text-slate-900 font-semibold'}`}>
                        {n.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>
                      <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {formatRelativeDate(n.createdAt?.toDate?.() || null)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteNotification(n.id).catch(() => undefined)}
                      className="text-xs text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Rentals */}
        {tab === 'rentals' && (
          <div className="space-y-8">
            <section>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Incoming rental requests
              </h2>
              {rentalsIn.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No incoming rental requests yet.</p>
              ) : (
                <div className="mt-3 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {rentalsIn.map((req) => (
                    <div key={req.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="font-medium text-slate-900">{req.listingTitle}</p>
                        <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                          {req.renterName} ({req.renterCollege}) · {req.startDate} to {req.endDate} · Est. {formatINR(req.totalEstimate)} · Status: {req.status}
                        </p>
                        {req.message && <p className="mt-1.5 text-xs text-slate-500">&ldquo;{req.message}&rdquo;</p>}
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        {req.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleRentalAction(req, 'approved')}
                              className="px-3 py-1.5 rounded-lg bg-[#14532D] text-white font-medium cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  title: 'Reject rental request?',
                                  message: `Decline ${req.renterName}'s request for ${req.listingTitle}?`,
                                  confirmLabel: 'Reject request',
                                  destructive: true,
                                  action: () => handleRentalAction(req, 'rejected'),
                                })
                              }
                              className="px-3 py-1.5 rounded-lg border border-slate-200 text-red-700 font-medium cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {req.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: 'Confirm item return?',
                                message: `Confirm that ${req.renterName} returned "${req.listingTitle}" in good condition. Those dates will reopen automatically.`,
                                confirmLabel: 'Confirm return',
                                action: () => handleRentalAction(req, 'returned'),
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#ECFDF5] text-[#14532D] font-medium cursor-pointer"
                          >
                            Confirm return
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                My rental requests
              </h2>
              {rentalsOut.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">You have not requested any rentals yet.</p>
              ) : (
                <div className="mt-3 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {rentalsOut.map((req) => (
                    <div key={req.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <Link to={`/listing/${req.listingId}`} className="font-medium text-slate-900 hover:text-[#14532D]">
                          {req.listingTitle}
                        </Link>
                        <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                          {req.startDate} to {req.endDate} · Est. {formatINR(req.totalEstimate)} (includes {formatINR(req.securityDeposit)} deposit) · Status: {req.status}
                        </p>
                      </div>
                      {req.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: 'Cancel rental request?',
                              message: `Withdraw your pending rental request for "${req.listingTitle}"?`,
                              confirmLabel: 'Cancel request',
                              destructive: true,
                              action: () => handleRentalAction(req, 'cancelled'),
                            })
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-medium cursor-pointer self-start sm:self-auto"
                        >
                          Cancel request
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Exchanges */}
        {tab === 'exchanges' && (
          <div className="space-y-8">
            <section>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Incoming exchange proposals
              </h2>
              {exchangesIn.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No incoming exchange proposals yet.</p>
              ) : (
                <div className="mt-3 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {exchangesIn.map((ex) => (
                    <div key={ex.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="font-medium text-slate-900">
                          {ex.offeredListingTitle} <span className="text-slate-400 font-normal">for your</span> {ex.requestedListingTitle}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          From {ex.proposerName} ({ex.proposerCollege}) · Status: {ex.status}
                        </p>
                        {ex.message && <p className="mt-1.5 text-xs text-slate-500">&ldquo;{ex.message}&rdquo;</p>}
                      </div>
                      {ex.status === 'pending' && (
                        <div className="flex gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: 'Accept exchange?',
                                message: `Accepting swaps "${ex.requestedListingTitle}" for "${ex.offeredListingTitle}" and marks your listing as unavailable.`,
                                confirmLabel: 'Accept exchange',
                                action: () => handleExchangeAction(ex, 'accepted'),
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#14532D] text-white font-medium cursor-pointer"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: 'Reject exchange proposal?',
                                message: `Decline ${ex.proposerName}'s exchange offer?`,
                                confirmLabel: 'Reject',
                                destructive: true,
                                action: () => handleExchangeAction(ex, 'rejected'),
                              })
                            }
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-red-700 font-medium cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                My exchange requests
              </h2>
              {exchangesOut.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">You have not proposed any exchanges yet.</p>
              ) : (
                <div className="mt-3 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {exchangesOut.map((ex) => (
                    <div key={ex.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="font-medium text-slate-900">
                          Offered {ex.offeredListingTitle} <span className="text-slate-400 font-normal">for</span> {ex.requestedListingTitle}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">Status: {ex.status}</p>
                      </div>
                      {ex.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: 'Cancel exchange proposal?',
                              message: `Withdraw your proposal offering "${ex.offeredListingTitle}"?`,
                              confirmLabel: 'Cancel proposal',
                              destructive: true,
                              action: () => handleExchangeAction(ex, 'cancelled'),
                            })
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Favourites */}
        {tab === 'favourites' && (
          favouriteListings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              No saved favourites yet. Tap the heart icon on any listing to save it here.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {favouriteListings.map((item) => (
                <ProductCard key={item.id} listing={item} />
              ))}
            </div>
          )
        )}

        {/* Profile & Campus Verification */}
        {tab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form onSubmit={handleSaveProfile} className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900">Edit student profile</h2>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Full name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">College name</label>
                <input
                  type="text"
                  required
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Department</label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Year of study</label>
                  <select
                    value={yearOfStudy}
                    onChange={(e) => setYearOfStudy(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  >
                    {YEAR_OF_STUDY_OPTIONS.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">
                  Private phone number <span className="text-slate-400 font-normal">(only visible to you)</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-60 cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save profile'}
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-slate-900">Campus verification</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Checking an email domain alone does not prove active enrollment. Verified emails submit a short campus ID note for administrator approval.
              </p>
              <div className="p-3.5 rounded-lg bg-[#F8FAF9] border border-slate-200 text-xs space-y-1">
                <p>Email verified: <strong className="text-slate-900">{emailVerified ? 'Yes' : 'No'}</strong></p>
                <p>Campus status: <strong className="text-slate-900">{publicProfile?.campusVerified ? 'Verified student' : 'Not verified'}</strong></p>
                {verificationReq && (
                  <p>
                    Latest request: <strong className="capitalize text-slate-900">{verificationReq.status}</strong>
                    {verificationReq.reviewNote ? ` — ${verificationReq.reviewNote}` : ''}
                  </p>
                )}
              </div>

              {!publicProfile?.campusVerified && emailVerified && verificationReq?.status !== 'pending' && (
                <form onSubmit={handleSubmitVerification} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-800 mb-1">
                      Student ID / Roll number reference
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={studentIdNote}
                      onChange={(e) => setStudentIdNote(e.target.value)}
                      placeholder="e.g. Roll 22CS108 — Hostel Block B"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingVerify}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-60 cursor-pointer"
                  >
                    {submittingVerify ? 'Submitting...' : 'Submit verification request'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Account Settings */}
        {tab === 'settings' && (
          <div className="max-w-xl space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <h2 className="font-display text-lg font-semibold text-slate-900">Account security</h2>
              <p className="text-sm text-slate-600">
                Email: <span className="font-medium text-slate-900">{user?.email}</span>
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!user?.email) return;
                    try {
                      await requestPasswordReset(user.email);
                      showToast('Password reset link sent to your email.', 'success');
                    } catch (err) {
                      showToast(getReadableErrorMessage(err), 'error');
                    }
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  Send password reset email
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900">Blocked users</h2>
              {blockedUsers.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">You have not blocked anyone.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {blockedUsers.map((b) => (
                    <li key={b.id} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="text-slate-800">{b.blockedName}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            title: 'Unblock user?',
                            message: `Remove ${b.blockedName} from your blocked users list?`,
                            confirmLabel: 'Unblock',
                            action: async () => {
                              if (!user) return;
                              await unblockUser(user.uid, b.blockedId);
                              setBlockedUsers((prev) => prev.filter((x) => x.id !== b.id));
                              showToast('User unblocked.', 'info');
                            },
                          })
                        }
                        className="text-xs font-medium text-[#14532D] hover:underline cursor-pointer"
                      >
                        Unblock
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        destructive={confirmState?.destructive}
        busy={confirmBusy}
        onConfirm={runConfirmed}
        onCancel={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
      />
    </div>
  );
}
