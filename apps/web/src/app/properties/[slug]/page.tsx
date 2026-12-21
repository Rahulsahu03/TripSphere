'use client';

import React, { useState, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Star,
  MapPin,
  Clock,
  ShieldCheck,
  Users,
  Maximize2,
  BedDouble,
  Coffee,
  Check,
  ArrowLeft,
} from 'lucide-react';
import Link from 'next/link';
import { apiRequest, formatMoneyExact, FALLBACK_HOTEL_IMAGE, getDefaultDates } from '@/lib/api';
import { useAuth } from '@/components/Providers';

interface RatePlan {
  id: string;
  name: string;
  code: string;
  description: string;
  includesBreakfast: boolean;
  isRefundable: boolean;
  adjustedNightlyPrice: number;
}

interface RoomType {
  id: string;
  name: string;
  description: string;
  bedConfiguration: string;
  sizeSqm: number;
  maxOccupancy: number;
  basePrice: number;
  currency: string;
  amenities: string[];
  images: string[];
  availableRooms: number;
  isAvailable: boolean;
  ratePlans: RatePlan[];
}

interface PropertyDetail {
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
  checkInTime: string;
  checkOutTime: string;
  images: Array<{ url: string; caption?: string }>;
  amenities: Array<{ code: string; name: string }>;
  cancellationPolicy?: { name: string; description: string };
  roomTypes: RoomType[];
  nights: number;
}

function PropertyDetailContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, notify } = useAuth();
  const defaults = getDefaultDates();

  const slug = String(params.slug);
  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') || defaults.checkIn);
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || defaults.checkOut);
  const [guests, setGuests] = useState(Number(searchParams.get('guests') || 2));
  const [rooms, setRooms] = useState(Number(searchParams.get('rooms') || 1));
  const [selectedImage, setSelectedImage] = useState(0);
  const [holdingRoomId, setHoldingRoomId] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['property-detail', slug, checkIn, checkOut, rooms],
    queryFn: async () =>
      (
        await apiRequest<PropertyDetail>(
          `/properties/${slug}?checkIn=${checkIn}&checkOut=${checkOut}&rooms=${rooms}`
        )
      ).data,
  });

  const handleSelectRoom = async (roomTypeId: string, ratePlanId: string) => {
    if (!user) {
      notify('Please sign in to hold a room and complete checkout.', 'info');
      router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }

    setHoldingRoomId(`${roomTypeId}-${ratePlanId}`);
    try {
      const { data: holdResp } = await apiRequest<{ hold: { id: string } }>('/bookings/hold', {
        method: 'POST',
        body: JSON.stringify({
          roomTypeId,
          ratePlanId,
          checkIn,
          checkOut,
          roomsCount: rooms,
          adultsCount: guests,
          childrenCount: 0,
        }),
      });
      notify('Room held atomically for 15 minutes!', 'success');
      router.push(`/checkout?holdId=${holdResp.hold.id}`);
    } catch (err) {
      notify((err as Error).message || 'Could not hold this room.', 'error');
    } finally {
      setHoldingRoomId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="h-96 rounded-3xl skeleton" />
        <div className="h-40 rounded-2xl skeleton" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-navy">Property not found</h1>
        <Link href="/hotels" className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-ocean text-white text-sm font-semibold">
          Back to Search
        </Link>
      </div>
    );
  }

  const gallery = data.images.length > 0 ? data.images : [{ url: FALLBACK_HOTEL_IMAGE, caption: data.name }];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <Link href="/hotels" className="inline-flex items-center gap-1.5 text-sm font-medium text-ocean hover:text-navy">
        <ArrowLeft className="w-4 h-4" /> Back to hotel results
      </Link>

      {/* TITLE & RATING */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full bg-ocean/10 text-ocean text-xs font-bold uppercase">
              {data.propertyType}
            </span>
            <div className="flex items-center gap-0.5 text-amber-400">
              {Array.from({ length: data.starRating }).map((_, i) => (
                <Star key={i} className="w-4 h-4 fill-amber-400" />
              ))}
            </div>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-navy">{data.name}</h1>
          <p className="text-sm text-slate-600 flex items-center gap-1.5 mt-1.5">
            <MapPin className="w-4 h-4 text-coral" /> {data.address}, {data.city}, {data.country}
          </p>
        </div>
        <div className="flex items-center gap-3 bg-white px-4 py-3 rounded-2xl shadow-card border border-slate-200">
          <div className="text-right">
            <p className="text-sm font-bold text-navy">{data.guestRating >= 9 ? 'Exceptional' : 'Excellent'}</p>
            <p className="text-xs text-slate-500">{data.reviewCount} verified reviews</p>
          </div>
          <span className="px-3 py-2 rounded-xl bg-navy text-white text-lg font-extrabold">
            {data.guestRating.toFixed(1)}
          </span>
        </div>
      </div>

      {/* IMAGE GALLERY */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
        <div className="lg:col-span-3 h-[380px] sm:h-[440px] rounded-3xl overflow-hidden shadow-card">
          <img
            src={gallery[selectedImage]?.url || FALLBACK_HOTEL_IMAGE}
            alt={data.name}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="grid grid-cols-3 lg:grid-cols-1 gap-3">
          {gallery.slice(0, 3).map((img, i) => (
            <button
              key={i}
              onClick={() => setSelectedImage(i)}
              className={`h-24 lg:h-[140px] rounded-2xl overflow-hidden border-2 transition-all ${
                selectedImage === i ? 'border-coral' : 'border-transparent opacity-80 hover:opacity-100'
              }`}
            >
              <img src={img.url} alt={img.caption || data.name} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      </div>

      {/* DESCRIPTION & POLICIES */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-card border border-slate-200 space-y-5">
          <h2 className="text-xl font-bold text-navy">About This Property</h2>
          <p className="text-sm sm:text-base text-slate-700 leading-relaxed">{data.description}</p>
          <div>
            <h3 className="font-bold text-navy mb-3 text-sm uppercase tracking-wider">Key Amenities</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {data.amenities.map((a) => (
                <div key={a.code} className="flex items-center gap-2 text-sm text-slate-700 bg-slate-50 px-3 py-2 rounded-xl">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{a.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-card border border-slate-200 space-y-4">
          <h2 className="text-lg font-bold text-navy">Stay Policies</h2>
          <div className="flex items-center justify-between text-sm py-2 border-b border-slate-100">
            <span className="flex items-center gap-2 text-slate-600"><Clock className="w-4 h-4 text-ocean" /> Check-in</span>
            <span className="font-bold text-navy">From {data.checkInTime}</span>
          </div>
          <div className="flex items-center justify-between text-sm py-2 border-b border-slate-100">
            <span className="flex items-center gap-2 text-slate-600"><Clock className="w-4 h-4 text-ocean" /> Check-out</span>
            <span className="font-bold text-navy">Until {data.checkOutTime}</span>
          </div>
          {data.cancellationPolicy && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> {data.cancellationPolicy.name}
              </p>
              <p>{data.cancellationPolicy.description}</p>
            </div>
          )}
        </div>
      </div>

      {/* DATE SELECTOR */}
      <div className="bg-navy text-white rounded-2xl p-5 flex flex-col md:flex-row items-stretch md:items-end justify-between gap-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
          <div>
            <label className="text-[11px] uppercase tracking-wider text-slate-300 font-bold">Check-in</label>
            <input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-sm" />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-wider text-slate-300 font-bold">Check-out</label>
            <input type="date" value={checkOut} min={checkIn} onChange={(e) => setCheckOut(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-sm" />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-wider text-slate-300 font-bold">Guests</label>
            <select value={guests} onChange={(e) => setGuests(Number(e.target.value))} className="w-full mt-1 px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-sm">
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n} className="text-navy">{n} Guest(s)</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-wider text-slate-300 font-bold">Rooms</label>
            <select value={rooms} onChange={(e) => setRooms(Number(e.target.value))} className="w-full mt-1 px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-sm">
              {[1, 2, 3, 4].map((n) => <option key={n} value={n} className="text-navy">{n} Room(s)</option>)}
            </select>
          </div>
        </div>
        <div className="text-sm text-slate-200 md:text-right">
          Showing live availability for <strong className="text-white">{data.nights} night{data.nights > 1 ? 's' : ''}</strong>
        </div>
      </div>

      {/* AVAILABLE ROOMS & RATE PLANS */}
      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-navy">Available Rooms & Rate Plans</h2>
        {data.roomTypes.map((room) => (
          <div key={room.id} className="bg-white rounded-2xl overflow-hidden shadow-card border border-slate-200">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-4 h-60 lg:h-auto relative">
                <img
                  src={room.images[0] || FALLBACK_HOTEL_IMAGE}
                  alt={room.name}
                  className="w-full h-full object-cover"
                />
                <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-xs font-bold ${room.isAvailable ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>
                  {room.isAvailable ? `${room.availableRooms} left` : 'Sold out'}
                </span>
              </div>

              <div className="lg:col-span-8 p-5 space-y-4">
                <div>
                  <h3 className="text-xl font-bold text-navy">{room.name}</h3>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-600 mt-2">
                    <span className="flex items-center gap-1"><BedDouble className="w-4 h-4 text-ocean" /> {room.bedConfiguration}</span>
                    <span className="flex items-center gap-1"><Maximize2 className="w-4 h-4 text-ocean" /> {room.sizeSqm} sqm</span>
                    <span className="flex items-center gap-1"><Users className="w-4 h-4 text-ocean" /> Up to {room.maxOccupancy} guests</span>
                  </div>
                  <p className="text-sm text-slate-600 mt-2">{room.description}</p>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {room.ratePlans.map((rp) => {
                    const isHolding = holdingRoomId === `${room.id}-${rp.id}`;
                    return (
                      <div key={rp.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 transition-colors">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-navy text-sm">{rp.name}</p>
                            {rp.includesBreakfast && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                                <Coffee className="w-3 h-3" /> Breakfast included
                              </span>
                            )}
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${rp.isRefundable ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                              {rp.isRefundable ? 'Free cancellation' : 'Non-refundable'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">{rp.description}</p>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <div className="text-right">
                            <p className="text-lg font-extrabold text-navy">{formatMoneyExact(rp.adjustedNightlyPrice)}</p>
                            <p className="text-[11px] text-slate-500">per night · excl. tax</p>
                          </div>
                          <button
                            disabled={!room.isAvailable || isHolding}
                            onClick={() => handleSelectRoom(room.id, rp.id)}
                            className="px-4 py-2.5 rounded-xl bg-coral hover:bg-coral-dark disabled:bg-slate-300 text-white text-sm font-semibold transition-colors"
                          >
                            {isHolding ? 'Holding...' : 'Book Now'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PropertyDetailPage() {
  return (
    <Suspense fallback={<div className="max-w-7xl mx-auto p-8"><div className="h-96 rounded-2xl skeleton" /></div>}>
      <PropertyDetailContent />
    </Suspense>
  );
}
