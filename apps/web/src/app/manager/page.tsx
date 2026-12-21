'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  DollarSign,
  CalendarCheck,
  TrendingUp,
  Layers,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { apiRequest, formatMoney, getDefaultDates } from '@/lib/api';
import { useAuth } from '@/components/Providers';

interface ManagerStats {
  propertiesCount: number;
  totalReservations: number;
  confirmedCount: number;
  cancelledCount: number;
  totalRevenue: number;
  occupancyRate: number;
  recentReservations: Array<{
    id: string;
    bookingReference: string;
    status: string;
    totalMinor: number;
    checkInDate: string;
    property: { name: string; city: string };
    roomType: { name: string };
  }>;
}

interface ManagedProperty {
  id: string;
  name: string;
  city: string;
  country: string;
  status: string;
  roomTypes: Array<{ id: string; name: string; basePriceMinor: number }>;
  _count: { reservations: number };
}

export default function ManagerPortalPage() {
  const { user, loading, notify } = useAuth();
  const queryClient = useQueryClient();
  const defaults = getDefaultDates();

  const [invRoomTypeId, setInvRoomTypeId] = useState('');
  const [invStart, setInvStart] = useState(defaults.checkIn);
  const [invEnd, setInvEnd] = useState(defaults.checkOut);
  const [invRooms, setInvRooms] = useState(5);
  const [invStopSell, setInvStopSell] = useState(false);
  const [updatingInv, setUpdatingInv] = useState(false);

  const authorized = user && (user.role === 'PROPERTY_MANAGER' || user.role === 'ADMIN');

  const { data: stats } = useQuery({
    queryKey: ['manager-stats'],
    queryFn: async () => (await apiRequest<ManagerStats>('/bookings/manager/stats')).data,
    enabled: Boolean(authorized),
  });

  const { data: properties } = useQuery({
    queryKey: ['managed-properties'],
    queryFn: async () => (await apiRequest<ManagedProperty[]>('/properties/managed')).data,
    enabled: Boolean(authorized),
  });

  const handleInventoryUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invRoomTypeId) return;
    setUpdatingInv(true);
    try {
      const { data } = await apiRequest<{ updatedDays: number }>('/rooms/inventory', {
        method: 'PUT',
        body: JSON.stringify({
          roomTypeId: invRoomTypeId,
          startDate: invStart,
          endDate: invEnd,
          totalRooms: invRooms,
          stopSell: invStopSell,
        }),
      });
      notify(`Updated inventory across ${data.updatedDays} date(s)!`, 'success');
      queryClient.invalidateQueries({ queryKey: ['managed-properties'] });
    } catch (err) {
      notify((err as Error).message || 'Inventory update failed.', 'error');
    } finally {
      setUpdatingInv(false);
    }
  };

  if (loading) return <div className="max-w-7xl mx-auto p-8"><div className="h-64 rounded-2xl skeleton" /></div>;

  if (!authorized) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Building2 className="w-12 h-12 text-ocean mx-auto" />
        <h1 className="text-2xl font-bold text-navy">Property Manager Portal</h1>
        <p className="text-sm text-slate-600">Sign in with a Property Manager or Admin account to manage inventory and revenue.</p>
        <Link href="/login?next=/manager" className="inline-block px-6 py-3 rounded-xl bg-coral text-white font-semibold text-sm">
          Sign In
        </Link>
      </div>
    );
  }

  const allRoomTypes = (properties ?? []).flatMap((p) =>
    p.roomTypes.map((rt) => ({ id: rt.id, label: `${p.name} — ${rt.name}` }))
  );

  const chartData = (properties ?? []).map((p) => ({
    name: p.city,
    reservations: p._count.reservations,
  }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-ocean">Property Manager Portal</span>
        <h1 className="text-3xl font-extrabold text-navy mt-1">Portfolio & Inventory Command</h1>
      </div>

      {/* KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Managed Properties', value: stats?.propertiesCount ?? 0, icon: Building2, color: 'text-ocean bg-ocean/10' },
          { label: 'Total Reservations', value: stats?.totalReservations ?? 0, icon: CalendarCheck, color: 'text-navy bg-navy/10' },
          { label: 'Confirmed Revenue', value: formatMoney(stats?.totalRevenue ?? 0), icon: DollarSign, color: 'text-emerald-700 bg-emerald-100' },
          { label: 'Confirmation Rate', value: `${stats?.occupancyRate ?? 0}%`, icon: TrendingUp, color: 'text-coral bg-coral/10' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-2xl p-5 shadow-card border border-slate-200">
            <div className={`w-10 h-10 rounded-xl ${kpi.color} flex items-center justify-center mb-3`}>
              <kpi.icon className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{kpi.label}</p>
            <p className="text-2xl font-extrabold text-navy mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* CHART */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-card border border-slate-200">
          <h2 className="font-bold text-navy mb-4">Reservations by Destination</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey="reservations" fill="#0077B6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* INVENTORY UPDATE FORM */}
        <form onSubmit={handleInventoryUpdate} className="bg-white rounded-2xl p-6 shadow-card border border-slate-200 space-y-4">
          <h2 className="font-bold text-navy flex items-center gap-2">
            <Layers className="w-5 h-5 text-ocean" /> Update Room Inventory
          </h2>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Room Type</label>
            <select
              required
              value={invRoomTypeId}
              onChange={(e) => setInvRoomTypeId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
            >
              <option value="">Select room type...</option>
              {allRoomTypes.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">From</label>
              <input type="date" value={invStart} onChange={(e) => setInvStart(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">To</label>
              <input type="date" value={invEnd} min={invStart} onChange={(e) => setInvEnd(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Total Rooms</label>
            <input type="number" min={0} max={200} value={invRooms} onChange={(e) => setInvRooms(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" checked={invStopSell} onChange={(e) => setInvStopSell(e.target.checked)} className="rounded" />
            Stop-sell (pause bookings on these dates)
          </label>
          <button
            type="submit"
            disabled={updatingInv || !invRoomTypeId}
            className="w-full py-2.5 rounded-xl bg-ocean hover:bg-ocean-dark disabled:opacity-50 text-white font-semibold text-sm"
          >
            {updatingInv ? 'Updating...' : 'Apply Inventory Update'}
          </button>
        </form>
      </div>

      {/* RECENT RESERVATIONS TABLE */}
      <div className="bg-white rounded-2xl shadow-card border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-bold text-navy">Recent Reservations</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">Reference</th>
                <th className="px-6 py-3">Property</th>
                <th className="px-6 py-3">Room</th>
                <th className="px-6 py-3">Check-in</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(stats?.recentReservations ?? []).map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-6 py-3 font-mono font-bold text-navy">{r.bookingReference}</td>
                  <td className="px-6 py-3">{r.property.name}</td>
                  <td className="px-6 py-3 text-slate-600">{r.roomType.name}</td>
                  <td className="px-6 py-3">{r.checkInDate.slice(0, 10)}</td>
                  <td className="px-6 py-3">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-xs font-bold">{r.status}</span>
                  </td>
                  <td className="px-6 py-3 text-right font-bold">{formatMoney(r.totalMinor / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
