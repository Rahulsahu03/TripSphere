'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  AlertTriangle,
  User,
  Calendar,
  ArrowRight,
} from 'lucide-react';
import { apiRequest, formatMoneyExact } from '@/lib/api';
import { useAuth } from '@/components/Providers';

interface ConfirmedReservation {
  id: string;
  bookingReference: string;
  status: string;
  totalMinor: number;
  currency: string;
  checkInDate: string;
  checkOutDate: string;
  property: { name: string; city: string; country: string };
  roomType: { name: string };
  itinerary?: { id: string; title: string };
}

function CheckoutContent() {
  const searchParams = useSearchParams();
  const { user, notify } = useAuth();
  const holdId = searchParams.get('holdId') || '';

  const [step, setStep] = useState(1);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [specialRequests, setSpecialRequests] = useState('');
  const [simulation, setSimulation] = useState<'SUCCEED' | 'FAIL_DECLINED' | 'FAIL_TIMEOUT'>('SUCCEED');
  const [submitting, setSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmedReservation | null>(null);

  useEffect(() => {
    if (user) {
      if (!firstName) setFirstName(user.firstName);
      if (!lastName) setLastName(user.lastName);
      if (!email) setEmail(user.email);
    }
  }, [user, firstName, lastName, email]);

  useEffect(() => {
    if (step >= 5) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const handleConfirmPayment = async () => {
    if (!holdId) {
      notify('Missing inventory hold ID. Please select a room first.', 'error');
      return;
    }
    setSubmitting(true);
    setPaymentError(null);
    const idempotencyKey = `idem_${holdId}_${Date.now()}`;

    try {
      const { data } = await apiRequest<{ reservation: ConfirmedReservation }>('/bookings/confirm', {
        method: 'POST',
        body: JSON.stringify({
          holdId,
          idempotencyKey,
          guests: [{ firstName, lastName, email, phone, isPrimary: true }],
          specialRequests,
          paymentSimulation: simulation,
        }),
      });
      setConfirmed(data.reservation);
      setStep(5);
      notify(`Booking confirmed: ${data.reservation.bookingReference}`, 'success');
    } catch (err) {
      const msg = (err as Error).message || 'Sandbox payment failed.';
      setPaymentError(msg);
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!holdId) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto" />
        <h1 className="text-2xl font-bold text-navy">No active room hold</h1>
        <p className="text-sm text-slate-600">Select a room from any hotel property page to begin checkout.</p>
        <Link href="/hotels" className="inline-block px-6 py-3 rounded-xl bg-coral text-white font-semibold text-sm">
          Browse Hotels
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* HEADER + HOLD COUNTDOWN */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy">Secure Sandbox Checkout</h1>
          <p className="text-xs text-slate-500 mt-1">Hold Reference: <code className="font-mono">{holdId}</code></p>
        </div>
        {step < 5 && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-bold text-sm">
            <Clock className="w-4 h-4 text-amber-600" />
            Hold expires in {mins}:{secs}
          </div>
        )}
      </div>

      {/* STEP INDICATOR */}
      <div className="grid grid-cols-5 gap-2">
        {['Room Hold', 'Guest Info', 'Review', 'Payment', 'Confirmed'].map((label, idx) => {
          const n = idx + 1;
          const active = step >= n;
          return (
            <div key={label} className="text-center">
              <div className={`h-2 rounded-full mb-2 ${active ? 'bg-ocean' : 'bg-slate-200'}`} />
              <span className={`text-[11px] font-bold uppercase tracking-wider ${active ? 'text-navy' : 'text-slate-400'}`}>
                {n}. {label}
              </span>
            </div>
          );
        })}
      </div>

      {/* STEP 1 & 2: GUEST DETAILS */}
      {(step === 1 || step === 2) && (
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-card border border-slate-200 space-y-5">
          <h2 className="text-xl font-bold text-navy flex items-center gap-2">
            <User className="w-5 h-5 text-ocean" /> Primary Guest Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">First Name</label>
              <input value={firstName} onChange={(e) => setFirstName(e.target.value)} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Last Name</label>
              <input value={lastName} onChange={(e) => setLastName(e.target.value)} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Email Address</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Phone (Optional)</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Special Requests</label>
            <textarea
              rows={3}
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              placeholder="Early check-in, high floor, airport transfer..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-ocean text-sm"
            />
          </div>
          <div className="flex justify-end">
            <button
              disabled={!firstName.trim() || !lastName.trim() || !email.trim()}
              onClick={() => setStep(3)}
              className="px-6 py-3 rounded-xl bg-ocean hover:bg-ocean-dark disabled:opacity-50 text-white font-semibold text-sm inline-flex items-center gap-2"
            >
              Continue to Review <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: REVIEW */}
      {step === 3 && (
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-card border border-slate-200 space-y-5">
          <h2 className="text-xl font-bold text-navy flex items-center gap-2">
            <Calendar className="w-5 h-5 text-ocean" /> Review Reservation
          </h2>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-2">
            <p><strong>Primary Guest:</strong> {firstName} {lastName}</p>
            <p><strong>Email:</strong> {email}</p>
            {phone && <p><strong>Phone:</strong> {phone}</p>}
            {specialRequests && <p><strong>Requests:</strong> {specialRequests}</p>}
            <p className="text-xs text-slate-500 pt-2 border-t border-slate-200">
              Pricing, taxes, and room inventory remain atomically locked in PostgreSQL until your hold expires.
            </p>
          </div>
          <div className="flex justify-between">
            <button onClick={() => setStep(2)} className="px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium">
              Back
            </button>
            <button
              onClick={() => setStep(4)}
              className="px-6 py-3 rounded-xl bg-coral hover:bg-coral-dark text-white font-semibold text-sm inline-flex items-center gap-2"
            >
              Proceed to Sandbox Payment <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: SANDBOX PAYMENT */}
      {step === 4 && (
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-card border border-slate-200 space-y-6">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-xl font-bold text-navy flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-ocean" /> Local Sandbox Payment Gateway
              </h2>
              <p className="text-xs text-slate-500 mt-1">No real card is charged. Select a deterministic sandbox outcome below.</p>
            </div>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
              <ShieldCheck className="w-4 h-4" /> Sandbox Mode
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'SUCCEED', title: 'Approve Payment', desc: 'Captures payment & confirms reservation atomically.' },
              { id: 'FAIL_DECLINED', title: 'Simulate Decline', desc: 'Fails payment & auto-releases held inventory.' },
              { id: 'FAIL_TIMEOUT', title: 'Simulate Timeout', desc: 'Simulates provider timeout & releases hold safely.' },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => setSimulation(opt.id as typeof simulation)}
                className={`p-4 rounded-xl border-2 text-left transition-all ${
                  simulation === opt.id ? 'border-ocean bg-ocean/5' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <p className="font-bold text-sm text-navy">{opt.title}</p>
                <p className="text-xs text-slate-500 mt-1">{opt.desc}</p>
              </button>
            ))}
          </div>

          {paymentError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              <p className="font-bold">Payment Failed — Reservation Not Confirmed</p>
              <p className="mt-1">{paymentError} Your held inventory has been released back into availability.</p>
            </div>
          )}

          <div className="flex justify-between items-center">
            <button onClick={() => setStep(3)} className="px-5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium">
              Back
            </button>
            <button
              disabled={submitting}
              onClick={handleConfirmPayment}
              className="px-7 py-3 rounded-xl bg-coral hover:bg-coral-dark disabled:opacity-60 text-white font-bold text-sm shadow-sm"
            >
              {submitting ? 'Verifying Payment...' : 'Pay & Confirm Booking'}
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: CONFIRMATION */}
      {step === 5 && confirmed && (
        <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-soft border border-emerald-200 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h2 className="text-3xl font-extrabold text-navy">Booking Confirmed!</h2>
          <p className="text-sm text-slate-600">
            Booking Reference:{' '}
            <code className="px-3 py-1 rounded-lg bg-navy text-white font-mono font-bold">
              {confirmed.bookingReference}
            </code>
          </p>
          <div className="max-w-md mx-auto bg-slate-50 rounded-2xl p-5 border border-slate-200 text-left text-sm space-y-2">
            <p><strong>Property:</strong> {confirmed.property.name}</p>
            <p><strong>Room:</strong> {confirmed.roomType.name}</p>
            <p><strong>Check-in:</strong> {confirmed.checkInDate.slice(0, 10)}</p>
            <p><strong>Check-out:</strong> {confirmed.checkOutDate.slice(0, 10)}</p>
            <p><strong>Total Paid (Sandbox):</strong> {formatMoneyExact(confirmed.totalMinor / 100, confirmed.currency)}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href="/trips" className="px-6 py-3 rounded-xl bg-navy text-white font-semibold text-sm">
              View My Trips & Itinerary
            </Link>
            <Link href="/hotels" className="px-6 py-3 rounded-xl border border-slate-300 text-navy font-semibold text-sm">
              Book Another Stay
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="max-w-4xl mx-auto p-8"><div className="h-96 rounded-2xl skeleton" /></div>}>
      <CheckoutContent />
    </Suspense>
  );
}
