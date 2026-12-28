import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Trash2, Upload } from 'lucide-react';
import { useApp } from '@/src/context/AppContext';
import {
  CONDITION_LABELS,
  VALIDATION_LIMITS,
  isSafeImageUrl,
} from '@/src/lib/constants';
import { getReadableErrorMessage } from '@/src/lib/firebase';
import {
  resendVerificationEmail,
  submitVerificationRequest,
} from '@/src/services/authService';
import {
  createListing,
  fetchListingById,
  updateListing,
} from '@/src/services/listingService';
import { uploadProductImage } from '@/src/services/storageService';
import type { ItemCondition, ListingType, RentalUnit } from '@/src/types';

export function SellPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { user, publicProfile, canPublish, isAdmin, settings, refreshProfile, showToast } = useApp();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(settings.categories[0] || 'Calculators');
  const [listingType, setListingType] = useState<ListingType>('sale');
  const [price, setPrice] = useState('');
  const [rentalUnit, setRentalUnit] = useState<RentalUnit>('month');
  const [securityDeposit, setSecurityDeposit] = useState('0');
  const [availableFrom, setAvailableFrom] = useState('');
  const [availableTo, setAvailableTo] = useState('');
  const [exchangeDesired, setExchangeDesired] = useState('');
  const [condition, setCondition] = useState<ItemCondition>('good');
  const [collegeName, setCollegeName] = useState(publicProfile?.collegeName || '');
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');

  const [loading, setLoading] = useState(isEditing);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [studentIdNote, setStudentIdNote] = useState('');
  const [requestingVerify, setRequestingVerify] = useState(false);

  useEffect(() => {
    if (!collegeName && publicProfile?.collegeName && publicProfile.collegeName !== 'Pending Campus Profile') {
      setCollegeName(publicProfile.collegeName);
    }
  }, [publicProfile, collegeName]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    fetchListingById(id)
      .then((item) => {
        if (!active) return;
        if (!item) {
          setError('Listing not found.');
          return;
        }
        if (user && item.sellerId !== user.uid && !isAdmin) {
          setForbidden(true);
          return;
        }
        setTitle(item.title);
        setDescription(item.description);
        setCategory(item.category);
        setListingType(item.listingType);
        setPrice(String(item.price));
        setRentalUnit(item.rentalUnit || 'month');
        setSecurityDeposit(String(item.securityDeposit || 0));
        setAvailableFrom(item.availableFrom || '');
        setAvailableTo(item.availableTo || '');
        setExchangeDesired(item.exchangeDesired || '');
        setCondition(item.condition);
        setCollegeName(item.collegeName);
        setImages(item.images || []);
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
  }, [id, user, isAdmin]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (images.length >= VALIDATION_LIMITS.IMAGE_MAX_COUNT) {
      showToast(`You can upload up to ${VALIDATION_LIMITS.IMAGE_MAX_COUNT} images.`, 'info');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const url = await uploadProductImage(file, user.uid, { isAdmin });
      setImages((prev) => [...prev, url]);
      showToast('Photo uploaded.', 'success');
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!isSafeImageUrl(trimmed)) {
      setError('Enter a valid HTTPS image URL.');
      return;
    }
    if (images.length >= VALIDATION_LIMITS.IMAGE_MAX_COUNT) {
      setError(`Maximum ${VALIDATION_LIMITS.IMAGE_MAX_COUNT} images allowed.`);
      return;
    }
    setImages((prev) => [...prev, trimmed]);
    setImageUrlInput('');
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');

    if (title.trim().length < VALIDATION_LIMITS.TITLE_MIN) {
      setError('Title must be at least 3 characters.');
      return;
    }
    if (description.trim().length < VALIDATION_LIMITS.DESC_MIN) {
      setError('Please write a description of at least 10 characters.');
      return;
    }
    if (collegeName.trim().length < 2) {
      setError('Please enter your college name.');
      return;
    }
    const numericPrice = listingType === 'exchange' ? 0 : Number(price);
    if (listingType !== 'exchange' && (!Number.isFinite(numericPrice) || numericPrice <= 0)) {
      setError('Enter a valid price in INR.');
      return;
    }
    if (listingType === 'rent' && availableFrom && availableTo && availableTo <= availableFrom) {
      setError('Available-until date must be after the available-from date.');
      return;
    }

    setSubmitting(true);
    try {
      const draft = {
        title,
        description,
        category,
        listingType,
        price: numericPrice,
        rentalUnit: (listingType === 'rent' ? rentalUnit || 'month' : '') as RentalUnit,
        securityDeposit: listingType === 'rent' ? Number(securityDeposit) || 0 : 0,
        availableFrom,
        availableTo,
        exchangeDesired,
        condition,
        images,
        collegeName,
      };
      if (isEditing && id) {
        await updateListing(id, draft);
        showToast('Listing updated.', 'success');
        navigate(`/listing/${id}`);
      } else {
        const newId = await createListing(draft, {
          uid: user.uid,
          displayName: publicProfile?.displayName || user.displayName || 'Student',
        });
        showToast('Listing published to CampusKart!', 'success');
        navigate(`/listing/${newId}`);
      }
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center text-sm text-slate-500">
        Loading listing editor...
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-slate-900">
          You cannot edit this listing
        </h1>
        <p className="mt-2 text-sm text-slate-600">Only the listing owner can modify it.</p>
        <Link to="/dashboard" className="mt-5 inline-block text-sm font-medium text-[#14532D] hover:underline">
          Go to dashboard
        </Link>
      </div>
    );
  }

  if (!canPublish && !isEditing) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <h1 className="font-display text-2xl font-semibold text-slate-900">
            Campus verification required
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Checking an email domain alone does not confirm active enrollment. Verify your email address and submit a short student ID note for administrator review to unlock publishing.
          </p>
          <div className="mt-5 p-4 rounded-lg bg-[#F8FAF9] border border-slate-200 text-xs text-slate-700 space-y-1">
            <p>
              Signed in as: <span className="font-medium">{user?.email}</span>
            </p>
            <p>
              Email verified: <span className="font-medium">{user?.emailVerified ? 'Yes' : 'Not yet'}</span>
            </p>
            <p>
              Campus verified: <span className="font-medium">{publicProfile?.campusVerified ? 'Yes' : 'Pending admin review'}</span>
            </p>
          </div>

          {user?.emailVerified && !publicProfile?.campusVerified && (
            <form
              className="mt-5 space-y-3 pt-5 border-t border-slate-100"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!user || !publicProfile) return;
                if (studentIdNote.trim().length < 2) {
                  showToast('Enter your roll number or student ID reference.', 'error');
                  return;
                }
                setRequestingVerify(true);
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
                } catch (err) {
                  showToast(getReadableErrorMessage(err), 'error');
                } finally {
                  setRequestingVerify(false);
                }
              }}
            >
              <label className="block text-xs font-medium text-slate-800">
                Student ID / Roll Number note (reviewed privately by admins)
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={studentIdNote}
                onChange={(e) => setStudentIdNote(e.target.value)}
                placeholder="e.g. Roll 22B1042 — B.Tech Mechanical"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <button
                type="submit"
                disabled={requestingVerify}
                className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-60 cursor-pointer"
              >
                {requestingVerify ? 'Submitting...' : 'Request campus verification'}
              </button>
            </form>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            {!user?.emailVerified && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await resendVerificationEmail();
                    showToast('Verification email sent. Check your inbox.', 'success');
                  } catch (err) {
                    showToast(getReadableErrorMessage(err), 'error');
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] cursor-pointer"
              >
                Resend verification email
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await refreshProfile();
                showToast('Verification status refreshed.', 'info');
              }}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Refresh status
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <h1 className="font-display text-3xl font-semibold text-slate-900">
        {isEditing ? 'Edit listing' : 'Post a campus listing'}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        List items to sell, rent by day/week/month, or exchange with another student.
      </p>

      {error && (
        <div className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        {/* Listing type */}
        <div>
          <label className="block text-sm font-medium text-slate-800 mb-2">Listing type</label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'sale', label: 'For sale' },
                { id: 'rent', label: 'For rent' },
                { id: 'exchange', label: 'Exchange' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setListingType(opt.id)}
                className={`py-2.5 px-3 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${
                  listingType === opt.id
                    ? 'bg-[#14532D] text-white border-[#14532D]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="sell-title" className="block text-sm font-medium text-slate-800 mb-1">
            Product title
          </label>
          <input
            id="sell-title"
            type="text"
            required
            maxLength={VALIDATION_LIMITS.TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Casio fx-991EX Scientific Calculator"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sell-cat" className="block text-sm font-medium text-slate-800 mb-1">
              Category
            </label>
            <select
              id="sell-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            >
              {settings.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sell-cond" className="block text-sm font-medium text-slate-800 mb-1">
              Condition
            </label>
            <select
              id="sell-cond"
              value={condition}
              onChange={(e) => setCondition(e.target.value as ItemCondition)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            >
              {(Object.keys(CONDITION_LABELS) as ItemCondition[]).map((k) => (
                <option key={k} value={k}>
                  {CONDITION_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {listingType !== 'exchange' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sell-price" className="block text-sm font-medium text-slate-800 mb-1">
                {listingType === 'rent' ? 'Rental price (INR)' : 'Price (INR)'}
              </label>
              <input
                id="sell-price"
                type="number"
                required
                min="1"
                max="1000000"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="850"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>

            {listingType === 'rent' && (
              <div>
                <label htmlFor="sell-unit" className="block text-sm font-medium text-slate-800 mb-1">
                  Billing unit
                </label>
                <select
                  id="sell-unit"
                  value={rentalUnit}
                  onChange={(e) => setRentalUnit(e.target.value as RentalUnit)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                >
                  <option value="day">Per day</option>
                  <option value="week">Per week</option>
                  <option value="month">Per month</option>
                </select>
              </div>
            )}
          </div>
        )}

        {listingType === 'rent' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="sell-deposit" className="block text-sm font-medium text-slate-800 mb-1">
                Security deposit (INR)
              </label>
              <input
                id="sell-deposit"
                type="number"
                min="0"
                value={securityDeposit}
                onChange={(e) => setSecurityDeposit(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>
            <div>
              <label htmlFor="sell-from" className="block text-sm font-medium text-slate-800 mb-1">
                Available from
              </label>
              <input
                id="sell-from"
                type="date"
                value={availableFrom}
                onChange={(e) => setAvailableFrom(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>
            <div>
              <label htmlFor="sell-to" className="block text-sm font-medium text-slate-800 mb-1">
                Available until
              </label>
              <input
                id="sell-to"
                type="date"
                value={availableTo}
                onChange={(e) => setAvailableTo(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>
          </div>
        )}

        {listingType === 'exchange' && (
          <div>
            <label htmlFor="sell-exchange" className="block text-sm font-medium text-slate-800 mb-1">
              What would you like in exchange?
            </label>
            <input
              id="sell-exchange"
              type="text"
              maxLength={240}
              value={exchangeDesired}
              onChange={(e) => setExchangeDesired(e.target.value)}
              placeholder="Lab coat size L, engineering drawing kit, or scientific calculator"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>
        )}

        <div>
          <label htmlFor="sell-college" className="block text-sm font-medium text-slate-800 mb-1">
            College name
          </label>
          <input
            id="sell-college"
            type="text"
            required
            value={collegeName}
            onChange={(e) => setCollegeName(e.target.value)}
            placeholder="IIT Bombay"
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
          />
        </div>

        <div>
          <label htmlFor="sell-desc" className="block text-sm font-medium text-slate-800 mb-1">
            Description
          </label>
          <textarea
            id="sell-desc"
            required
            rows={4}
            maxLength={VALIDATION_LIMITS.DESC_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mention age, usage, included accessories, and preferred campus pickup point..."
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
          />
        </div>

        {/* Images */}
        <div>
          <label className="block text-sm font-medium text-slate-800 mb-2">
            Product photos <span className="text-slate-400 font-normal">(up to 5)</span>
          </label>

          <div className="flex flex-col sm:flex-row gap-3">
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-slate-300 bg-[#F8FAF9] text-sm font-medium text-slate-700 hover:border-[#14532D] cursor-pointer shrink-0">
              <Upload className="w-4 h-4" />
              {uploading ? 'Uploading...' : 'Upload photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileUpload}
                disabled={uploading}
                className="sr-only"
              />
            </label>

            <div className="flex flex-1 gap-2">
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Or paste an HTTPS image URL"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                Add
              </button>
            </div>
          </div>

          {images.length > 0 && (
            <div className="mt-4 grid grid-cols-3 sm:grid-cols-5 gap-3">
              {images.map((url, idx) => (
                <div key={`${url}-${idx}`} className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src={url}
                    alt={`Uploaded preview ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove image"
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-white/95 border border-slate-200 flex items-center justify-center text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
          <Link
            to="/dashboard"
            className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting || uploading}
            className="px-6 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Saving...'
              : isEditing
              ? 'Save changes'
              : 'Publish listing'}
          </button>
        </div>
      </form>
    </div>
  );
}
