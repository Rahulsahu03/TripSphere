'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  Calendar,
  MapPin,
  Bell,
  XCircle,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import { apiRequest, formatMoneyExact, FALLBACK_HOTEL_IMAGE } from '@/lib/api';
import { useAuth } from '@/components/Providers';

interface BookingItem {
  id: string;
  bookingReference: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  totalMinor: number;
  currency: string;
  property: {
    name: string;
    city: string;
    country: string;
    address: string;
    images: Array<{ url: string }>;
  };
  roomType: { name: string; bedConfiguration: string };
  ratePlan: { name: string; includesBreakfast: boolean; isRefundable: boolean };
  refunds: Array<{ id: string; status: string; amountMinor: number; penaltyMinor: number }>;
  itinerary?: { id: string; title: string };
}

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

const STATUS_STYLE: Record<string, string> = {
  CONFIRMED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-red-100 text-red-800',
  PENDING_PAYMENT: 'bg-amber-100 text-amber-800',
  PAYMENT_FAILED: 'bg-rose-100 text-rose-800',
  CHECKED_IN: 'bg-blue-100 text-blue-800',
  CHECKED_OUT: 'bg-slate-200 text-slate-700',
};

export default function TripsPortalPage() {
  const { user, loading, notify } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'bookings' | 'notifications'>('bookings');
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const { data: bookingsData, isLoading: bookingsLoading } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: async () => (await apiRequest<BookingItem[]>('/bookings')).data,
    enabled: Boolean(user),
  });

  const { data: notifData } = useQuery({
    queryKey: ['my-notifications'],
    queryFn: async () => (await apiRequest<{ items: NotificationItem[]; unreadCount: number }>('/notifications')).data,
    enabled: Boolean(user),
  });

  const handleCancel = async (bookingId: string, ref: string) => {
    if (!window.confirm(`Cancel reservation ${ref}? Refunds follow the rate plan cancellation policy.`)) return;
    setCancellingId(bookingId);
    try {
      const { data } = await apiRequest<{ refundAmountMinor: number }>(`/bookings/${bookingId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled via Traveler Portal' }),
      });
      notify(`Booking ${ref} cancelled. Refund: ${formatMoneyExact(data.refundAmountMinor / 100)}`, 'success');
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
    } catch (err) {
      notify((err as Error).message || 'Cancellation failed.', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const handleReadAll = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
  };

  if (loading) return <div className="max-w-6xl mx-auto p-8"><div className="h-64 rounded-2xl skeleton" /></div>;

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Briefcase className="w-12 h-12 text-ocean mx-auto" />
        <h1 className="text-2xl font-bold text-navy">Sign in to view your trips</h1>
        <p className="text-sm text-slate-600">Access your reservations, itineraries, refund statuses, and notifications.</p>
        <Link href="/login?next=/trips" className="inline-block px-6 py-3 rounded-xl bg-coral text-white font-semibold text-sm">
          Sign In
        </Link>
      </div>
    );
  }

  const bookings = bookingsData ?? [];
  const notifications = notifData?.items ?? [];
  const unread = notifData?.unreadCount ?? 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-navy">My Trips & Profile</h1>
          <p className="text-sm text-slate-600 mt-1">
            Signed in as <strong>{user.firstName} {user.lastName}</strong> ({user.email})
          </p>
        </div>
        <div className="flex gap-2 bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
          <button
            onClick={() => setTab('bookings')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${tab === 'bookings' ? 'bg-navy text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Bookings ({bookings.length})
          </button>
          <button
            onClick={() => setTab('notifications')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition-colors ${tab === 'notifications' ? 'bg-navy text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            <Bell className="w-4 h-4" /> Alerts {unread > 0 && <span className="px-1.5 py-0.5 rounded-full bg-coral text-white text-[10px]">{unread}</span>}
          </button>
        </div>
      </div>

      {tab === 'bookings' ? (
        bookingsLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => <div key={i} className="h-44 rounded-2xl skeleton" />)}
          </div>
        ) : bookings.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 space-y-3">
            <Briefcase className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="font-bold text-lg text-navy">No trips booked yet</h3>
            <p className="text-sm text-slate-500">Explore our curated destinations to reserve your next stay.</p>
            <Link href="/hotels" className="inline-block mt-2 px-5 py-2.5 rounded-xl bg-coral text-white text-sm font-semibold">
              Explore Hotels
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {bookings.map((b) => (
              <div key={b.id} className="bg-white rounded-2xl overflow-hidden shadow-card border border-slate-200 flex flex-col md:flex-row">
                <img
                  src={b.property.images[0]?.url || FALLBACK_HOTEL_IMAGE}
                  alt={b.property.name}
                  className="md:w-60 h-48 md:h-auto object-cover shrink-0"
                />
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <code className="px-2 py-0.5 rounded bg-slate-100 text-navy text-xs font-mono font-bold">
                          {b.bookingReference}
                        </code>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${STATUS_STYLE[b.status] || 'bg-slate-100 text-slate-700'}`}>
                          {b.status.replace('_', ' ')}
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-navy">{b.property.name}</h2>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-coral" /> {b.property.city}, {b.property.country}
                      </p>
                      <p className="text-sm text-slate-700 mt-2">
                        {b.roomType.name} · {b.ratePlan.name}
                      </p>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1">
                        <Calendar className="w-3.5 h-3.5 text-ocean" />
                        {b.checkInDate.slice(0, 10)} → {b.checkOutDate.slice(0, 10)} ({b.nights} night{b.nights > 1 ? 's' : ''})
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-slate-500">Total Amount</p>
                      <p className="text-2xl font-extrabold text-navy">{formatMoneyExact(b.totalMinor / 100, b.currency)}</p>
                    </div>
                  </div>

                  {b.refunds.length > 0 && (
                    <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Refund <strong>{b.refunds[0].status}</strong>: {formatMoneyExact(b.refunds[0].amountMinor / 100, b.currency)}
                        {b.refunds[0].penaltyMinor > 0 && ` (Cancellation fee: ${formatMoneyExact(b.refunds[0].penaltyMinor / 100, b.currency)})`}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-slate-100">
                    {b.itinerary && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ocean/10 text-ocean text-xs font-semibold">
                        <FileText className="w-3.5 h-3.5" /> Itinerary Ready
                      </span>
                    )}
                    {b.status === 'CONFIRMED' && (
                      <button
                        disabled={cancellingId === b.id}
                        onClick={() => handleCancel(b.id, b.bookingReference)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition-colors disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" />
                        {cancellingId === b.id ? 'Cancelling...' : 'Cancel Booking'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="bg-white rounded-2xl shadow-card border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-navy">Notifications</h2>
            {unread > 0 && (
              <button onClick={handleReadAll} className="text-xs font-semibold text-ocean hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <div key={n.id} className={`p-4 ${n.isRead ? 'bg-white' : 'bg-ocean/5'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-navy">{n.title}</p>
                    <span className="text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
