import { useEffect } from 'react';
import { useRouter } from '../contexts/RouterContext';

interface RouteMeta {
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  robots: 'index, follow' | 'noindex, nofollow';
  canonicalPath?: string;
}

const DEFAULT_META: RouteMeta = {
  title: 'CARL GPT – Your AI Assistant for Everything',
  description:
    'Meet CARL GPT, your intelligent AI assistant for conversations, web research, image generation, voice, coding, document analysis and productivity.',
  ogTitle: 'CARL GPT – Your AI Assistant for Everything',
  ogDescription:
    'Your intelligent AI workspace for conversations, research, creativity and productivity.',
  robots: 'index, follow',
  canonicalPath: '/',
};

const ROUTE_META: Record<string, RouteMeta> = {
  '/': DEFAULT_META,
  '/chat': {
    ...DEFAULT_META,
    robots: 'noindex, nofollow',
    canonicalPath: '/',
  },
  '/pricing': {
    title: 'Pricing – CARL GPT',
    description:
      'Explore simple, transparent CARL GPT plans. Start free with guest prompts and daily AI tokens, or upgrade to Pro for $10/month or $30/year.',
    robots: 'index, follow',
    canonicalPath: '/pricing',
  },
  '/features': {
    title: 'Features – CARL GPT',
    description:
      'Discover CARL GPT capabilities: streaming AI chat, live web search, Deep Research, image generation, voice AI, coding assistance, and document creation.',
    robots: 'index, follow',
    canonicalPath: '/features',
  },
  '/about': {
    title: 'About – CARL GPT',
    description:
      'Learn about CARL GPT, an independent AI assistant workspace designed for fast, focused conversations, research, creativity, and everyday productivity.',
    robots: 'index, follow',
    canonicalPath: '/about',
  },
  '/privacy': {
    title: 'Privacy Policy – CARL GPT',
    description:
      'Read how CARL GPT handles account data, conversations, uploaded files, billing records, and privacy controls.',
    robots: 'index, follow',
    canonicalPath: '/privacy',
  },
  '/terms': {
    title: 'Terms of Service – CARL GPT',
    description:
      'Review the terms governing your use of the CARL GPT AI assistant platform, subscriptions, and acceptable use.',
    robots: 'index, follow',
    canonicalPath: '/terms',
  },
  '/login': {
    title: 'Sign In – CARL GPT',
    description: 'Sign in to your CARL GPT workspace.',
    robots: 'noindex, nofollow',
  },
  '/register': {
    title: 'Create Account – CARL GPT',
    description: 'Create a free CARL GPT account to save chats and unlock daily AI tokens.',
    robots: 'noindex, nofollow',
  },
  '/forgot-password': {
    title: 'Reset Password – CARL GPT',
    description: 'Recover access to your CARL GPT account.',
    robots: 'noindex, nofollow',
  },
  '/settings': {
    title: 'Settings – CARL GPT',
    description: 'Manage your CARL GPT account, preferences, memory, and connected apps.',
    robots: 'noindex, nofollow',
  },
  '/billing': {
    title: 'Billing – CARL GPT',
    description: 'Manage your CARL GPT subscription and usage allowance.',
    robots: 'noindex, nofollow',
  },
  '/admin': {
    title: 'Admin – CARL GPT',
    description: 'CARL GPT administration console.',
    robots: 'noindex, nofollow',
  },
  '/projects': {
    title: 'Projects – CARL GPT',
    description: 'Private CARL GPT project workspace.',
    robots: 'noindex, nofollow',
  },
  '/images': {
    title: 'Image Studio – CARL GPT',
    description: 'Create and edit images with CARL GPT.',
    robots: 'noindex, nofollow',
  },
  '/voice': {
    title: 'Voice Mode – CARL GPT',
    description: 'Have natural spoken conversations with CARL GPT.',
    robots: 'noindex, nofollow',
  },
  '/research': {
    title: 'Deep Research – CARL GPT',
    description: 'Run cited multi-step research briefs with CARL GPT.',
    robots: 'noindex, nofollow',
  },
  '/coding': {
    title: 'Coding Assistant – CARL GPT',
    description: 'Generate, debug, and review code with CARL GPT.',
    robots: 'noindex, nofollow',
  },
  '/assistants': {
    title: 'My AI Assistants – CARL GPT',
    description: 'Manage custom AI assistants inside CARL GPT.',
    robots: 'noindex, nofollow',
  },
  '/tasks': {
    title: 'Scheduled Tasks – CARL GPT',
    description: 'Automate recurring prompts with CARL GPT.',
    robots: 'noindex, nofollow',
  },
  '/artifacts': {
    title: 'Artifacts & Data – CARL GPT',
    description: 'Create documents, spreadsheets, and data charts with CARL GPT.',
    robots: 'noindex, nofollow',
  },
};

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function RouteSeo() {
  const { path } = useRouter();

  useEffect(() => {
    const isShared = path.startsWith('/shared/');
    const meta: RouteMeta = isShared
      ? {
          title: 'Shared Link – CARL GPT',
          description: 'Read-only shared snapshot from CARL GPT.',
          robots: 'noindex, nofollow',
        }
      : ROUTE_META[path] || DEFAULT_META;

    const configuredBase = (
      (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) || ''
    )
      .trim()
      .replace(/\/$/, '');
    const origin = configuredBase || window.location.origin;
    const canonicalUrl = `${origin}${meta.canonicalPath || path}`;
    const ogImageUrl = `${origin}/og-image.png`;

    document.title = meta.title;
    upsertMeta('name', 'description', meta.description);
    upsertMeta('name', 'robots', meta.robots);
    upsertMeta('property', 'og:title', meta.ogTitle || meta.title);
    upsertMeta('property', 'og:description', meta.ogDescription || meta.description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', ogImageUrl);
    upsertMeta('name', 'twitter:title', meta.ogTitle || meta.title);
    upsertMeta('name', 'twitter:description', meta.ogDescription || meta.description);
    upsertMeta('name', 'twitter:image', ogImageUrl);
    upsertCanonical(canonicalUrl);
  }, [path]);

  return null;
}
