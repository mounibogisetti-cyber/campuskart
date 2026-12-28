import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from '@/src/components/BrandLogo';
import { useApp } from '@/src/context/AppContext';

export function Navbar() {
  const { user, isAdmin, unreadNotificationsCount } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 py-1 ${
      isActive
        ? 'text-[#14532D] border-[#14532D]'
        : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand */}
        <BrandLogo />

        {/* Zone 2: Concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          <NavLink to="/marketplace" className={navLinkClass}>
            Browse
          </NavLink>
          <NavLink to="/marketplace?type=rent" className="text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 transition-colors py-1">
            Rent
          </NavLink>
          <NavLink to="/marketplace?type=exchange" className="text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 transition-colors py-1">
            Exchange
          </NavLink>
          <NavLink to="/sell" className={navLinkClass}>
            Sell
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={navLinkClass}>
              Admin
            </NavLink>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="hidden md:flex items-center gap-4 shrink-0">
          {user ? (
            <Link
              to="/dashboard"
              className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              Dashboard{unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount})` : ''}
            </Link>
          ) : (
            <Link
              to="/auth"
              className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0"
            >
              Sign in
            </Link>
          )}
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          <Link
            to="/marketplace"
            onClick={() => setMobileOpen(false)}
            className="block py-2.5 text-sm font-medium text-slate-800 hover:text-[#14532D]"
          >
            Browse marketplace
          </Link>
          <Link
            to="/marketplace?type=rent"
            onClick={() => setMobileOpen(false)}
            className="block py-2.5 text-sm font-medium text-slate-800 hover:text-[#14532D]"
          >
            Rent essentials
          </Link>
          <Link
            to="/marketplace?type=exchange"
            onClick={() => setMobileOpen(false)}
            className="block py-2.5 text-sm font-medium text-slate-800 hover:text-[#14532D]"
          >
            Exchange items
          </Link>
          <Link
            to="/sell"
            onClick={() => setMobileOpen(false)}
            className="block py-2.5 text-sm font-medium text-slate-800 hover:text-[#14532D]"
          >
            Sell an item
          </Link>
          {isAdmin && (
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="block py-2.5 text-sm font-medium text-slate-800 hover:text-[#14532D]"
            >
              Admin dashboard
            </Link>
          )}
          <div className="pt-2 border-t border-slate-100">
            <Link
              to={user ? '/dashboard' : '/auth'}
              onClick={() => setMobileOpen(false)}
              className="block w-full text-center px-4 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#166534] transition-colors"
            >
              {user ? 'Go to dashboard' : 'Sign in or register'}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
