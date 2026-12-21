'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Globe } from 'lucide-react';
import { useAuth } from '@/components/Providers';

export default function RegisterPage() {
  const { register, notify } = useAuth();
  const router = useRouter();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'TRAVELER' | 'PROPERTY_MANAGER'>('TRAVELER');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const u = await register({ firstName, lastName, email, password, role });
      router.push(u.role === 'PROPERTY_MANAGER' ? '/manager' : '/trips');
    } catch (err) {
      notify((err as Error).message || 'Registration failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-white rounded-3xl p-8 shadow-soft border border-slate-200 space-y-6">
        <div className="text-center">
          <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-ocean to-coral flex items-center justify-center text-white mx-auto mb-3">
            <Globe className="w-6 h-6" />
          </span>
          <h1 className="text-2xl font-extrabold text-navy">Create your account</h1>
          <p className="text-sm text-slate-500 mt-1">Join TripSphere to book curated stays or list properties.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">First Name</label>
              <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Last Name</label>
              <input required value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Password</label>
            <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Min 8 chars, upper, lower, number" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Account Type</label>
            <select value={role} onChange={(e) => setRole(e.target.value as 'TRAVELER' | 'PROPERTY_MANAGER')} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm">
              <option value="TRAVELER">Traveler</option>
              <option value="PROPERTY_MANAGER">Property Manager</option>
            </select>
          </div>
          <button type="submit" disabled={submitting} className="w-full py-3 rounded-xl bg-coral hover:bg-coral-dark text-white font-bold text-sm">
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-600">
          Already have an account? <Link href="/login" className="font-semibold text-ocean hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
