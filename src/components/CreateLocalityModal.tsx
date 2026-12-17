import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import { ASSET_IMAGE_OPTIONS, FOOD_CATEGORIES } from '../types.ts';
import { CoverImageCustomizerModal } from './CoverImageCustomizerModal.tsx';

export interface CreateLocalityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLocalityCreated: (result: {
    mode: 'published' | 'pending_approval';
    areaName: string;
    message: string;
  }) => void;
}

const DELHI_ZONE_COORDS = [
  { label: 'Central Delhi (CP)', lat: 28.6315, lng: 77.2167 },
  { label: 'North Delhi (DU)', lat: 28.6806, lng: 77.2044 },
  { label: 'South Delhi (GK / HKV)', lat: 28.5535, lng: 77.2066 },
  { label: 'West Delhi (Rajouri)', lat: 28.6415, lng: 77.1209 },
  { label: 'East Delhi (Preet Vihar)', lat: 28.6414, lng: 77.2952 },
  { label: 'Old Delhi', lat: 28.6506, lng: 77.2303 },
] as const;

export function CreateLocalityModal({
  isOpen,
  onClose,
  onLocalityCreated,
}: CreateLocalityModalProps) {
  const { appUser, getToken, signInWithGoogle } = useAuth();
  const isAdmin = appUser?.role === 'admin';

  const [areaName, setAreaName] = useState('');
  const [city, setCity] = useState('Delhi');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('28.6315');
  const [longitude, setLongitude] = useState('77.2167');
  const [avgBudget, setAvgBudget] = useState('400');
  const [imageUrl, setImageUrl] = useState<string>(ASSET_IMAGE_OPTIONS[0].value);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    'Street Food',
    'North Indian',
  ]);
  const [featuredPlacesInput, setFeaturedPlacesInput] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);

  const [showCoverModal, setShowCoverModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setSuccessMessage(null);
    }
  }, [isOpen]);

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const resetForm = () => {
    setAreaName('');
    setCity('Delhi');
    setDescription('');
    setAddress('');
    setLatitude('28.6315');
    setLongitude('77.2167');
    setAvgBudget('400');
    setImageUrl(ASSET_IMAGE_OPTIONS[0].value);
    setSelectedCategories(['Street Food', 'North Indian']);
    setFeaturedPlacesInput('');
    setIsFeatured(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!appUser) {
      setError('Please sign in with Google to create or propose a locality.');
      return;
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      setError('Please enter valid Google Maps latitude and longitude numbers.');
      return;
    }

    setSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required. Please sign in.');

      const featuredFoodPlaces = featuredPlacesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.submitLocality(token, {
        areaName: areaName.trim(),
        city: city.trim() || 'Delhi',
        description: description.trim(),
        address: address.trim(),
        latitude: latNum,
        longitude: lngNum,
        imageUrl,
        famousCategories:
          selectedCategories.length > 0 ? selectedCategories : ['Street Food'],
        featuredFoodPlaces,
        avgBudget: Math.max(100, Number(avgBudget) || 400),
        isFeatured: isAdmin ? isFeatured : false,
      });

      setSuccessMessage(res.message);
      onLocalityCreated({
        mode: res.mode,
        areaName: areaName.trim(),
        message: res.message,
      });
      resetForm();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to save locality right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/70 backdrop-blur-sm p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Create New Locality"
      >
        <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-[#7C2D12]/15 overflow-hidden my-auto">
          <div className="px-6 py-5 border-b border-[#7C2D12]/10 bg-[#FFF7ED]/70 flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#EA580C]">
                {isAdmin ? 'Admin · Publish Directly' : 'Community Locality Proposal'}
              </p>
              <h2 className="font-serif text-2xl font-semibold text-[#292524] mt-0.5">
                Create New Locality
              </h2>
              <p className="text-xs text-[#292524]/65 mt-1">
                {isAdmin
                  ? 'As an admin, this locality will be approved and published immediately across Explore Delhi and all selectors.'
                  : 'Propose a Delhi food neighbourhood. Submissions are reviewed by an admin before appearing publicly.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full border border-[#7C2D12]/15 bg-white flex items-center justify-center text-[#292524]/70 hover:text-[#292524] cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-6 space-y-5 max-h-[78vh] overflow-y-auto"
          >
            {!appUser && (
              <div className="rounded-2xl border border-[#F97316]/30 bg-[#FFF7ED] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#7C2D12]">
                    Sign in to add a new locality
                  </p>
                  <p className="text-xs text-[#292524]/70 mt-0.5">
                    Sign in with Google so we can track your submission status and prevent duplicate entries.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="px-4 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  Sign in with Google
                </button>
              </div>
            )}

            {successMessage && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-emerald-900">
                    {successMessage}
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="text-xs font-semibold text-emerald-800 underline underline-offset-2 cursor-pointer"
                  >
                    Done & close window
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            {/* Cover Image Section with Customize Cover Image */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-[#7C2D12]">
                  Cover Image
                </label>
                <button
                  type="button"
                  onClick={() => setShowCoverModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-[#FFF7ED] border border-[#F97316]/40 text-[#EA580C] hover:bg-[#F97316] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Customize Cover Image
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-5 aspect-[16/10] rounded-2xl overflow-hidden border border-[#7C2D12]/15 bg-[#FFF7ED]">
                  <img
                    src={imageUrl}
                    alt={areaName || 'Locality cover preview'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-7 space-y-2">
                  <p className="text-xs text-[#292524]/70">
                    Upload from Camera Roll, File Picker, or Camera, or pick a curated Delhi backdrop:
                  </p>
                  <select
                    value={
                      ASSET_IMAGE_OPTIONS.some((opt) => opt.value === imageUrl)
                        ? imageUrl
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) setImageUrl(e.target.value);
                    }}
                    className="w-full rounded-xl border border-[#7C2D12]/20 bg-white px-3 py-2 text-xs text-[#292524] focus:outline-none focus:border-[#F97316]"
                  >
                    <option value="">Custom uploaded cover image</option>
                    {ASSET_IMAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Name & City */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                  Locality Name *
                </label>
                <input
                  type="text"
                  required
                  value={areaName}
                  onChange={(e) => setAreaName(e.target.value)}
                  placeholder="e.g., Greater Kailash M-Block, Khan Market, CR Park"
                  className="w-full rounded-xl border border-[#7C2D12]/20 px-3.5 py-2.5 text-sm text-[#292524] focus:outline-none focus:border-[#F97316]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                  City *
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Delhi"
                  className="w-full rounded-xl border border-[#7C2D12]/20 px-3.5 py-2.5 text-sm text-[#292524] focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            {/* Short Description */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                Short Description *
              </label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What makes this neighbourhood famous for food? Mention signature dishes, lanes, or evening atmosphere."
                className="w-full rounded-xl border border-[#7C2D12]/20 px-3.5 py-2.5 text-sm text-[#292524] focus:outline-none focus:border-[#F97316]"
              />
            </div>

            {/* Full Address & Average Budget */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                  Full Address / Area Location *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g., Chittaranjan Park Market No. 1, South Delhi, Delhi 110019"
                  className="w-full rounded-xl border border-[#7C2D12]/20 px-3.5 py-2.5 text-sm text-[#292524] focus:outline-none focus:border-[#F97316]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                  Avg Budget (₹/person)
                </label>
                <input
                  type="number"
                  min={100}
                  max={10000}
                  step={50}
                  value={avgBudget}
                  onChange={(e) => setAvgBudget(e.target.value)}
                  className="w-full rounded-xl border border-[#7C2D12]/20 px-3.5 py-2.5 text-sm text-[#292524] tabular-nums focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            {/* Google Maps Coordinates */}
            <div className="rounded-2xl bg-[#FFF7ED]/70 border border-[#7C2D12]/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#7C2D12] inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#F97316]" />
                  Google Maps Coordinates (Delhi NCR)
                </span>
                <span className="text-[11px] text-[#292524]/60">
                  Quick zone presets:
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DELHI_ZONE_COORDS.map((zone) => (
                  <button
                    key={zone.label}
                    type="button"
                    onClick={() => {
                      setLatitude(String(zone.lat));
                      setLongitude(String(zone.lng));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#7C2D12]/15 text-[11px] font-medium text-[#7C2D12] hover:border-[#F97316] transition cursor-pointer"
                  >
                    {zone.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#292524]/70 mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    className="w-full rounded-xl border border-[#7C2D12]/20 bg-white px-3 py-2 text-sm tabular-nums text-[#292524] focus:outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#292524]/70 mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    className="w-full rounded-xl border border-[#7C2D12]/20 bg-white px-3 py-2 text-sm tabular-nums text-[#292524] focus:outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>
            </div>

            {/* Popular Food Categories */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-2">
                Popular Food Categories
              </label>
              <div className="flex flex-wrap gap-2">
                {FOOD_CATEGORIES.map((cat) => {
                  const active = selectedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                        active
                          ? 'bg-[#7C2D12] text-white border-[#7C2D12]'
                          : 'bg-white text-[#292524]/80 border-[#7C2D12]/20 hover:border-[#F97316]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Featured Food Places */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                Featured Food Places (Optional)
              </label>
              <input
                type="text"
                value={featuredPlacesInput}
                onChange={(e) => setFeaturedPlacesInput(e.target.value)}
                placeholder="Comma-separated famous spots (e.g., Raju Puchka, Annapurna Sweets)"
                className="w-full rounded-xl border border-[#7C2D12]/20 px-3.5 py-2.5 text-sm text-[#292524] focus:outline-none focus:border-[#F97316]"
              />
            </div>

            {/* Admin Featured Toggle */}
            {isAdmin && (
              <label className="flex items-center gap-2.5 text-xs text-[#292524]/85 bg-[#FFF7ED] border border-[#7C2D12]/15 rounded-xl px-4 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="accent-[#F97316]"
                />
                <ShieldCheck className="w-4 h-4 text-[#EA580C] shrink-0" />
                <span>
                  Mark as <strong>Featured Delhi Locality</strong> on homepage & Explore Delhi
                </span>
              </label>
            )}

            {/* Actions */}
            <div className="pt-3 border-t border-[#7C2D12]/10 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-[#7C2D12]/20 bg-white text-[#292524] hover:bg-[#FFF7ED] text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !appUser}
                className="px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {isAdmin ? 'Save Locality' : 'Save Locality for Review'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <CoverImageCustomizerModal
        isOpen={showCoverModal}
        onClose={() => setShowCoverModal(false)}
        title={areaName.trim() ? `${areaName.trim()} Cover` : 'New Locality Cover'}
        subtitle="Upload from Camera Roll, File Picker, or Take a Photo"
        currentImageUrl={imageUrl}
        onSaved={(newUrl) => setImageUrl(newUrl)}
      />
    </>
  );
}
