import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import {
  ASSET_IMAGE_OPTIONS,
  ATMOSPHERE_OPTIONS,
  DELHI_LOCALITIES,
  FOOD_CATEGORIES,
  type AdminStats,
  type ContactMessage,
  type FoodPlace,
} from '../types.ts';

interface AdminDashboardPageProps {
  onPlacesMutated: () => void;
}

const EMPTY_FORM = {
  name: '',
  locality: 'Kamla Nagar',
  address: '',
  shortDescription: '',
  description: '',
  imageUrl: ASSET_IMAGE_OPTIONS[0].value as string,
  estimatedPricePerPerson: 350,
  minPrice: 200,
  maxPrice: 550,
  famousDishes: 'Chole Bhature, Lassi',
  cuisine: 'North Indian',
  categories: ['Street Food', 'North Indian'] as string[],
  dietaryType: 'Vegetarian',
  atmosphere: 'Casual Dining',
  mealTime: 'All Day',
  isVerified: true,
  rating: '4.5',
  openingHours: '10:00 AM – 10:00 PM',
  website: '',
  latitude: 28.6814,
  longitude: 77.2046,
  popularityScore: 88,
  isFeatured: false,
  isTrending: false,
};

export function AdminDashboardPage({
  onPlacesMutated,
}: AdminDashboardPageProps) {
  const { firebaseUser, appUser, getToken, signInWithGoogle } = useAuth();
  const [tab, setTab] = useState<'places' | 'messages'>('places');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [places, setPlaces] = useState<FoodPlace[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadAdminData = useCallback(async () => {
    const token = await getToken();
    if (!token || appUser?.role !== 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAdminOverview(token);
      setStats(data.stats);
      setPlaces(data.places);
      setMessages(data.messages);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to load admin data.'
      );
    } finally {
      setLoading(false);
    }
  }, [getToken, appUser?.role]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (place: FoodPlace) => {
    setEditingId(place.id);
    setForm({
      name: place.name,
      locality: place.locality,
      address: place.address,
      shortDescription: place.shortDescription,
      description: place.description,
      imageUrl: place.imageUrl,
      estimatedPricePerPerson: place.estimatedPricePerPerson,
      minPrice: place.minPrice,
      maxPrice: place.maxPrice,
      famousDishes: place.famousDishes.join(', '),
      cuisine: place.cuisine,
      categories: place.categories,
      dietaryType: place.dietaryType,
      atmosphere: place.atmosphere,
      mealTime: place.mealTime,
      isVerified: place.isVerified,
      rating: place.rating ? String(place.rating) : '',
      openingHours: place.openingHours || '',
      website: place.website || '',
      latitude: place.latitude,
      longitude: place.longitude,
      popularityScore: place.popularityScore,
      isFeatured: place.isFeatured,
      isTrending: place.isTrending,
    });
    setModalOpen(true);
  };

  const toggleFormCategory = (cat: string) => {
    setForm((prev) => ({
      ...prev,
      categories: prev.categories.includes(cat)
        ? prev.categories.filter((c) => c !== cat)
        : [...prev.categories, cat],
    }));
  };

  const handleSavePlace = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        famousDishes: form.famousDishes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        rating: form.isVerified && form.rating ? Number(form.rating) : null,
        openingHours: form.isVerified ? form.openingHours || null : null,
        website: form.website.trim() || null,
      };
      if (editingId) {
        await api.updateFoodPlace(token, editingId, payload);
      } else {
        await api.createFoodPlace(token, payload);
      }
      setModalOpen(false);
      await loadAdminData();
      onPlacesMutated();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to save food place.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlace = async (id: number) => {
    const token = await getToken();
    if (!token) return;
    try {
      await api.deleteFoodPlace(token, id);
      await loadAdminData();
      onPlacesMutated();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete food place.'
      );
    }
  };

  const handleUpdateMessageStatus = async (id: number, status: string) => {
    const token = await getToken();
    if (!token) return;
    try {
      await api.updateMessageStatus(token, id, status);
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, status } : m))
      );
    } catch (err) {
      console.error('Failed to update message status:', err);
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <ShieldCheck className="w-10 h-10 text-[#F97316] mx-auto mb-3" />
        <h1 className="font-display text-3xl font-bold text-[#292524]">
          Admin Dashboard Sign-In
        </h1>
        <p className="text-sm text-[#57534E] mt-2">
          Sign in with your administrator Google account to add verified Delhi
          food places, edit listings, and manage community suggestions.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="mt-6 px-6 py-2.5 rounded-lg bg-[#7C2D12] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  if (appUser?.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <ShieldCheck className="w-10 h-10 text-stone-400 mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-[#292524]">
          Administrator Access Required
        </h1>
        <p className="text-sm text-[#57534E] mt-2">
          Signed in as <strong>{appUser?.email || firebaseUser.email}</strong>.
          Only Flavor Fiesta administrators can manage database listings.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold text-[#EA580C]">
            Flavor Fiesta Management Console
          </p>
          <h1 className="font-display text-3xl font-bold text-[#292524] mt-1">
            Admin Dashboard
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Food Place
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 mb-6">
          {error}
        </div>
      )}

      {/* KPI Metrics Row */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
          {[
            { label: 'Food Places', value: stats.totalPlaces },
            { label: 'Verified Spots', value: stats.verifiedPlaces },
            { label: 'Delhi Localities', value: stats.totalLocalities },
            { label: 'Saved Favorites', value: stats.totalFavorites },
            { label: 'Saved Trips', value: stats.totalTripPlans },
            { label: 'Messages', value: stats.totalMessages },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="bg-white rounded-xl border border-stone-200/80 p-4"
            >
              <p className="text-xs text-[#78716C] font-medium">{kpi.label}</p>
              <p className="text-2xl font-bold text-[#7C2D12] mt-1 tabular-nums">
                {kpi.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-stone-200 w-fit mb-6">
        <button
          type="button"
          onClick={() => setTab('places')}
          className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
            tab === 'places'
              ? 'bg-[#7C2D12] text-white'
              : 'text-[#57534E] hover:text-[#292524]'
          }`}
        >
          Food Places ({places.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('messages')}
          className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
            tab === 'messages'
              ? 'bg-[#7C2D12] text-white'
              : 'text-[#57534E] hover:text-[#292524]'
          }`}
        >
          Contact & Suggestions ({messages.length})
        </button>
      </div>

      {loading ? (
        <div className="h-64 rounded-xl bg-stone-200/70 animate-pulse" />
      ) : tab === 'places' ? (
        <div className="bg-white rounded-2xl border border-stone-200/80 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-xs font-semibold text-[#78716C] bg-stone-50/70">
                <th className="py-3.5 px-4">Food Place</th>
                <th className="py-3.5 px-4">Locality</th>
                <th className="py-3.5 px-4">Price / Person</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Flags</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {places.map((place) => (
                <tr key={place.id} className="hover:bg-[#FFF7ED]/40">
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-[#292524]">{place.name}</p>
                    <p className="text-xs text-[#78716C]">{place.cuisine}</p>
                  </td>
                  <td className="py-3.5 px-4 text-[#57534E] whitespace-nowrap">
                    {place.locality}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-[#292524] tabular-nums whitespace-nowrap">
                    ₹{place.estimatedPricePerPerson}
                  </td>
                  <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                    <span
                      className={
                        place.isVerified
                          ? 'font-semibold text-emerald-700'
                          : 'text-[#78716C]'
                      }
                    >
                      {place.isVerified ? 'Verified' : 'Demo Listing'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#57534E] whitespace-nowrap">
                    {[
                      place.isFeatured ? 'Featured' : null,
                      place.isTrending ? 'Trending' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEditModal(place)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#7C2D12] hover:text-[#EA580C] mr-2"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeletePlace(place.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-stone-500 hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4">
          {messages.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-sm text-[#78716C]">
              No user messages or place suggestions yet.
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className="bg-white rounded-xl border border-stone-200/80 p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-[#78716C]">
                    <strong className="text-[#292524]">{msg.name}</strong> ·{' '}
                    {msg.email}
                    {msg.suggestedLocality ? ` · ${msg.suggestedLocality}` : ''}
                    {' · '}
                    <span className="font-semibold text-[#7C2D12]">
                      {msg.status}
                    </span>
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#292524] mt-1">
                    {msg.subject}
                  </h3>
                  <p className="text-sm text-[#57534E] mt-1.5 whitespace-pre-wrap">
                    {msg.message}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {msg.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateMessageStatus(msg.id, 'resolved')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF7ED] text-[#7C2D12] hover:bg-[#F97316] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-stone-200">
              <h2 className="font-display text-xl font-bold text-[#292524]">
                {editingId ? 'Edit Food Place' : 'Add New Delhi Food Place'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 text-stone-500 hover:text-[#292524]"
                aria-label="Close form"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSavePlace(e)}
              className="mt-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Place Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Locality *
                  </label>
                  <select
                    value={form.locality}
                    onChange={(e) =>
                      setForm({ ...form, locality: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                  >
                    {DELHI_LOCALITIES.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                  Address *
                </label>
                <input
                  type="text"
                  required
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                  Short Description *
                </label>
                <input
                  type="text"
                  required
                  value={form.shortDescription}
                  onChange={(e) =>
                    setForm({ ...form, shortDescription: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                  Full Description
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="w-full p-3 rounded-lg border border-stone-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Est. Price / Person (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min={50}
                    value={form.estimatedPricePerPerson}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        estimatedPricePerPerson: Number(e.target.value),
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Min Price (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min={30}
                    value={form.minPrice}
                    onChange={(e) =>
                      setForm({ ...form, minPrice: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Max Price (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min={50}
                    value={form.maxPrice}
                    onChange={(e) =>
                      setForm({ ...form, maxPrice: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Cuisine *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.cuisine}
                    onChange={(e) =>
                      setForm({ ...form, cuisine: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Famous Dishes (comma separated)
                  </label>
                  <input
                    type="text"
                    value={form.famousDishes}
                    onChange={(e) =>
                      setForm({ ...form, famousDishes: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#7C2D12] mb-1.5">
                  Food Categories
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {FOOD_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleFormCategory(cat)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                        form.categories.includes(cat)
                          ? 'bg-[#F97316] text-white border-[#F97316]'
                          : 'bg-white text-[#57534E] border-stone-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Dietary Type
                  </label>
                  <select
                    value={form.dietaryType}
                    onChange={(e) =>
                      setForm({ ...form, dietaryType: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                  >
                    <option value="Vegetarian">Vegetarian</option>
                    <option value="Non-Vegetarian">Non-Vegetarian</option>
                    <option value="Both">Both</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Atmosphere
                  </label>
                  <select
                    value={form.atmosphere}
                    onChange={(e) =>
                      setForm({ ...form, atmosphere: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                  >
                    {ATMOSPHERE_OPTIONS.filter((a) => a !== 'Any').map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Cover Photography
                  </label>
                  <select
                    value={form.imageUrl}
                    onChange={(e) =>
                      setForm({ ...form, imageUrl: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                  >
                    {ASSET_IMAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={form.latitude}
                    onChange={(e) =>
                      setForm({ ...form, latitude: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={form.longitude}
                    onChange={(e) =>
                      setForm({ ...form, longitude: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Website (optional)
                  </label>
                  <input
                    type="url"
                    value={form.website}
                    onChange={(e) =>
                      setForm({ ...form, website: e.target.value })
                    }
                    placeholder="https://..."
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>

              {/* Verified & Spotlight Flags */}
              <div className="p-4 rounded-xl bg-[#FFF7ED] space-y-3">
                <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-[#7C2D12]">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.isVerified}
                      onChange={(e) =>
                        setForm({ ...form, isVerified: e.target.checked })
                      }
                      className="accent-[#F97316]"
                    />
                    Verified Venue
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.isFeatured}
                      onChange={(e) =>
                        setForm({ ...form, isFeatured: e.target.checked })
                      }
                      className="accent-[#F97316]"
                    />
                    Featured on Home
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.isTrending}
                      onChange={(e) =>
                        setForm({ ...form, isTrending: e.target.checked })
                      }
                      className="accent-[#F97316]"
                    />
                    Trending
                  </label>
                </div>

                {form.isVerified && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-[#57534E] mb-1">
                        Verified Rating (1.0 – 5.0)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        max="5"
                        value={form.rating}
                        onChange={(e) =>
                          setForm({ ...form, rating: e.target.value })
                        }
                        className="w-full h-9 px-3 rounded-lg border border-stone-300 bg-white text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#57534E] mb-1">
                        Verified Opening Hours
                      </label>
                      <input
                        type="text"
                        value={form.openingHours}
                        onChange={(e) =>
                          setForm({ ...form, openingHours: e.target.value })
                        }
                        placeholder="10:00 AM – 10:30 PM"
                        className="w-full h-9 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-semibold text-[#57534E]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Save Changes'
                      : 'Create Food Place'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
