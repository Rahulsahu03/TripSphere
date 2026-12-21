'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Headphones, Search, CheckCircle2 } from 'lucide-react';
import { apiRequest, formatMoneyExact } from '@/lib/api';
import { useAuth } from '@/components/Providers';

interface TicketItem {
  id: string;
  ticketNumber: string;
  subject: string;
  priority: string;
  status: string;
  user: { firstName: string; lastName: string; email: string };
  reservation?: { bookingReference: string; status: string };
}

interface LookupResult {
  id: string;
  bookingReference: string;
  status: string;
  totalMinor: number;
  user: { firstName: string; lastName: string; email: string };
  property: { name: string; city: string };
}

export default function SupportPortalPage() {
  const { user, loading, notify } = useAuth();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [lookupResults, setLookupResults] = useState<LookupResult[]>([]);

  const authorized = user && (user.role === 'SUPPORT_AGENT' || user.role === 'ADMIN');

  const { data: tickets } = useQuery({
    queryKey: ['support-tickets'],
    queryFn: async () => (await apiRequest<TicketItem[]>('/support/tickets')).data,
    enabled: Boolean(authorized),
  });

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    try {
      const { data } = await apiRequest<LookupResult[]>(`/support/lookup?q=${encodeURIComponent(searchTerm.trim())}`);
      setLookupResults(data);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const resolveTicket = async (id: string) => {
    try {
      await apiRequest(`/support/tickets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'RESOLVED', resolution: 'Resolved by Support Agent Console.' }),
      });
      notify('Ticket marked as resolved.', 'success');
      queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  if (loading) return <div className="max-w-7xl mx-auto p-8"><div className="h-64 rounded-2xl skeleton" /></div>;

  if (!authorized) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Headphones className="w-12 h-12 text-ocean mx-auto" />
        <h1 className="text-2xl font-bold text-navy">Booking Support Console</h1>
        <p className="text-sm text-slate-600">Sign in with a Support Agent or Admin account to look up reservations and manage tickets.</p>
        <Link href="/login?next=/support" className="inline-block px-6 py-3 rounded-xl bg-coral text-white font-semibold text-sm">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-ocean">Support Agent Portal</span>
        <h1 className="text-3xl font-extrabold text-navy mt-1">Booking Lookup & Ticket Queue</h1>
      </div>

      {/* BOOKING LOOKUP */}
      <div className="bg-white rounded-2xl p-6 shadow-card border border-slate-200 space-y-4">
        <form onSubmit={handleLookup} className="flex gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by booking reference (e.g. TS-DEMO-1001) or guest email"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
            />
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-ocean text-white font-semibold text-sm">
            Lookup
          </button>
        </form>

        {lookupResults.length > 0 && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {lookupResults.map((r) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <code className="font-mono font-bold text-navy">{r.bookingReference}</code>
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-100 text-xs font-bold">{r.status}</span>
                  <p className="text-slate-600 mt-0.5">{r.property.name} · {r.user.firstName} {r.user.lastName} ({r.user.email})</p>
                </div>
                <span className="font-bold text-navy">{formatMoneyExact(r.totalMinor / 100)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SUPPORT TICKETS */}
      <div className="bg-white rounded-2xl shadow-card border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-bold text-navy">Support Tickets ({tickets?.length ?? 0})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">Ticket #</th>
                <th className="px-6 py-3">Subject</th>
                <th className="px-6 py-3">Traveler</th>
                <th className="px-6 py-3">Priority</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(tickets ?? []).map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-6 py-3 font-mono font-bold">{t.ticketNumber}</td>
                  <td className="px-6 py-3 font-medium text-navy">{t.subject}</td>
                  <td className="px-6 py-3 text-slate-600">{t.user.email}</td>
                  <td className="px-6 py-3"><span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold">{t.priority}</span></td>
                  <td className="px-6 py-3"><span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-bold">{t.status}</span></td>
                  <td className="px-6 py-3 text-right">
                    {t.status !== 'RESOLVED' && t.status !== 'CLOSED' ? (
                      <button
                        onClick={() => resolveTicket(t.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                      </button>
                    ) : (
                      <span className="text-xs text-emerald-700 font-semibold">Done</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
