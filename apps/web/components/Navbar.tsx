'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Compass, GraduationCap, LayoutDashboard, LogIn, LogOut, User } from 'lucide-react';
import { useAuth } from './AuthContext';

export function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const navLink = (href: string, label: string, icon: React.ReactNode) => {
    const active = pathname === href || (href !== '/' && pathname.startsWith(href));
    return (
      <Link
        href={href}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
          active
            ? 'bg-indigo-50 text-indigo-700'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        {icon}
        {label}
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-bold text-lg text-slate-900">
            <span className="h-8 w-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </span>
            <span>SkillPulse LMS</span>
          </Link>
          <nav className="hidden md:flex items-center gap-1">
            {navLink('/', 'For You', <Compass className="w-4 h-4" />)}
            {navLink('/courses', 'Catalog', <BookOpen className="w-4 h-4" />)}
            {navLink('/profile', 'My Learning', <User className="w-4 h-4" />)}
            {(user?.role === 'ADMIN' || user?.role === 'INSTRUCTOR') &&
              navLink('/admin', 'Studio & Analytics', <LayoutDashboard className="w-4 h-4" />)}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Link
                href="/profile"
                className="text-sm text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-full font-medium"
              >
                {user.name || user.email}{' '}
                <span className="text-xs text-indigo-600 font-semibold">({user.role})</span>
              </Link>
              <button
                onClick={logout}
                className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-rose-600 px-2.5 py-1.5 rounded-lg"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
