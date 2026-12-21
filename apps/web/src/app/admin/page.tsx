'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Shield,
  Users,
  Building2,
  DollarSign,
  RefreshCw,
  Activity,
} from 'lucide-react';
import { apiRequest, formatMoney } from '@/lib/api';
import { useAuth } from '@/components/Providers';

interface AdminAnalytics {
  usersCount: number;
  propertiesCount: number;
  reservationsCount: number;
  confirmedCount: number;
  cancelledCount: number;
  openTicketsCount: number;
  activeHoldsCount: number;
  grossRevenue: number;
  totalRefunds: number;
}

interface AdminUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  role: { name: string };
  _count: { reservations: number; managedProperties: number };
}

interface AuditLogItem {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorRole: string | null;
  createdAt: string;
  actor?: { email: string };
}

export default function AdminPortalPage() {
  const { user, loading, notify } = useAuth();
  const queryClient = useQueryClient();

  const authorized = user?.role === 'ADMIN';

  const { data: analytics } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: async () => (await apiRequest<AdminAnalytics>('/admin/analytics')).data,
    enabled: Boolean(authorized),
  });

  const { data: users } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await apiRequest<AdminUser[]>('/admin/users')).data,
    enabled: Boolean(authorized),
  });

  const { data: logs } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => (await apiRequest<AuditLogItem[]>('/admin/audit-logs')).data,
    enabled: Boolean(authorized),
  });

  const releaseExpired = async () => {
    try {
      const { data } = await apiRequest<{ releasedCount: number }>('/admin/holds/release-expired', {
        method: 'POST',
      });
      notify(`Released ${data.releasedCount} expired hold(s).`, 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  if (loading) return <div className="max-w-7xl mx-auto p-8"><div className="h-64 rounded-2xl skeleton" /></div>;

  if (!authorized) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Shield className="w-12 h-12 text-ocean mx-auto" />
        <h1 className="text-2xl font-bold text-navy">Platform Administration</h1>
        <p className="text-sm text-slate-600">This console is restricted to Platform Administrators.</p>
        <Link href="/login?next=/admin" className="inline-block px-6 py-3 rounded-xl bg-coral text-white font-semibold text-sm">
          Sign In as Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-ocean">Platform Admin Portal</span>
          <h1 className="text-3xl font-extrabold text-navy mt-1">System Oversight & Audit Logs</h1>
        </div>
        <button
          onClick={releaseExpired}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy hover:bg-navy-light text-white text-sm font-semibold"
        >
          <RefreshCw className="w-4 h-4" /> Sweep Expired Holds ({analytics?.activeHoldsCount ?? 0} active)
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Users', value: analytics?.usersCount ?? 0, icon: Users },
          { label: 'Active Properties', value: analytics?.propertiesCount ?? 0, icon: Building2 },
          { label: 'Gross Revenue', value: formatMoney(analytics?.grossRevenue ?? 0), icon: DollarSign },
          { label: 'Total Refunds', value: formatMoney(analytics?.totalRefunds ?? 0), icon: Activity },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-2xl p-5 shadow-card border border-slate-200">
            <k.icon className="w-5 h-5 text-ocean mb-2" />
            <p className="text-xs uppercase font-bold text-slate-500">{k.label}</p>
            <p className="text-2xl font-extrabold text-navy mt-1">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* USERS TABLE */}
        <div className="bg-white rounded-2xl shadow-card border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 font-bold text-navy">Users & Roles</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3 text-right">Bookings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(users ?? []).map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-navy">{u.firstName} {u.lastName}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-5 py-3">
                      <span className="px-2 py-0.5 rounded-full bg-ocean/10 text-ocean text-[11px] font-bold">
                        {u.role.name}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-semibold">{u._count.reservations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* AUDIT LOGS */}
        <div className="bg-white rounded-2xl shadow-card border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 font-bold text-navy">Recent Audit Events</div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {(logs ?? []).map((l) => (
              <div key={l.id} className="px-5 py-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-navy">{l.action}</span>
                  <span className="text-slate-400">{new Date(l.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-slate-500 mt-0.5">
                  {l.resourceType} · Actor: {l.actor?.email || 'system'} ({l.actorRole || 'SYSTEM'})
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
