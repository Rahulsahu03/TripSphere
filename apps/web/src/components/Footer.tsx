'use client';

import Link from 'next/link';
import { Globe, ShieldCheck, Headphones, MapPin } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-navy text-slate-300 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="space-y-4">
          <Link href="/" className="flex items-center gap-2.5 text-white font-bold text-xl">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-ocean to-coral flex items-center justify-center">
              <Globe className="w-5 h-5 text-white" />
            </span>
            <span>
              Trip<span className="text-coral">Sphere</span>
            </span>
          </Link>
          <p className="text-sm text-slate-400 leading-relaxed">
            Modern travel search, real-time hotel inventory locking, and seamless reservation management built for reliability.
          </p>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs text-slate-200">
            <ShieldCheck className="w-3.5 h-3.5 text-coral" />
            Local Sandbox Environment
          </div>
        </div>

        <div>
          <h4 className="text-white font-semibold mb-4 text-sm uppercase tracking-wider">Explore</h4>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/hotels" className="hover:text-white transition-colors">Search Hotels</Link></li>
            <li><Link href="/hotels?destination=Paris" className="hover:text-white transition-colors">Paris Stays</Link></li>
            <li><Link href="/hotels?destination=Tokyo" className="hover:text-white transition-colors">Tokyo Stays</Link></li>
            <li><Link href="/hotels?destination=Bali" className="hover:text-white transition-colors">Bali Villas</Link></li>
            <li><Link href="/hotels?destination=Santorini" className="hover:text-white transition-colors">Santorini Resorts</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-white font-semibold mb-4 text-sm uppercase tracking-wider">Portals</h4>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/trips" className="hover:text-white transition-colors">Traveler Dashboard</Link></li>
            <li><Link href="/manager" className="hover:text-white transition-colors">Property Manager Portal</Link></li>
            <li><Link href="/support" className="hover:text-white transition-colors">Support Agent Console</Link></li>
            <li><Link href="/admin" className="hover:text-white transition-colors">Platform Administration</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-white font-semibold mb-4 text-sm uppercase tracking-wider">Support</h4>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/help" className="hover:text-white transition-colors flex items-center gap-2"><Headphones className="w-4 h-4 text-ocean-light" /> Help Center</Link></li>
            <li className="flex items-center gap-2 text-slate-400"><MapPin className="w-4 h-4 text-coral" /> 24/7 Digital Concierge</li>
            <li className="text-slate-400">support@tripsphere.demo</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-2">
          <p>© {new Date().getFullYear()} TripSphere Platform. Built with synthetic demo data and local sandbox payments.</p>
          <p>No real credit card or personal data is collected.</p>
        </div>
      </div>
    </footer>
  );
}
