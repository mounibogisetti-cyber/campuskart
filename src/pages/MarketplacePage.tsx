import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { ProductCard } from '@/src/components/ProductCard';
import { useApp } from '@/src/context/AppContext';
import { CONDITION_LABELS } from '@/src/lib/constants';
import { getReadableErrorMessage } from '@/src/lib/firebase';
import { fetchActiveListings } from '@/src/services/listingService';
import type { ItemCondition, Listing, ListingType } from '@/src/types';

type SortOption = 'newest' | 'oldest' | 'price_asc' | 'price_desc';

export function MarketplacePage() {
  const { settings } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [queryText, setQueryText] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'all');
  const [listingType, setListingType] = useState<'all' | ListingType>(
    (searchParams.get('type') as 'all' | ListingType) || 'all'
  );
  const [condition, setCondition] = useState<'all' | ItemCondition>('all');
  const [college, setCollege] = useState('all');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  useEffect(() => {
    setQueryText(searchParams.get('q') || '');
    setCategory(searchParams.get('category') || 'all');
    const t = searchParams.get('type');
    if (t === 'sale' || t === 'rent' || t === 'exchange') setListingType(t);
    else setListingType('all');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchActiveListings(100)
      .then((data) => {
        if (active) setListings(data);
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
  }, []);

  const colleges = useMemo(() => {
    const set = new Set<string>();
    listings.forEach((l) => {
      if (l.collegeName) set.add(l.collegeName);
    });
    return Array.from(set).sort();
  }, [listings]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const maxP = maxPrice ? Number(maxPrice) : Infinity;

    const result = listings.filter((item) => {
      if (listingType !== 'all' && item.listingType !== listingType) return false;
      if (category !== 'all' && item.category !== category) return false;
      if (condition !== 'all' && item.condition !== condition) return false;
      if (college !== 'all' && item.collegeName !== college) return false;
      if (Number.isFinite(maxP) && item.listingType !== 'exchange' && item.price > maxP) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.description} ${item.category} ${item.collegeName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...result].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price_desc') {
      return [...result].sort((a, b) => b.price - a.price);
    }
    if (sortBy === 'oldest') {
      return [...result].sort(
        (a, b) => (a.createdAt?.toMillis() || 0) - (b.createdAt?.toMillis() || 0)
      );
    }
    return [...result].sort(
      (a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)
    );
  }, [listings, queryText, category, listingType, condition, college, maxPrice, sortBy]);

  const resetFilters = () => {
    setQueryText('');
    setCategory('all');
    setListingType('all');
    setCondition('all');
    setCollege('all');
    setMaxPrice('');
    setSortBy('newest');
    setSearchParams({});
  };

  const hasActiveFilters =
    queryText !== '' ||
    category !== 'all' ||
    listingType !== 'all' ||
    condition !== 'all' ||
    college !== 'all' ||
    maxPrice !== '';

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900">
            Campus Marketplace
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse verified student listings to buy, rent, or exchange essentials.
          </p>
        </div>
        <Link
          to="/sell"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          Sell or lend an item
        </Link>
      </div>

      {/* Listing type tabs + Search toolbar */}
      <div className="mt-7 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search by product name, description, or college..."
              aria-label="Search listings"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 bg-[#F8FAF9] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'sale', label: 'Buy' },
                { id: 'rent', label: 'Rent' },
                { id: 'exchange', label: 'Exchange' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setListingType(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  listingType === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort listings"
              className="px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="price_asc">Price: Low to high</option>
              <option value="price_desc">Price: High to low</option>
            </select>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters
            </button>
          </div>
        </div>

        <div className={`${showFilters ? 'grid' : 'hidden lg:grid'} grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100`}>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#14532D]"
          >
            <option value="all">All categories</option>
            {settings.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as 'all' | ItemCondition)}
            aria-label="Filter by condition"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#14532D]"
          >
            <option value="all">Any condition</option>
            {(Object.keys(CONDITION_LABELS) as ItemCondition[]).map((key) => (
              <option key={key} value={key}>
                {CONDITION_LABELS[key]}
              </option>
            ))}
          </select>

          <select
            value={college}
            onChange={(e) => setCollege(e.target.value)}
            aria-label="Filter by college"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#14532D]"
          >
            <option value="all">All colleges</option>
            {colleges.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max price (INR)"
              aria-label="Maximum price in INR"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                aria-label="Clear filters"
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results count */}
      <div className="mt-6 flex items-center justify-between text-sm text-slate-600">
        <span className="tabular-nums">
          {loading ? 'Loading listings...' : `${filtered.length} ${filtered.length === 1 ? 'listing' : 'listings'} found`}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-[#14532D] font-medium hover:underline cursor-pointer"
          >
            Reset all filters
          </button>
        )}
      </div>

      {error && (
        <div className="mt-5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-slate-100" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-20 bg-slate-100 rounded" />
                <div className="h-4 w-3/4 bg-slate-100 rounded" />
                <div className="h-4 w-24 bg-slate-100 rounded mt-3" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-6 bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            No matching items found
          </h2>
          <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
            {hasActiveFilters
              ? 'Try widening your price range, switching categories, or clearing search terms.'
              : 'There are no active listings published yet. Post the first campus essential!'}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Clear filters
              </button>
            )}
            <Link
              to="/sell"
              className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534]"
            >
              Create listing
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => (
            <ProductCard key={item.id} listing={item} />
          ))}
        </div>
      )}
    </div>
  );
}
