import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { MediaFallback } from '@/src/components/CategoryVisual';
import { useApp } from '@/src/context/AppContext';
import {
  CONDITION_LABELS,
  LISTING_TYPE_LABELS,
  formatINR,
  isSafeImageUrl,
} from '@/src/lib/constants';
import type { Listing } from '@/src/types';

export function ProductCard({ listing }: { listing: Listing }) {
  const { favouriteIds, toggleFavourite } = useApp();
  const [imgError, setImgError] = useState(false);
  const isFav = favouriteIds.has(listing.id);
  const primaryImage = listing.images[0] && isSafeImageUrl(listing.images[0]) ? listing.images[0] : '';

  const priceDisplay =
    listing.listingType === 'exchange'
      ? 'Open to exchange'
      : listing.listingType === 'rent'
      ? `${formatINR(listing.price)} / ${listing.rentalUnit || 'month'}`
      : formatINR(listing.price);

  return (
    <article className="group flex flex-col bg-white rounded-xl border border-slate-200 overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-sm">
      <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
        <Link to={`/listing/${listing.id}`} className="block w-full h-full">
          {primaryImage && !imgError ? (
            <img
              src={primaryImage}
              alt={listing.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <MediaFallback category={listing.category} title={listing.category} />
          )}
        </Link>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleFavourite(listing.id);
          }}
          aria-label={isFav ? 'Remove from favourites' : 'Save to favourites'}
          className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 border border-slate-200 flex items-center justify-center text-slate-700 hover:text-[#14532D] transition-colors cursor-pointer"
        >
          <Heart className={`w-4 h-4 ${isFav ? 'fill-[#14532D] text-[#14532D]' : ''}`} />
        </button>
      </div>

      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <span className="font-medium text-[#166534]">{LISTING_TYPE_LABELS[listing.listingType]}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{listing.category}</span>
        </div>

        <Link
          to={`/listing/${listing.id}`}
          className="mt-1.5 font-display text-base font-semibold text-slate-900 group-hover:text-[#14532D] transition-colors line-clamp-2 leading-snug"
        >
          {listing.title}
        </Link>

        <div className="mt-auto pt-3 flex items-baseline justify-between gap-2 border-t border-slate-100">
          <span className="text-[15px] font-semibold text-slate-900 tabular-nums font-mono">
            {priceDisplay}
          </span>
          <span className="text-xs text-slate-500 truncate max-w-[120px]">
            {CONDITION_LABELS[listing.condition]}
          </span>
        </div>

        <p className="mt-1.5 text-xs text-slate-500 truncate">
          {listing.collegeName}
          {listing.status !== 'active' ? ` · ${listing.status.charAt(0).toUpperCase()}${listing.status.slice(1)}` : ''}
        </p>
      </div>
    </article>
  );
}
