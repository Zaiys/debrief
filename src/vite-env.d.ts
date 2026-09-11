/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional build-time API key for personal builds. See .env.example. */
  readonly VITE_ANTHROPIC_KEY?: string;
  /** Supabase project URL. With the key below, enables hosted mode (see supabase/README.md). */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase publishable (anon) key. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

/** The package version, inlined at build time (see vite.config.ts). */
declare const __APP_VERSION__: string;
