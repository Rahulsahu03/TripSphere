'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Globe, Lock, Mail } from 'lucide-react';
import { useAuth } from '@/components/Providers';

const DEMO_ACCOUNTS = [
  { label: 'Traveler', email: 'traveler@tripsphere.demo', role: 'TRAVELER' },
  { label: 'Property Manager', email: 'manager@tripsphere.demo', role: 'PROPERTY_MANAGER' },
  { label: 'Support Agent', email: 'support@tripsphere.demo', role: 'SUPPORT_AGENT' },
  { label: 'Platform Admin', email: 'admin@tripsphere.demo', role: 'ADMIN' },
];

function LoginContent() {
  const { login, notify } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get('next');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const u = await login(email, password);
      if (nextUrl) {
        router.push(nextUrl);
      } else if (u.role === 'PROPERTY_MANAGER') {
        router.push('/manager');
      } else if (u.role === 'SUPPORT_AGENT') {
        router.push('/support');
      } else if (u.role === 'ADMIN') {
        router.push('/admin');
      } else {
        router.push('/trips');
      }
    } catch (err) {
      notify((err as Error).message || 'Invalid credentials.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14 space-y-6">
      <div className="bg-white rounded-3xl p-8 shadow-soft border border-slate-200 space-y-6">
        <div className="text-center">
          <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-ocean to-coral flex items-center justify-center text-white mx-auto mb-3">
            <Globe className="w-6 h-6" />
          </span>
          <h1 className="text-2xl font-extrabold text-navy">Sign in to TripSphere</h1>
          <p className="text-sm text-slate-500 mt-1">Manage bookings, itineraries, or your hotel portfolio.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@tripsphere.demo"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-coral hover:bg-coral-dark text-white font-bold text-sm transition-colors disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-600">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="font-semibold text-ocean hover:underline">
            Create one
          </Link>
        </p>
      </div>

      {/* Synthetic Demo Quick-Fill */}
      <div className="bg-white rounded-2xl p-5 shadow-card border border-slate-200">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
          Synthetic Demo Accounts (Password: <code>TripSphere@2026</code>)
        </p>
        <div className="grid grid-cols-2 gap-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              onClick={() => {
                setEmail(acc.email);
                setPassword('TripSphere@2026');
              }}
              className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-ocean/10 border border-slate-200 text-left text-xs transition-colors"
            >
              <p className="font-bold text-navy">{acc.label}</p>
              <p className="text-slate-500 truncate">{acc.email}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="max-w-md mx-auto p-8"><div className="h-96 rounded-2xl skeleton" /></div>}>
      <LoginContent />
    </Suspense>
  );
}
