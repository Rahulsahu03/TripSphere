'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Globe,
  User,
  LogOut,
  Briefcase,
  Shield,
  Headphones,
  Building2,
  Menu,
  X,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from './Providers';

export function Header() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const isHome = pathname === '/';

  const handleLogout = async () => {
    setDropdownOpen(false);
    await logout();
    router.push('/');
  };

  const rolePortalLink = () => {
    if (!user) return null;
    switch (user.role) {
      case 'PROPERTY_MANAGER':
        return { href: '/manager', label: 'Property Portal', icon: Building2 };
      case 'SUPPORT_AGENT':
        return { href: '/support', label: 'Support Portal', icon: Headphones };
      case 'ADMIN':
        return { href: '/admin', label: 'Admin Portal', icon: Shield };
      default:
        return { href: '/trips', label: 'My Trips', icon: Briefcase };
    }
  };

  const portal = rolePortalLink();

  return (
    <header
      className={`sticky top-0 z-40 transition-colors ${
        isHome
          ? 'bg-navy/95 backdrop-blur-md text-white border-b border-white/10'
          : 'bg-white/95 backdrop-blur-md text-navy border-b border-slate-200'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5 font-bold text-xl tracking-tight">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-ocean to-coral flex items-center justify-center text-white shadow-sm">
            <Globe className="w-5 h-5" />
          </span>
          <span>
            Trip<span className="text-coral">Sphere</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          <Link href="/" className="hover:text-coral transition-colors">
            Explore
          </Link>
          <Link href="/hotels" className="hover:text-coral transition-colors">
            Hotels
          </Link>
          <Link href="/trips" className="hover:text-coral transition-colors">
            My Trips
          </Link>
          <Link href="/help" className="hover:text-coral transition-colors">
            Help
          </Link>
        </nav>

        {/* Auth Actions */}
        <div className="hidden md:flex items-center gap-3">
          {!user ? (
            <>
              <Link
                href="/login"
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                  isHome ? 'text-white hover:bg-white/10' : 'text-navy hover:bg-slate-100'
                }`}
              >
                Login
              </Link>
              <Link
                href="/register"
                className="px-4 py-2 rounded-xl bg-coral hover:bg-coral-dark text-white text-sm font-semibold shadow-sm transition-colors"
              >
                Sign Up
              </Link>
            </>
          ) : (
            <div className="relative">
              <button
                onClick={() => setDropdownOpen((o) => !o)}
                className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl border text-sm font-medium transition-colors ${
                  isHome
                    ? 'border-white/20 bg-white/10 hover:bg-white/20 text-white'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-navy'
                }`}
              >
                <span className="w-7 h-7 rounded-full bg-ocean text-white flex items-center justify-center text-xs font-bold">
                  {user.firstName[0]}
                  {user.lastName[0]}
                </span>
                <span>{user.firstName}</span>
                <ChevronDown className="w-4 h-4 opacity-70" />
              </button>

              {dropdownOpen && (
                <div
                  className="absolute right-0 mt-2 w-60 rounded-2xl bg-white text-navy shadow-soft border border-slate-200 py-2 z-50"
                  onMouseLeave={() => setDropdownOpen(false)}
                >
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <p className="text-sm font-semibold">
                      {user.firstName} {user.lastName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                    <span className="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-ocean/10 text-ocean">
                      {user.role.replace('_', ' ')}
                    </span>
                  </div>
                  <Link
                    href="/trips"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50"
                  >
                    <Briefcase className="w-4 h-4 text-slate-500" /> My Trips & Profile
                  </Link>
                  {portal && portal.href !== '/trips' && (
                    <Link
                      href={portal.href}
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50 text-ocean font-medium"
                    >
                      <portal.icon className="w-4 h-4" /> {portal.label}
                    </Link>
                  )}
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 text-left"
                  >
                    <LogOut className="w-4 h-4" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          onClick={() => setMenuOpen((o) => !o)}
          className="md:hidden p-2 rounded-lg"
          aria-label="Toggle navigation menu"
        >
          {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="md:hidden bg-white text-navy border-t border-slate-200 px-4 py-4 space-y-2 shadow-lg">
          <Link href="/" onClick={() => setMenuOpen(false)} className="block py-2 font-medium">
            Explore
          </Link>
          <Link href="/hotels" onClick={() => setMenuOpen(false)} className="block py-2 font-medium">
            Hotels
          </Link>
          <Link href="/trips" onClick={() => setMenuOpen(false)} className="block py-2 font-medium">
            My Trips
          </Link>
          <Link href="/help" onClick={() => setMenuOpen(false)} className="block py-2 font-medium">
            Help
          </Link>
          {portal && portal.href !== '/trips' && (
            <Link
              href={portal.href}
              onClick={() => setMenuOpen(false)}
              className="block py-2 font-semibold text-ocean"
            >
              {portal.label}
            </Link>
          )}
          <div className="pt-3 border-t border-slate-200 flex gap-3">
            {!user ? (
              <>
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 text-center py-2.5 rounded-xl border border-slate-300 font-medium"
                >
                  Login
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 text-center py-2.5 rounded-xl bg-coral text-white font-semibold"
                >
                  Sign Up
                </Link>
              </>
            ) : (
              <button
                onClick={handleLogout}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-red-50 text-red-600 font-medium"
              >
                <User className="w-4 h-4" /> Sign Out ({user.firstName})
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
