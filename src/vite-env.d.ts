/// <reference types="vite/client" />
interface ImportMetaEnv { readonly VITE_SITE_URL?: string; readonly VITE_NAVSTEVY?: string }
/** otisk obsahu public/data/<slug>, doplní vite.config.ts */
declare const __DATA__: Record<string, string>;
