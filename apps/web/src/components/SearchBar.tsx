'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, MapPin, Calendar, Users, BedDouble } from 'lucide-react';
import { getDefaultDates } from '@/lib/api';

interface SearchBarProps {
  initialDestination?: string;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
  initialRooms?: number;
  compact?: boolean;
}

export function SearchBar({
  initialDestination = '',
  initialCheckIn,
  initialCheckOut,
  initialGuests = 2,
  initialRooms = 1,
  compact = false,
}: SearchBarProps) {
  const router = useRouter();
  const defaults = getDefaultDates();

  const [destination, setDestination] = useState(initialDestination);
  const [checkIn, setCheckIn] = useState(initialCheckIn || defaults.checkIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut || defaults.checkOut);
  const [guests, setGuests] = useState(initialGuests);
  const [rooms, setRooms] = useState(initialRooms);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (destination.trim()) params.set('destination', destination.trim());
    if (checkIn) params.set('checkIn', checkIn);
    if (checkOut) params.set('checkOut', checkOut);
    params.set('guests', String(guests));
    params.set('rooms', String(rooms));
    router.push(`/hotels?${params.toString()}`);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`bg-white rounded-2xl shadow-soft border border-slate-200/80 ${
        compact ? 'p-3' : 'p-4 sm:p-5'
      }`}
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-4">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
            Destination
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-ocean absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="City, country, or hotel name"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean focus:outline-none text-sm text-navy font-medium"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
            Check-in
          </label>
          <div className="relative">
            <Calendar className="w-4 h-4 text-ocean absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={checkIn}
              onChange={(e) => setCheckIn(e.target.value)}
              required
              className="w-full pl-9 pr-2 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean focus:outline-none text-sm text-navy font-medium"
            />
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
            Check-out
          </label>
          <div className="relative">
            <Calendar className="w-4 h-4 text-ocean absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={checkOut}
              min={checkIn}
              onChange={(e) => setCheckOut(e.target.value)}
              required
              className="w-full pl-9 pr-2 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean focus:outline-none text-sm text-navy font-medium"
            />
          </div>
        </div>

        <div className="md:col-span-2 grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Guests
            </label>
            <div className="relative">
              <Users className="w-3.5 h-3.5 text-ocean absolute left-2.5 top-1/2 -translate-y-1/2" />
              <select
                value={guests}
                onChange={(e) => setGuests(Number(e.target.value))}
                className="w-full pl-8 pr-2 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean text-sm text-navy font-medium"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Rooms
            </label>
            <div className="relative">
              <BedDouble className="w-3.5 h-3.5 text-ocean absolute left-2.5 top-1/2 -translate-y-1/2" />
              <select
                value={rooms}
                onChange={(e) => setRooms(Number(e.target.value))}
                className="w-full pl-8 pr-2 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean text-sm text-navy font-medium"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-xl bg-coral hover:bg-coral-dark text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98]"
          >
            <Search className="w-4 h-4" />
            Search Hotels
          </button>
        </div>
      </div>
    </form>
  );
}
