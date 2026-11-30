import React, { useEffect, useState } from 'react';
import { CheckCircle2, Heart, Mail, MapPin, Send } from 'lucide-react';
import { FoodPlaceCard } from '../components/FoodPlaceCard.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import { DELHI_LOCALITIES, type FoodPlace } from '../types.ts';

export function FavoritesPage({
  onSelectPlace,
  onExplore,
}: {
  onSelectPlace: (slug: string) => void;
  onExplore: () => void;
}) {
  const { firebaseUser, getToken, signInWithGoogle, favoriteIds } = useAuth();
  const [places, setPlaces] = useState<FoodPlace[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!firebaseUser) {
        setPlaces([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const token = await getToken();
        if (!token) return;
        const res = await api.getFavorites(token);
        if (active) setPlaces(res.favorites || []);
      } catch (err) {
        console.error('Failed to load favorites:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [firebaseUser, getToken, favoriteIds.length]);

  if (!firebaseUser) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <Heart className="w-10 h-10 text-[#F97316] mx-auto mb-3" />
        <h1 className="font-display text-3xl font-bold text-[#292524]">
          Save Your Favourite Delhi Food Spots
        </h1>
        <p className="text-sm text-[#57534E] mt-2">
          Sign in with Google to bookmark street food corners, heritage
          kitchens, and multi-stop food trails across devices.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="mt-6 px-6 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <p className="text-xs font-semibold text-[#EA580C]">Your Shortlist</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#292524] mt-1">
          Saved Delhi Food Places
        </h1>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-80 rounded-xl bg-stone-200/70 animate-pulse"
            />
          ))}
        </div>
      ) : places.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center">
          <h2 className="font-display text-xl font-bold text-[#292524]">
            No saved places yet
          </h2>
          <p className="text-sm text-[#57534E] mt-2">
            Tap the heart icon on any food place to build your personal Delhi
            eating list.
          </p>
          <button
            type="button"
            onClick={onExplore}
            className="mt-5 px-5 py-2.5 rounded-lg bg-[#F97316] text-white text-sm font-semibold"
          >
            Discover Food Places
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {places.map((place) => (
            <FoodPlaceCard
              key={place.id}
              place={place}
              onViewDetails={onSelectPlace}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function AboutPage({ onStartDiscover }: { onStartDiscover: () => void }) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div>
        <p className="text-xs font-semibold text-[#EA580C]">Our Story</p>
        <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#292524] mt-2 leading-tight">
          Built to Help You Eat Like a Delhi Local—On Any Budget.
        </h1>
        <p className="text-base text-[#57534E] mt-4 leading-relaxed">
          From ₹150 plate-fuls of sizzling aloo tikki in Kamla Nagar to saffron
          jalebis in Chandni Chowk, charcoal kebabs around Jama Masjid, and
          unhurried pour-over coffees in Saket, Delhi&apos;s culinary map is
          vast and joyful. Flavor Fiesta matches your exact budget, locality,
          dietary choices, and cravings so you spend less time scrolling and
          more time eating well.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-stone-200/80">
        <div className="bg-white rounded-xl border border-stone-200/80 p-5">
          <h2 className="font-display text-lg font-bold text-[#7C2D12]">
            01. Budget-First Discovery
          </h2>
          <p className="text-sm text-[#57534E] mt-2 leading-relaxed">
            Every recommendation calculates per-person spend and group totals so
            college outings, solo walks, and family dinners stay predictable.
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200/80 p-5">
          <h2 className="font-display text-lg font-bold text-[#7C2D12]">
            02. Transparent Data Integrity
          </h2>
          <p className="text-sm text-[#57534E] mt-2 leading-relaxed">
            We never fabricate restaurant ratings or opening hours. Seeded
            neighbourhood showcases are clearly labelled as Demo Listings, while
            administrators can add verified venues directly in the database.
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200/80 p-5">
          <h2 className="font-display text-lg font-bold text-[#7C2D12]">
            03. Multi-Stop Trails & Maps
          </h2>
          <p className="text-sm text-[#57534E] mt-2 leading-relaxed">
            Chain starters, mains, and desserts into a neighbourhood food walk
            with live Google Maps pins and turn-by-turn directions.
          </p>
        </div>
      </div>

      <div className="bg-[#7C2D12] text-white rounded-2xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div>
          <h2 className="font-display text-2xl font-bold">
            Ready for your next Delhi food adventure?
          </h2>
          <p className="text-sm text-orange-100 mt-1">
            Tell us your locality and per-person budget to get started.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartDiscover}
          className="px-6 py-3 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
        >
          Find Food Places
        </button>
      </div>
    </div>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('Suggest a Verified Delhi Food Place');
  const [suggestedLocality, setSuggestedLocality] = useState('Kamla Nagar');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.submitContact({
        name,
        email,
        subject,
        suggestedLocality,
        message,
      });
      setSubmitted(true);
      setName('');
      setEmail('');
      setMessage('');
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to send your message.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-5">
          <p className="text-xs font-semibold text-[#EA580C]">Get in Touch</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#292524]">
            Contact Flavor Fiesta
          </h1>
          <p className="text-sm text-[#57534E] leading-relaxed">
            Know a verified Delhi food gem that deserves a spot on Flavor
            Fiesta, or want to share feedback on a neighbourhood guide? Send us
            a note and our team will review it in the Admin Dashboard.
          </p>

          <div className="space-y-3 pt-4 border-t border-stone-200/80 text-sm text-[#57534E]">
            <div className="flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-[#F97316]" />
              <span>Covering 12 iconic food districts across New Delhi</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#F97316]" />
              <span>Editorial & Curation Desk · Flavor Fiesta Delhi</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          {submitted ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
              <h2 className="font-display text-2xl font-bold text-[#292524]">
                Message Received
              </h2>
              <p className="text-sm text-[#57534E] mt-2">
                Thank you for contributing to Flavor Fiesta. Your submission has
                been stored for review by our team.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="mt-5 px-5 py-2.5 rounded-lg bg-[#7C2D12] text-white text-sm font-semibold"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="bg-white rounded-2xl border border-stone-200/90 p-6 sm:p-8 space-y-4 shadow-sm"
            >
              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="contact-name"
                    className="block text-xs font-semibold text-[#7C2D12] mb-1.5"
                  >
                    Your Name *
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full h-11 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="contact-email"
                    className="block text-xs font-semibold text-[#7C2D12] mb-1.5"
                  >
                    Email Address *
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="contact-subject"
                    className="block text-xs font-semibold text-[#7C2D12] mb-1.5"
                  >
                    Topic *
                  </label>
                  <input
                    id="contact-subject"
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="contact-locality"
                    className="block text-xs font-semibold text-[#7C2D12] mb-1.5"
                  >
                    Delhi Locality
                  </label>
                  <select
                    id="contact-locality"
                    value={suggestedLocality}
                    onChange={(e) => setSuggestedLocality(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-stone-300 bg-white text-sm"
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
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-semibold text-[#7C2D12] mb-1.5"
                >
                  Message or Spot Details *
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share the spot name, famous dishes, estimated price per person, or your question..."
                  className="w-full p-3 rounded-lg border border-stone-300 text-sm resize-y"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Sending...' : 'Submit Message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
