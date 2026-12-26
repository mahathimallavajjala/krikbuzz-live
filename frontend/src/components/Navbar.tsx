import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ShieldCheck, User as UserIcon, LogOut, Radio } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string) => location.pathname === path;

  const navLinkClass = (path: string) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#3B82F6] ${
      isActive(path)
        ? 'bg-[#2563EB]/20 text-white border border-[#3B82F6]/40'
        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-[#070D1B]/95 backdrop-blur-md">
      <nav
        aria-label="Primary navigation"
        className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8"
      >
        <div className="flex items-center gap-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-white focus:outline-none focus:ring-2 focus:ring-[#3B82F6] rounded-lg px-1"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] shadow-lg shadow-blue-600/25">
              <Radio className="h-4 w-4 text-[#84CC16]" aria-hidden="true" />
            </span>
            <span>
              Krikbuzz <span className="text-[#3B82F6]">Live</span>
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-1.5">
            <Link to="/" className={navLinkClass('/')}>
              Matches
            </Link>
            <Link to="/match/demo" className={navLinkClass('/match/demo')}>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#84CC16] animate-pulse" aria-hidden="true" />
                Live Centre
              </span>
            </Link>
            {user && (
              <Link to="/profile" className={navLinkClass('/profile')}>
                Profile
              </Link>
            )}
            {user?.role === 'admin' && (
              <Link to="/admin" className={navLinkClass('/admin')}>
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Admin
                </span>
              </Link>
            )}
          </div>
        </div>

        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <>
              <Link
                to="/profile"
                className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0F172A] px-3 py-1.5 text-sm text-slate-200 hover:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]"
              >
                <UserIcon className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
                <span className="font-medium">{user.name}</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                  {user.role}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                aria-label="Log out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 px-3 py-1.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-[#3B82F6]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/auth?mode=login"
                className="rounded-lg px-3.5 py-1.5 text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors focus:outline-none focus:ring-2 focus:ring-[#3B82F6]"
              >
                Log in
              </Link>
              <Link
                to="/auth?mode=signup"
                className="rounded-lg bg-[#2563EB] px-4 py-1.5 text-sm font-semibold text-white shadow-md shadow-blue-600/25 hover:bg-[#3B82F6] transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                Sign up
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="md:hidden rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-[#3B82F6]"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-800 bg-[#0B1222] px-4 py-3 space-y-2">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            Matches
          </Link>
          <Link
            to="/match/demo"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            Live Match Centre
          </Link>
          {user && (
            <Link
              to="/profile"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              Profile ({user.name})
            </Link>
          )}
          {user?.role === 'admin' && (
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm font-medium text-amber-300 hover:bg-slate-800"
            >
              Admin Dashboard
            </Link>
          )}
          <div className="pt-2 border-t border-slate-800 flex gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  logout();
                  setMobileOpen(false);
                  navigate('/');
                }}
                className="w-full rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Logout
              </button>
            ) : (
              <>
                <Link
                  to="/auth?mode=login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200"
                >
                  Log in
                </Link>
                <Link
                  to="/auth?mode=signup"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center rounded-lg bg-[#2563EB] px-3 py-2 text-sm font-semibold text-white"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
