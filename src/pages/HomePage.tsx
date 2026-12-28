import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Search, ShieldCheck, Repeat, HandCoins, Leaf } from 'lucide-react';
import { getCategoryIcon } from '@/src/components/CategoryVisual';
import { ProductCard } from '@/src/components/ProductCard';
import { useApp } from '@/src/context/AppContext';
import { CATEGORY_IMAGES, HERO_IMAGE_PATH } from '@/src/lib/constants';
import { fetchActiveListings } from '@/src/services/listingService';
import type { Listing } from '@/src/types';

export function HomePage() {
  const { settings, user } = useApp();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchActiveListings(24)
      .then((data) => {
        if (active) setListings(data);
      })
      .catch(() => {
        if (active) setListings([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    navigate(q ? `/marketplace?q=${encodeURIComponent(q)}` : '/marketplace');
  };

  const featuredListings = listings.filter((l) => l.featured).slice(0, 3);
  const displayFeatured = featuredListings.length > 0 ? featuredListings : listings.slice(0, 3);
  const recentListings = listings.slice(0, 6);

  return (
    <div className="bg-[#F8FAF9]">
      {/* Hero */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#166534] tracking-wide">
                Verified student-to-student marketplace
              </p>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance]">
                Everything campus needs. One marketplace.
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-lg">
                Buy, sell, rent, and exchange calculators, lab coats, textbooks, electronics, and hostel essentials directly with students from your campus community.
              </p>

              <form onSubmit={handleSearch} className="mt-7 flex flex-col sm:flex-row gap-2.5 max-w-lg">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search calculators, lab coats, books..."
                    aria-label="Search campus marketplace"
                    className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#F8FAF9] border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#14532D] focus:border-transparent"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-3 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Search
                </button>
              </form>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to="/marketplace?type=sale"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ECFDF5] text-[#14532D] text-sm font-medium hover:bg-[#D1FAE5] transition-colors whitespace-nowrap"
                >
                  Buy essentials
                </Link>
                <Link
                  to="/sell"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:border-slate-300 transition-colors whitespace-nowrap"
                >
                  Sell an item
                </Link>
                <Link
                  to="/marketplace?type=rent"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:border-slate-300 transition-colors whitespace-nowrap"
                >
                  Rent for a term
                </Link>
                {!user && (
                  <Link
                    to="/auth?mode=register"
                    className="text-sm font-medium text-[#14532D] hover:underline whitespace-nowrap ml-1"
                  >
                    Create student account
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden border border-slate-200 bg-[#ECFDF5]">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE_PATH}
                    alt="Sunlit student desk with textbooks, calculator, lab coat, and green water bottle"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-10 text-center">
                    <p className="font-display text-2xl font-semibold text-[#14532D]">
                      Built for campus life
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
              Browse by category
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Find gear grouped by semester and hostel needs.
            </p>
          </div>
          <Link
            to="/marketplace"
            className="text-sm font-medium text-[#14532D] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            All listings <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="mt-7 grid grid-cols-2 md:grid-cols-4 gap-4">
          {settings.categories.map((cat) => {
            const Icon = getCategoryIcon(cat);
            const catImg = CATEGORY_IMAGES[cat];
            return (
              <Link
                key={cat}
                to={`/marketplace?category=${encodeURIComponent(cat)}`}
                className="group bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-[#14532D]/40 transition-all hover:-translate-y-0.5 flex flex-col"
              >
                <div className="h-28 bg-[#ECFDF5] overflow-hidden flex items-center justify-center">
                  {catImg ? (
                    <img
                      src={catImg}
                      alt={cat}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <Icon className="w-8 h-8 text-[#14532D] stroke-[1.6]" aria-hidden="true" />
                  )}
                </div>
                <div className="p-3.5">
                  <span className="text-sm font-medium text-slate-900 group-hover:text-[#14532D] transition-colors line-clamp-1">
                    {cat}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured & Recently Added */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-16">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
              {featuredListings.length > 0 ? 'Featured listings' : 'Campus listings'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Live listings posted by verified students across campuses.
            </p>
          </div>
          <Link
            to="/marketplace"
            className="text-sm font-medium text-[#14532D] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            View marketplace <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-slate-100" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3 w-24 bg-slate-100 rounded" />
                  <div className="h-4 w-3/4 bg-slate-100 rounded" />
                  <div className="h-4 w-20 bg-slate-100 rounded mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : displayFeatured.length === 0 ? (
          <div className="mt-7 bg-white border border-slate-200 rounded-xl p-10 text-center">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              No live listings yet
            </h3>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
              CampusKart connects directly to Firebase. Be the first verified student to list a campus essential, or seed sample items from the admin dashboard.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                to="/sell"
                className="px-5 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors"
              >
                Post first listing
              </Link>
              <Link
                to="/auth?mode=register"
                className="px-5 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:border-slate-300 transition-colors"
              >
                Register as student
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayFeatured.map((item) => (
              <ProductCard key={item.id} listing={item} />
            ))}
          </div>
        )}

        {recentListings.length > 3 && (
          <div className="mt-14">
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              Recently added
            </h2>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {recentListings.map((item) => (
                <ProductCard key={`recent-${item.id}`} listing={item} />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* How CampusKart works */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
              How CampusKart works
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Simple, transparent campus trading with zero middlemen.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="pt-4 border-t border-slate-200">
              <span className="font-mono text-xs text-[#166534] tabular-nums">01</span>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                Verify your college email
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Sign up with your campus email address to unlock listing creation, rental bookings, and exchange proposals.
              </p>
            </div>
            <div className="pt-4 border-t border-slate-200">
              <span className="font-mono text-xs text-[#166534] tabular-nums">02</span>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                Buy, rent, or propose a swap
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Filter by college, category, and INR budget. Send a message, request rental dates, or offer one of your own items in exchange.
              </p>
            </div>
            <div className="pt-4 border-t border-slate-200">
              <span className="font-mono text-xs text-[#166534] tabular-nums">03</span>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900">
                Meet safely on campus
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Inspect items at your library, hostel gate, or student center and settle directly via UPI or cash after checking condition.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Why students use CampusKart */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-16">
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
          Why students choose CampusKart
        </h2>
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: ShieldCheck,
              title: 'Verified sellers only',
              body: 'Unverified accounts cannot publish listings, keeping campus trading accountable.',
            },
            {
              icon: HandCoins,
              title: 'Built for student budgets',
              body: 'Clear INR pricing, semester-friendly rentals, and refundable deposit details upfront.',
            },
            {
              icon: Repeat,
              title: 'Swap instead of spending',
              body: 'Trade calculators, books, or lab gear directly with fellow students in one tap.',
            },
            {
              icon: Leaf,
              title: 'Less hostel waste',
              body: 'Keep usable appliances, furniture, and textbooks circulating across graduating batches.',
            },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="bg-white border border-slate-200 rounded-xl p-6">
              <Icon className="w-5 h-5 text-[#14532D] stroke-[1.8]" aria-hidden="true" />
              <h3 className="mt-4 font-display text-base font-semibold text-slate-900">{title}</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
