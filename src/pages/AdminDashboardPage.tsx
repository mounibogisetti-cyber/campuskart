import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '@/src/components/ConfirmDialog';
import { useApp } from '@/src/context/AppContext';
import { formatINR } from '@/src/lib/constants';
import { getReadableErrorMessage } from '@/src/lib/firebase';
import {
  deleteReport,
  fetchAdminStats,
  fetchAllReportsForAdmin,
  fetchAllUsersForAdmin,
  fetchAllVerificationRequests,
  reviewVerificationRequest,
  saveAdminSettings,
  seedStarterListings,
  updateReportStatus,
  updateUserBlockedStatus,
  updateUserVerification,
  type AdminStats,
} from '@/src/services/adminService';
import {
  deleteListing,
  fetchAllListingsForAdmin,
  toggleListingFeatured,
  updateListingStatus,
} from '@/src/services/listingService';
import type {
  CollegeVerificationConfig,
  Listing,
  Report,
  UserPublic,
  VerificationRequest,
} from '@/src/types';

type AdminTab = 'overview' | 'verifications' | 'users' | 'listings' | 'reports' | 'settings';

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  action: () => Promise<void>;
}

export function AdminDashboardPage() {
  const { user, publicProfile, settings, refreshSettings, showToast } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Settings editors
  const [domainsText, setDomainsText] = useState('');
  const [categoriesText, setCategoriesText] = useState('');
  const [collegeConfigs, setCollegeConfigs] = useState<CollegeVerificationConfig[]>([]);
  const [newCollegeName, setNewCollegeName] = useState('');
  const [newCollegeDomain, setNewCollegeDomain] = useState('');
  const [allowReg, setAllowReg] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setDomainsText(settings.approvedDomains.join('\n'));
    setCategoriesText(settings.categories.join('\n'));
    setCollegeConfigs(settings.collegeConfigs || []);
    setAllowReg(settings.allowPublicRegistration);
  }, [settings]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [s, u, l, r, v] = await Promise.all([
        fetchAdminStats(),
        fetchAllUsersForAdmin(100),
        fetchAllListingsForAdmin(100),
        fetchAllReportsForAdmin(100),
        fetchAllVerificationRequests(100),
      ]);
      setStats(s);
      setUsers(u);
      setListings(l);
      setReports(r);
      setVerifications(v);
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const approvedDomains = domainsText
        .split('\n')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
      const categories = categoriesText
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean);
      await saveAdminSettings({
        approvedDomains,
        collegeConfigs,
        categories,
        allowPublicRegistration: allowReg,
      });
      await refreshSettings();
      showToast('Marketplace settings updated.', 'success');
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddCollege = () => {
    const name = newCollegeName.trim();
    const dom = newCollegeDomain.trim().toLowerCase();
    if (!name || !dom) return;
    setCollegeConfigs((prev) => [
      ...prev,
      { collegeName: name, emailDomain: dom, requireManualReview: true },
    ]);
    setNewCollegeName('');
    setNewCollegeDomain('');
  };

  const handleSeedCatalog = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      const count = await seedStarterListings({
        uid: user.uid,
        displayName: publicProfile?.displayName || user.displayName || 'CampusKart Moderator',
      });
      showToast(`Added ${count} starter campus listings.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(getReadableErrorMessage(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900">
            Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review student verification requests, moderate listings and reports, and configure per-college settings.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setConfirmState({
              title: 'Add 6 starter listings?',
              message: 'This creates 6 sample listings under your admin account in Firestore so you can test browsing, rentals, and exchanges.',
              confirmLabel: 'Seed listings',
              action: handleSeedCatalog,
            })
          }
          disabled={seeding}
          className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer self-start sm:self-auto"
        >
          {seeding ? 'Adding...' : 'Seed 6 starter listings'}
        </button>
      </div>

      {/* KPI summary */}
      <div className="mt-7 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
        {[
          { label: 'Students', value: stats?.totalStudents ?? '—' },
          { label: 'Verifications', value: stats?.pendingVerifications ?? '—' },
          { label: 'Total listings', value: stats?.totalListings ?? '—' },
          { label: 'Active listings', value: stats?.activeListings ?? '—' },
          { label: 'Sold items', value: stats?.soldListings ?? '—' },
          { label: 'Rentals', value: stats?.rentalRequests ?? '—' },
          { label: 'Open reports', value: stats?.openReports ?? '—' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">{kpi.label}</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="mt-7 flex items-center gap-1 border-b border-slate-200 overflow-x-auto pb-px">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'verifications', label: `Verifications (${verifications.filter((v) => v.status === 'pending').length})` },
            { id: 'users', label: `Users (${users.length})` },
            { id: 'listings', label: `Listings (${listings.length})` },
            { id: 'reports', label: `Reports (${reports.length})` },
            { id: 'settings', label: 'Colleges & settings' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? 'border-[#14532D] text-[#14532D]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {loading && tab !== 'settings' ? (
          <p className="text-sm text-slate-500">Loading admin data...</p>
        ) : (
          <>
            {tab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Recent open reports
                  </h2>
                  {reports.filter((r) => r.status === 'open').length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">No open moderation reports.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {reports
                        .filter((r) => r.status === 'open')
                        .slice(0, 5)
                        .map((r) => (
                          <li key={r.id} className="py-3 text-sm">
                            <p className="font-medium text-slate-900">{r.listingTitle}</p>
                            <p className="text-xs text-slate-500">{r.reason}</p>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Pending verification requests
                  </h2>
                  {verifications.filter((v) => v.status === 'pending').length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">No pending student verification requests.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {verifications
                        .filter((v) => v.status === 'pending')
                        .slice(0, 5)
                        .map((v) => (
                          <li key={v.id} className="py-3 flex items-center justify-between gap-2 text-sm">
                            <div>
                              <p className="font-medium text-slate-900">{v.displayName}</p>
                              <p className="text-xs text-slate-500">
                                {v.collegeName} · {v.studentIdNote}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setTab('verifications')}
                              className="text-xs font-medium text-[#14532D] hover:underline cursor-pointer"
                            >
                              Review
                            </button>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {tab === 'verifications' && (
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {verifications.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">No verification requests submitted yet.</p>
                ) : (
                  verifications.map((req) => (
                    <div key={req.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="font-medium text-slate-900">{req.displayName}</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {req.collegeName} · @{req.emailDomain} · {req.department} {req.yearOfStudy ? `(${req.yearOfStudy})` : ''}
                        </p>
                        <p className="mt-1 text-xs text-slate-800">
                          ID reference: <span className="font-mono">{req.studentIdNote}</span> · Status: <span className="capitalize">{req.status}</span>
                        </p>
                      </div>
                      {req.status === 'pending' && user && (
                        <div className="flex gap-2 text-xs shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await reviewVerificationRequest(req, 'approved', 'Verified by admin', user.uid);
                              await loadAll();
                              showToast(`${req.displayName} verified.`, 'success');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#14532D] text-white font-medium cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: 'Reject verification?',
                                message: `Decline campus verification for ${req.displayName}? They will be notified to resubmit.`,
                                confirmLabel: 'Reject',
                                destructive: true,
                                action: async () => {
                                  await reviewVerificationRequest(
                                    req,
                                    'rejected',
                                    'Could not confirm active enrollment. Please resubmit with valid ID details.',
                                    user.uid
                                  );
                                  await loadAll();
                                  showToast('Verification rejected.', 'info');
                                },
                              })
                            }
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-red-700 font-medium cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'users' && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-slate-200 bg-[#F8FAF9] text-xs text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-medium">Student</th>
                      <th className="py-3 px-4 font-medium">College</th>
                      <th className="py-3 px-4 font-medium">Domain</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.uid}>
                        <td className="py-3 px-4 font-medium text-slate-900">{u.displayName}</td>
                        <td className="py-3 px-4 text-slate-600">{u.collegeName}</td>
                        <td className="py-3 px-4 text-slate-600 font-mono text-xs">{u.emailDomain}</td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {u.isBlocked ? 'Suspended' : u.campusVerified ? 'Verified' : 'Unverified'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                          <button
                            type="button"
                            onClick={async () => {
                              await updateUserVerification(u.uid, !u.campusVerified);
                              await loadAll();
                              showToast('Verification status updated.', 'success');
                            }}
                            className="text-xs font-medium text-[#14532D] hover:underline cursor-pointer"
                          >
                            {u.campusVerified ? 'Unverify' : 'Verify'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: u.isBlocked ? 'Reactivate user?' : 'Suspend user?',
                                message: u.isBlocked
                                  ? `Restore marketplace access for ${u.displayName}?`
                                  : `Suspending ${u.displayName} blocks them from publishing, messaging, or submitting requests.`,
                                confirmLabel: u.isBlocked ? 'Reactivate' : 'Suspend',
                                destructive: !u.isBlocked,
                                action: async () => {
                                  await updateUserBlockedStatus(u.uid, !u.isBlocked);
                                  await loadAll();
                                  showToast('Account status updated.', 'info');
                                },
                              })
                            }
                            className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                          >
                            {u.isBlocked ? 'Reactivate' : 'Suspend'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'listings' && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-slate-200 bg-[#F8FAF9] text-xs text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-medium">Listing</th>
                      <th className="py-3 px-4 font-medium">Seller</th>
                      <th className="py-3 px-4 font-medium">Price</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {listings.map((item) => (
                      <tr key={item.id}>
                        <td className="py-3 px-4">
                          <Link to={`/listing/${item.id}`} className="font-medium text-slate-900 hover:text-[#14532D]">
                            {item.title}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {item.category} · {item.featured ? 'Featured' : 'Standard'}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{item.sellerName}</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                          {item.listingType === 'exchange' ? 'Exchange' : formatINR(item.price)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 capitalize">{item.status}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                          <button
                            type="button"
                            onClick={async () => {
                              await toggleListingFeatured(item.id, !item.featured);
                              await loadAll();
                              showToast('Featured flag updated.', 'success');
                            }}
                            className="text-xs font-medium text-[#14532D] hover:underline cursor-pointer"
                          >
                            {item.featured ? 'Unfeature' : 'Feature'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = item.status === 'removed' ? 'active' : 'removed';
                              setConfirmState({
                                title: next === 'removed' ? 'Remove listing?' : 'Restore listing?',
                                message:
                                  next === 'removed'
                                    ? `Hide "${item.title}" from the marketplace?`
                                    : `Restore "${item.title}" to active browsing?`,
                                confirmLabel: next === 'removed' ? 'Remove' : 'Restore',
                                destructive: next === 'removed',
                                action: async () => {
                                  await updateListingStatus(item.id, next);
                                  await loadAll();
                                  showToast(`Listing set to ${next}.`, 'info');
                                },
                              });
                            }}
                            className="text-xs font-medium text-slate-700 hover:underline cursor-pointer"
                          >
                            {item.status === 'removed' ? 'Restore' : 'Remove'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: 'Delete listing permanently?',
                                message: `Delete "${item.title}" permanently from Firestore? This cannot be undone.`,
                                confirmLabel: 'Delete',
                                destructive: true,
                                action: async () => {
                                  await deleteListing(item.id);
                                  await loadAll();
                                  showToast('Listing permanently deleted.', 'info');
                                },
                              })
                            }
                            className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'reports' && (
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {reports.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">No reports filed yet.</p>
                ) : (
                  reports.map((r) => (
                    <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <Link to={`/listing/${r.listingId}`} className="font-medium text-slate-900 hover:text-[#14532D]">
                          {r.listingTitle}
                        </Link>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Reason: {r.reason} · Status: {r.status}
                        </p>
                        {r.details && <p className="mt-1 text-xs text-slate-500">{r.details}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateReportStatus(r.id, 'action_taken');
                            await loadAll();
                            showToast('Report marked action taken.', 'success');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#14532D] text-white font-medium cursor-pointer"
                        >
                          Action taken
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await updateReportStatus(r.id, 'dismissed');
                            await loadAll();
                            showToast('Report dismissed.', 'info');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-medium cursor-pointer"
                        >
                          Dismiss
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: 'Delete report?',
                              message: `Permanently delete this moderation report for "${r.listingTitle}"?`,
                              confirmLabel: 'Delete',
                              destructive: true,
                              action: async () => {
                                await deleteReport(r.id);
                                await loadAll();
                                showToast('Report deleted.', 'info');
                              },
                            })
                          }
                          className="px-3 py-1.5 rounded-lg text-red-700 font-medium cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'settings' && (
              <form onSubmit={handleSaveSettings} className="max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Per-college verification rules
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Email domains help recognize campuses, while publishing strictly requires administrator verification (`campusVerified`).
                  </p>
                  <div className="mt-3 space-y-2">
                    {collegeConfigs.map((cfg, idx) => (
                      <div key={`${cfg.collegeName}-${idx}`} className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F8FAF9] border border-slate-200 text-xs">
                        <div>
                          <span className="font-medium text-slate-900">{cfg.collegeName}</span>
                          <span className="text-slate-500 ml-2 font-mono">@{cfg.emailDomain}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCollegeConfigs((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-700 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newCollegeName}
                      onChange={(e) => setNewCollegeName(e.target.value)}
                      placeholder="College name"
                      className="px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                    />
                    <input
                      type="text"
                      value={newCollegeDomain}
                      onChange={(e) => setNewCollegeDomain(e.target.value)}
                      placeholder="domain.ac.in"
                      className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                    />
                    <button
                      type="button"
                      onClick={handleAddCollege}
                      className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      Add college
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Recognized email domains (one per line)
                  </label>
                  <textarea
                    rows={5}
                    value={domainsText}
                    onChange={(e) => setDomainsText(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Marketplace categories (one per line)
                  </label>
                  <textarea
                    rows={7}
                    value={categoriesText}
                    onChange={(e) => setCategoriesText(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowReg}
                    onChange={(e) => setAllowReg(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#14532D]"
                  />
                  Allow new student registrations
                </label>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-5 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-60 cursor-pointer"
                >
                  {savingSettings ? 'Saving...' : 'Save marketplace settings'}
                </button>
              </form>
            )}
          </>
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
