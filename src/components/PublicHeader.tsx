import { useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { useRouter } from '../contexts/RouterContext';
import { useTheme } from '../contexts/ThemeContext';

export function PublicHeader() {
  const { navigate, path } = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { firebaseUser } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (target: string) => {
    setMobileOpen(false);
    if (target.startsWith('/#') && path === '/') {
      navigate(target.slice(1));
    } else {
      navigate(target);
    }
  };

  const navItems = [
    { label: 'Features', target: '/#features' },
    { label: 'How It Works', target: '/#how-it-works' },
    { label: 'Pricing', target: '/pricing' },
    { label: 'FAQ', target: '/#faq' },
  ];

  return (
    <header className="sticky top-0 z-40 glass-surface border-b border-slate-200/70 dark:border-slate-800/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand mark */}
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg"
        >
          <BrandLogo variant="lockup" size="md" />
        </button>

        {/* Zone 2: Clean single-line text links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.target)}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Theme switch + primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {firebaseUser ? (
            <button
              type="button"
              onClick={() => handleNav('/chat')}
              className="hidden sm:inline-flex px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Open Workspace
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('/register')}
              className="hidden sm:inline-flex px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden w-9 h-9 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200/70 dark:border-slate-800/70 px-4 py-4 space-y-2 bg-white/95 dark:bg-[#080D19]/95 backdrop-blur-xl">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.target)}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2">
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => handleNav('/chat')}
                className="w-full py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium"
              >
                Open Workspace
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('/login')}
                  className="w-full py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('/register')}
                  className="w-full py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium"
                >
                  Get Started
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
