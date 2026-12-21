'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Star,
  MapPin,
  ShieldCheck,
  Clock,
  Sparkles,
  Tag,
  ArrowRight,
  CheckCircle2,
  Mail,
} from 'lucide-react';
import { apiRequest, formatMoney, FALLBACK_HOTEL_IMAGE } from '@/lib/api';
import { SearchBar } from '@/components/SearchBar';
import { useAuth } from '@/components/Providers';

interface PropertyCard {
  id: string;
  slug: string;
  name: string;
  city: string;
  country: string;
  propertyType: string;
  starRating: number;
  guestRating: number;
  reviewCount: number;
  pricePerNight: number;
  isFeatured: boolean;
  isTrending: boolean;
  images: Array<{ url: string; caption?: string }>;
}

interface DestinationItem {
  city: string;
  country: string;
  propertyCount: number;
  avgRating: number;
  imageUrl: string;
}

const TESTIMONIALS = [
  {
    name: 'Elena Rostova',
    role: 'Frequent Business Traveler',
    quote: 'The live room-hold countdown gave me total peace of mind during peak Paris fashion week. Transparent taxes and instant itinerary sync.',
    rating: 5,
  },
  {
    name: 'Marcus Vance',
    role: 'Luxury Hospitality Guest',
    quote: 'Found a stunning caldera suite in Santorini in under two minutes. Cancelling an earlier booking refunded accurately according to policy.',
    rating: 5,
  },
  {
    name: 'Sofia Takahashi',
    role: 'Design & Travel Writer',
    quote: 'TripSphere feels like a curated editorial experience rather than a cluttered booking site. Every photo and rate plan is crystal clear.',
    rating: 5,
  },
];

export default function HomePage() {
  const { notify } = useAuth();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const { data: propertiesData, isLoading: propsLoading } = useQuery({
    queryKey: ['home-properties'],
    queryFn: async () => (await apiRequest<PropertyCard[]>('/properties?limit=10')).data,
  });

  const { data: destinationsData } = useQuery({
    queryKey: ['home-destinations'],
    queryFn: async () => (await apiRequest<DestinationItem[]>('/properties/destinations')).data,
  });

  const properties = propertiesData ?? [];
  const featured = properties.filter((p) => p.isFeatured).slice(0, 4);
  const trending = properties.filter((p) => p.isTrending).slice(0, 4);
  const budgetFriendly = [...properties].sort((a, b) => a.pricePerNight - b.pricePerNight).slice(0, 3);
  const destinations = (destinationsData ?? []).slice(0, 6);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      await apiRequest('/newsletter/subscribe', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setSubscribed(true);
      setEmail('');
      notify('Subscribed to TripSphere travel deals!', 'success');
    } catch {
      notify('Please enter a valid email address.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-20">
      {/* HERO SECTION */}
      <section className="relative bg-navy text-white">
        <div
          className="relative h-[520px] sm:h-[560px] flex items-center bg-cover bg-center"
          style={{
            backgroundImage:
              'url(https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=1800&q=85)',
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-b from-navy/75 via-navy/55 to-navy/90" />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full -mt-10">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-sm text-xs font-semibold tracking-wide uppercase mb-5 border border-white/20">
              <Sparkles className="w-3.5 h-3.5 text-coral" /> Curated Luxury & Boutique Stays Worldwide
            </span>
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-tight max-w-3xl">
              Find Your Perfect Stay
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
              Search verified properties with real-time room inventory locking, transparent Decimal-precision pricing, and effortless itinerary management.
            </p>
          </div>
        </div>

        {/* Floating Search Panel */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-20 -mt-20 sm:-mt-16 pb-4">
          <SearchBar />
        </div>
      </section>

      {/* POPULAR DESTINATIONS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-navy">Popular Destinations</h2>
            <p className="text-slate-600 mt-1 text-sm sm:text-base">
              Handpicked cities with top-rated inventory and flexible booking policies.
            </p>
          </div>
          <Link href="/hotels" className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-ocean hover:text-navy">
            View all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {destinations.map((dest) => (
            <Link
              key={dest.city}
              href={`/hotels?destination=${encodeURIComponent(dest.city)}`}
              className="group relative h-52 rounded-2xl overflow-hidden shadow-card hover:shadow-hover transition-all"
            >
              <img
                src={dest.imageUrl}
                alt={dest.city}
                onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_HOTEL_IMAGE; }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy/85 via-navy/20 to-transparent" />
              <div className="absolute bottom-3.5 left-3.5 right-3.5 text-white">
                <p className="font-bold text-base leading-tight">{dest.city}</p>
                <p className="text-xs text-slate-200 mt-0.5">
                  {dest.country} · {dest.avgRating} ★
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* FEATURED HOTELS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-navy">Featured Hotels & Resorts</h2>
            <p className="text-slate-600 mt-1 text-sm sm:text-base">
              Exceptional properties loved for design, hospitality, and location.
            </p>
          </div>
          <Link href="/hotels?sortBy=rating_desc" className="text-sm font-semibold text-ocean hover:text-navy inline-flex items-center gap-1">
            Explore all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {propsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-80 rounded-2xl skeleton" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featured.map((p) => (
              <PropertyMiniCard key={p.id} property={p} />
            ))}
          </div>
        )}
      </section>

      {/* TRAVEL DEALS BANNER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-navy via-navy-light to-ocean p-8 sm:p-12 text-white shadow-soft flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-coral text-white text-xs font-bold uppercase tracking-wider">
              <Tag className="w-3.5 h-3.5" /> Exclusive Member Deals
            </span>
            <h2 className="text-3xl font-bold tracking-tight">Save up to 20% on your next escape</h2>
            <p className="text-slate-200 text-sm sm:text-base leading-relaxed">
              Apply promo codes <code className="px-2 py-0.5 rounded bg-white/15 font-mono text-white">WELCOME10</code>,{' '}
              <code className="px-2 py-0.5 rounded bg-white/15 font-mono text-white">SUMMER15</code>, or{' '}
              <code className="px-2 py-0.5 rounded bg-white/15 font-mono text-white">LONGSTAY20</code> directly at checkout.
            </p>
          </div>
          <Link
            href="/hotels"
            className="px-6 py-3.5 rounded-xl bg-coral hover:bg-coral-dark text-white font-semibold text-sm shadow-md transition-colors shrink-0 inline-flex items-center gap-2"
          >
            Browse Eligible Stays <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* TRENDING STAYS & BUDGET PICKS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-3 gap-10">
        <div className="lg:col-span-2">
          <h2 className="text-2xl font-bold text-navy mb-2">Trending Stays</h2>
          <p className="text-slate-600 text-sm mb-6">Most booked destinations this season.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {trending.slice(0, 2).map((p) => (
              <PropertyMiniCard key={p.id} property={p} />
            ))}
          </div>
        </div>
        <div>
          <h2 className="text-2xl font-bold text-navy mb-2">Budget-Friendly Picks</h2>
          <p className="text-slate-600 text-sm mb-6">High guest ratings at smart nightly rates.</p>
          <div className="space-y-4">
            {budgetFriendly.map((p) => (
              <Link
                key={p.id}
                href={`/properties/${p.slug}`}
                className="flex items-center gap-4 bg-white rounded-2xl p-3 shadow-card hover:shadow-hover border border-slate-100 transition-all"
              >
                <img
                  src={p.images[0]?.url || FALLBACK_HOTEL_IMAGE}
                  alt={p.name}
                  className="w-20 h-20 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-navy truncate">{p.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{p.city}, {p.country}</p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-navy text-white">{p.guestRating}</span>
                    <span className="text-sm font-bold text-ocean">{formatMoney(p.pricePerNight)}<span className="text-xs font-normal text-slate-500">/night</span></span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* WHY CHOOSE TRIPSPHERE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-navy">Why Choose TripSphere</h2>
          <p className="text-slate-600 mt-2 text-sm sm:text-base">
            Engineered from the database up to prevent double bookings and guarantee transparent pricing.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: ShieldCheck,
              title: 'Zero Overbooking Guarantee',
              desc: 'PostgreSQL row-level locking ensures your room is atomically held the moment you select it.',
            },
            {
              icon: Clock,
              title: 'Smart Hold Countdown',
              desc: 'Your room stays reserved for 15 minutes during checkout. Expired or failed payments auto-release inventory.',
            },
            {
              icon: CheckCircle2,
              title: 'Exact Decimal Pricing',
              desc: 'Every seasonal multiplier, weekend rate, promo code, and tax line is calculated cleanly in Python Decimal.',
            },
          ].map((item) => (
            <div key={item.title} className="bg-white rounded-2xl p-6 shadow-card border border-slate-100">
              <div className="w-11 h-11 rounded-xl bg-ocean/10 text-ocean flex items-center justify-center mb-4">
                <item.icon className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-lg text-navy">{item.title}</h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl sm:text-3xl font-bold text-navy mb-8 text-center">Loved by Travelers</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TESTIMONIALS.map((t) => (
            <div key={t.name} className="bg-white rounded-2xl p-6 shadow-card border border-slate-100 flex flex-col">
              <div className="flex gap-1 text-amber-400 mb-4">
                {Array.from({ length: t.rating }).map((_, i) => (
                  <Star key={i} className="w-4 h-4 fill-amber-400" />
                ))}
              </div>
              <p className="text-sm text-slate-700 leading-relaxed flex-1">&ldquo;{t.quote}&rdquo;</p>
              <div className="mt-5 pt-4 border-t border-slate-100">
                <p className="font-semibold text-sm text-navy">{t.name}</p>
                <p className="text-xs text-slate-500">{t.role}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* NEWSLETTER */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-soft border border-slate-200 text-center">
          <div className="w-12 h-12 rounded-2xl bg-coral/10 text-coral flex items-center justify-center mx-auto mb-4">
            <Mail className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-navy">Get exclusive hotel deals in your inbox</h2>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
            Subscribe for seasonal rates, destination inspiration, and early access to boutique escapes.
          </p>
          {subscribed ? (
            <div className="mt-6 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-50 text-emerald-700 font-medium text-sm">
              <CheckCircle2 className="w-5 h-5" /> You&apos;re subscribed! Watch for curated deals.
            </div>
          ) : (
            <form onSubmit={handleSubscribe} className="mt-6 flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean focus:outline-none text-sm"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 rounded-xl bg-navy hover:bg-navy-light text-white font-semibold text-sm transition-colors disabled:opacity-60"
              >
                {submitting ? 'Subscribing...' : 'Subscribe'}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}

function PropertyMiniCard({ property }: { property: PropertyCard }) {
  return (
    <Link
      href={`/properties/${property.slug}`}
      className="group bg-white rounded-2xl overflow-hidden shadow-card hover:shadow-hover border border-slate-100 transition-all flex flex-col"
    >
      <div className="relative h-52 overflow-hidden">
        <img
          src={property.images[0]?.url || FALLBACK_HOTEL_IMAGE}
          alt={property.name}
          onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_HOTEL_IMAGE; }}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm text-[11px] font-bold text-navy uppercase tracking-wide">
          {property.propertyType}
        </span>
        <span className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-navy text-white text-xs font-bold">
          {property.guestRating.toFixed(1)}
        </span>
      </div>
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-center gap-0.5 text-amber-400 mb-1">
          {Array.from({ length: property.starRating }).map((_, i) => (
            <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
          ))}
        </div>
        <h3 className="font-bold text-navy text-base group-hover:text-ocean transition-colors line-clamp-1">
          {property.name}
        </h3>
        <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
          <MapPin className="w-3.5 h-3.5 text-coral" /> {property.city}, {property.country}
        </p>
        <div className="mt-auto pt-4 flex items-end justify-between border-t border-slate-100">
          <span className="text-xs text-slate-500">{property.reviewCount} reviews</span>
          <div className="text-right">
            <span className="text-lg font-bold text-navy">{formatMoney(property.pricePerNight)}</span>
            <span className="text-xs text-slate-500"> /night</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
