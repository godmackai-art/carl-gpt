import { BrandLogo } from './BrandLogo';
import { useRouter } from '../contexts/RouterContext';

export function PublicFooter() {
  const { navigate } = useRouter();

  return (
    <footer className="border-t border-slate-200/80 dark:border-slate-800/80 mt-24 bg-white/50 dark:bg-slate-950/40 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="md:col-span-2 space-y-4">
            <BrandLogo variant="lockup" size="md" />
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm leading-relaxed">
              An independent AI assistant platform for thoughtful conversations, visual creation,
              natural voice sessions, and document understanding.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500">
              © {new Date().getFullYear()} CARL GPT. All rights reserved.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Platform</h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => navigate('/features')} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Features
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/about')} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  About
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/pricing')} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Pricing
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/login')} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Sign In
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/register')} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Create Account
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Legal & Contact</h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => navigate('/privacy')} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/terms')} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Terms & Conditions
                </button>
              </li>
              <li>
                <a href="mailto:support@carlgpt.app" className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  Contact Support
                </a>
              </li>
              <li className="pt-1 flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <a href="https://x.com" target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  X
                </a>
                <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  GitHub
                </a>
                <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  LinkedIn
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
