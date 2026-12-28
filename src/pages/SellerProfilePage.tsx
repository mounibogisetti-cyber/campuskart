import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { ProductCard } from '@/src/components/ProductCard';
import { getPublicUserProfile } from '@/src/services/authService';
import { fetchListingsBySeller } from '@/src/services/listingService';
import type { Listing, UserPublic } from '@/src/types';

export function SellerProfilePage() {
  const { uid = '' } = useParams();
  const [seller, setSeller] = useState<UserPublic | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      getPublicUserProfile(uid).catch(() => null),
      fetchListingsBySeller(uid, true).catch(() => []),
    ])
      .then(([profile, items]) => {
        if (!active) return;
        setSeller(profile);
        setListings(items);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [uid]);

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 py-16 text-center text-sm text-slate-500">
        Loading seller profile...
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10">
      <Link
        to="/marketplace"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#14532D]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to marketplace
      </Link>

      <div className="mt-6 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
              {seller?.displayName || 'Student seller'}
            </h1>
            {seller?.campusVerified && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#166534]">
                <ShieldCheck className="w-4 h-4" />
                Verified student
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {[seller?.collegeName, seller?.department, seller?.yearOfStudy].filter(Boolean).join(' · ') ||
              'CampusKart member'}
          </p>
        </div>
        <div className="text-sm text-slate-500 tabular-nums">
          {listings.length} active {listings.length === 1 ? 'listing' : 'listings'}
        </div>
      </div>

      <div className="mt-8">
        <h2 className="font-display text-xl font-semibold text-slate-900">
          Active listings
        </h2>
        {listings.length === 0 ? (
          <div className="mt-4 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            No active listings from this seller right now.
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {listings.map((item) => (
              <ProductCard key={item.id} listing={item} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
