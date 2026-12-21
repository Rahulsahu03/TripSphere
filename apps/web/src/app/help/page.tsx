import Link from 'next/link';
import { HelpCircle, ShieldCheck, Clock, RefreshCw } from 'lucide-react';

const FAQS = [
  {
    q: 'How does TripSphere prevent double bookings?',
    a: 'Every room selection creates an atomic inventory hold inside a PostgreSQL transaction using row-level locking (SELECT ... FOR UPDATE). Two concurrent guests can never hold or reserve the same last room.',
  },
  {
    q: 'What happens if my checkout timer expires?',
    a: 'Inventory holds automatically expire after 15 minutes. Our BullMQ background worker sweeps expired holds and safely releases held rooms back into public availability.',
  },
  {
    q: 'Is my credit card charged on this platform?',
    a: 'No. TripSphere operates strictly in a local sandbox environment using synthetic demo accounts and simulated payment outcomes. Never enter real payment information.',
  },
  {
    q: 'How are cancellation refunds calculated?',
    a: 'Refunds are calculated deterministically against the rate plan cancellation policy (Flexible 24h, Moderate 72h, or Non-Refundable) using exact minor-unit/Decimal math.',
  },
];

export default function HelpPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="text-center space-y-3">
        <HelpCircle className="w-12 h-12 text-ocean mx-auto" />
        <h1 className="text-3xl sm:text-4xl font-extrabold text-navy">Help Center</h1>
        <p className="text-slate-600 text-sm sm:text-base">
          Everything you need to know about holds, sandbox payments, cancellations, and role portals.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-card">
          <ShieldCheck className="w-6 h-6 text-emerald-600 mb-2" />
          <h3 className="font-bold text-navy">Safe Sandbox</h3>
          <p className="text-xs text-slate-500 mt-1">Simulated payments & email sink only.</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-card">
          <Clock className="w-6 h-6 text-amber-500 mb-2" />
          <h3 className="font-bold text-navy">15-Min Hold Window</h3>
          <p className="text-xs text-slate-500 mt-1">Auto-released on timeout or failure.</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-card">
          <RefreshCw className="w-6 h-6 text-ocean mb-2" />
          <h3 className="font-bold text-navy">Policy Refunds</h3>
          <p className="text-xs text-slate-500 mt-1">Instant calculation upon cancellation.</p>
        </div>
      </div>

      <div className="space-y-4">
        {FAQS.map((f) => (
          <div key={f.q} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-card">
            <h2 className="font-bold text-lg text-navy">{f.q}</h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">{f.a}</p>
          </div>
        ))}
      </div>

      <div className="text-center">
        <Link href="/hotels" className="inline-block px-6 py-3 rounded-xl bg-coral text-white font-semibold text-sm">
          Explore Hotels
        </Link>
      </div>
    </div>
  );
}
