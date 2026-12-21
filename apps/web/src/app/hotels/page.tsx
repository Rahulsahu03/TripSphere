'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Star,
  MapPin,
  SlidersHorizontal,
  Map as MapIcon,
  List,
  Check,
  ChevronRight,
  Building2,
} from 'lucide-react';
import { apiRequest, formatMoney, FALLBACK_HOTEL_IMAGE, getDefaultDates } from '@/lib/api';
import { SearchBar } from '@/components/SearchBar';

interface SearchResultItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  propertyType: string;
  starRating: number;
  guestRating: number;
  reviewCount: number;
  address: string;
  city: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  images: Array<{ url: string; caption?: string }>;
  amenities: Array<{ code: string; name: string }>;
  pricePerNight: number;
  totalPrice: number;
  nights: number;
  availableRoomsCount: number;
}

const AMENITY_OPTIONS = [
  { code: 'WIFI', label: 'Free Wi-Fi' },
  { code: 'POOL', label: 'Pool' },
  { code: 'SPA', label: 'Spa' },
  { code: 'GYM', label: 'Fitness Center' },
  { code: 'BREAKFAST', label: 'Breakfast' },
  { code: 'RESTAURANT', label: 'Restaurant' },
  { code: 'PARKING', label: 'Free Parking' },
  { code: 'BEACH_ACCESS', label: 'Beach Access' },
];

function HotelsSearchContent() {
  const searchParams = useSearchParams();
  const defaults = getDefaultDates();

  const destination = searchParams.get('destination') || '';
  const checkIn = searchParams.get('checkIn') || defaults.checkIn;
  const checkOut = searchParams.get('checkOut') || defaults.checkOut;
  const guests = Number(searchParams.get('guests') || 2);
  const rooms = Number(searchParams.get('rooms') || 1);

  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [sortBy, setSortBy] = useState('recommended');
  const [maxPrice, setMaxPrice] = useState(1000);
  const [starRating, setStarRating] = useState<number | undefined>(undefined);
  const [propertyType, setPropertyType] = useState('');
  const [minGuestRating, setMinGuestRating] = useState<number | undefined>(undefined);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [page, setPage] = useState(1);

  const queryString = new URLSearchParams({
    ...(destination ? { destination } : {}),
    checkIn,
    checkOut,
    guests: String(guests),
    rooms: String(rooms),
    maxPrice: String(maxPrice),
    ...(starRating ? { starRating: String(starRating) } : {}),
    ...(propertyType ? { propertyType } : {}),
    ...(minGuestRating ? { minGuestRating: String(minGuestRating) } : {}),
    ...(selectedAmenities.length > 0 ? { amenities: selectedAmenities.join(',') } : {}),
    sortBy,
    page: String(page),
    limit: '10',
  }).toString();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['hotels-search', queryString],
    queryFn: () => apiRequest<SearchResultItem[]>(`/properties/search?${queryString}`),
  });

  const results = data?.data ?? [];
  const pagination = data?.meta?.pagination;

  const toggleAmenity = (code: string) => {
    setPage(1);
    setSelectedAmenities((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const resetFilters = () => {
    setMaxPrice(1000);
    setStarRating(undefined);
    setPropertyType('');
    setMinGuestRating(undefined);
    setSelectedAmenities([]);
    setPage(1);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <SearchBar
        initialDestination={destination}
        initialCheckIn={checkIn}
        initialCheckOut={checkOut}
        initialGuests={guests}
        initialRooms={rooms}
        compact
      />

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* FILTER SIDEBAR */}
        <aside className="w-full lg:w-72 shrink-0 bg-white rounded-2xl p-5 shadow-card border border-slate-200 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-navy flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-ocean" /> Filters
            </h2>
            <button onClick={resetFilters} className="text-xs font-semibold text-ocean hover:underline">
              Reset all
            </button>
          </div>

          {/* Max Price */}
          <div>
            <div className="flex justify-between text-sm font-medium mb-2">
              <span>Max price / night</span>
              <span className="font-bold text-navy">{formatMoney(maxPrice)}</span>
            </div>
            <input
              type="range"
              min={80}
              max={1000}
              step={20}
              value={maxPrice}
              onChange={(e) => { setMaxPrice(Number(e.target.value)); setPage(1); }}
              className="w-full accent-ocean"
            />
          </div>

          {/* Star Rating */}
          <div>
            <p className="text-sm font-semibold text-navy mb-2">Star Rating</p>
            <div className="flex gap-2">
              {[3, 4, 5].map((s) => (
                <button
                  key={s}
                  onClick={() => { setStarRating(starRating === s ? undefined : s); setPage(1); }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    starRating === s
                      ? 'bg-navy text-white border-navy'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-ocean'
                  }`}
                >
                  {s}+ ★
                </button>
              ))}
            </div>
          </div>

          {/* Property Type */}
          <div>
            <p className="text-sm font-semibold text-navy mb-2">Property Type</p>
            <select
              value={propertyType}
              onChange={(e) => { setPropertyType(e.target.value); setPage(1); }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
            >
              <option value="">All types</option>
              <option value="HOTEL">Hotel</option>
              <option value="RESORT">Resort</option>
              <option value="BOUTIQUE">Boutique</option>
              <option value="VILLA">Villa</option>
              <option value="APARTMENT">Apartment</option>
              <option value="LODGE">Lodge</option>
            </select>
          </div>

          {/* Guest Rating */}
          <div>
            <p className="text-sm font-semibold text-navy mb-2">Minimum Guest Rating</p>
            <div className="flex gap-2">
              {[8, 8.5, 9].map((r) => (
                <button
                  key={r}
                  onClick={() => { setMinGuestRating(minGuestRating === r ? undefined : r); setPage(1); }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    minGuestRating === r
                      ? 'bg-ocean text-white border-ocean'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-ocean'
                  }`}
                >
                  {r}+
                </button>
              ))}
            </div>
          </div>

          {/* Amenities */}
          <div>
            <p className="text-sm font-semibold text-navy mb-2">Amenities</p>
            <div className="space-y-2">
              {AMENITY_OPTIONS.map((a) => {
                const active = selectedAmenities.includes(a.code);
                return (
                  <label key={a.code} className="flex items-center gap-2.5 cursor-pointer text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleAmenity(a.code)}
                      className="rounded border-slate-300 text-ocean focus:ring-ocean"
                    />
                    <span>{a.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </aside>

        {/* RESULTS AREA */}
        <div className="flex-1 min-w-0 space-y-5">
          <div className="bg-white rounded-2xl p-4 shadow-card border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-bold text-navy">
                {destination ? `Stays in "${destination}"` : 'All Available Stays'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {pagination?.total ?? results.length} properties found · {checkIn} to {checkOut} · {guests} guest(s), {rooms} room(s)
              </p>
            </div>
            <div className="flex items-center gap-3">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-navy"
              >
                <option value="recommended">Recommended</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="rating_desc">Guest Rating</option>
                <option value="stars_desc">Star Rating</option>
              </select>
              <div className="flex rounded-xl border border-slate-200 overflow-hidden bg-slate-50 p-0.5">
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-2 rounded-lg ${viewMode === 'list' ? 'bg-white shadow-sm text-ocean' : 'text-slate-500'}`}
                  aria-label="List view"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode('map')}
                  className={`p-2 rounded-lg ${viewMode === 'map' ? 'bg-white shadow-sm text-ocean' : 'text-slate-500'}`}
                  aria-label="Map view"
                >
                  <MapIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-52 rounded-2xl skeleton" />
              ))}
            </div>
          ) : isError ? (
            <div className="bg-white rounded-2xl p-10 text-center border border-red-200">
              <p className="font-semibold text-red-700">Unable to load properties right now.</p>
              <p className="text-sm text-slate-500 mt-1">Ensure the TripSphere API server is running on port 4000.</p>
            </div>
          ) : results.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
              <Building2 className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h3 className="font-bold text-lg text-navy">No matching stays found</h3>
              <p className="text-sm text-slate-500 mt-1">Try adjusting your filters, dates, or destination.</p>
              <button onClick={resetFilters} className="mt-4 px-5 py-2.5 rounded-xl bg-ocean text-white text-sm font-semibold">
                Clear Filters
              </button>
            </div>
          ) : viewMode === 'map' ? (
            <div className="bg-white rounded-2xl p-6 shadow-card border border-slate-200 space-y-4">
              <div className="rounded-xl bg-gradient-to-br from-navy/5 to-ocean/10 border border-ocean/20 p-6">
                <p className="text-sm font-semibold text-navy mb-1">Interactive Destination Coordinates (Sandbox Geocoder)</p>
                <p className="text-xs text-slate-600 mb-4">Showing geocoded locations for {results.length} matching properties.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {results.map((h) => (
                    <Link
                      key={h.id}
                      href={`/properties/${h.slug}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}&rooms=${rooms}`}
                      className="flex items-center justify-between bg-white rounded-xl p-3.5 shadow-sm border border-slate-200 hover:border-ocean transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-navy truncate">{h.name}</p>
                        <p className="text-xs text-slate-500 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-coral" /> {h.city} ({h.latitude?.toFixed(2)}, {h.longitude?.toFixed(2)})
                        </p>
                      </div>
                      <span className="font-bold text-sm text-ocean ml-3">{formatMoney(h.pricePerNight)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {results.map((h) => (
                <div
                  key={h.id}
                  className="bg-white rounded-2xl overflow-hidden shadow-card hover:shadow-hover border border-slate-200 transition-all flex flex-col sm:flex-row"
                >
                  <div className="sm:w-72 h-56 sm:h-auto relative shrink-0 overflow-hidden">
                    <img
                      src={h.images[0]?.url || FALLBACK_HOTEL_IMAGE}
                      alt={h.name}
                      onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_HOTEL_IMAGE; }}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 text-[11px] font-bold text-navy uppercase">
                      {h.propertyType}
                    </span>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-0.5 text-amber-400 mb-1">
                            {Array.from({ length: h.starRating }).map((_, i) => (
                              <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                            ))}
                          </div>
                          <h2 className="text-xl font-bold text-navy">{h.name}</h2>
                          <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                            <MapPin className="w-3.5 h-3.5 text-coral" /> {h.address}, {h.city}, {h.country}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="inline-block px-2.5 py-1 rounded-lg bg-navy text-white text-sm font-bold">
                            {h.guestRating.toFixed(1)}
                          </span>
                          <p className="text-[11px] text-slate-500 mt-1">{h.reviewCount} reviews</p>
                        </div>
                      </div>

                      <p className="text-sm text-slate-600 mt-3 line-clamp-2">{h.description}</p>

                      <div className="flex flex-wrap gap-2 mt-3">
                        {h.amenities.slice(0, 4).map((a) => (
                          <span key={a.code} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
                            <Check className="w-3 h-3 text-emerald-600" /> {a.name}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                      <div>
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                          {h.availableRoomsCount} room(s) left for your dates
                        </span>
                      </div>
                      <div className="flex items-end gap-4">
                        <div className="text-right">
                          <p className="text-xs text-slate-500">From</p>
                          <p className="text-2xl font-bold text-navy leading-none">
                            {formatMoney(h.pricePerNight)}
                            <span className="text-xs font-normal text-slate-500"> /night</span>
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            {formatMoney(h.totalPrice)} total ({h.nights} night{h.nights > 1 ? 's' : ''})
                          </p>
                        </div>
                        <Link
                          href={`/properties/${h.slug}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}&rooms=${rooms}`}
                          className="px-5 py-2.5 rounded-xl bg-coral hover:bg-coral-dark text-white font-semibold text-sm inline-flex items-center gap-1.5 transition-colors shrink-0"
                        >
                          View Property <ChevronRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {/* Pagination */}
              {pagination && pagination.totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-4">
                  <button
                    disabled={!pagination.hasPrev}
                    onClick={() => setPage((p) => p - 1)}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-slate-600 px-3">
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                  <button
                    disabled={!pagination.hasNext}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function HotelsPage() {
  return (
    <Suspense fallback={<div className="max-w-7xl mx-auto p-8"><div className="h-96 rounded-2xl skeleton" /></div>}>
      <HotelsSearchContent />
    </Suspense>
  );
}
