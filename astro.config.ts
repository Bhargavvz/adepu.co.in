import { createHash } from 'node:crypto'
import { existsSync, globSync } from 'node:fs'
import node from '@astrojs/node'
import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import vercel from '@astrojs/vercel'
import tailwindcss from '@tailwindcss/vite'
import type { AstroIntegration } from 'astro'
import { defineConfig, fontProviders } from 'astro/config'
import { loadEnv } from 'vite'
import { checkEnv } from './src/env/check'
import { envSchema } from './src/env/schema'
import { BOOT_SCRIPT } from './src/lib/boot'

const env = { ...loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), ''), ...process.env }
checkEnv(env)

// The Vercel adapter cannot run a build locally, so tests build with the Node one.
const adapter = env.ADAPTER === 'node' ? node({ mode: 'standalone' }) : vercel()
const emulators = env.PUBLIC_USE_EMULATORS === 'true' ? ' http://127.0.0.1:9099 http://127.0.0.1:9199' : ''
const bootHash = `sha256-${createHash('sha256').update(BOOT_SCRIPT).digest('base64')}` as const

const HAND_FONT = './public/fonts/family-hand.woff2'

/** Serves every page under /te as well. Each page reads its language from the address. */
const teluguRoutes: AstroIntegration = {
  name: 'telugu-routes',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      for (const file of globSync('src/pages/**/*.astro')) {
        const route = file
          .replaceAll('\\', '/')
          .replace(/^src\/pages/, '')
          .replace(/\.astro$/, '')
          .replace(/\/index$/, '')
        if (/^\/(?:404|500|admin|styleguide)/.test(route)) continue
        injectRoute({ pattern: `/te${route}`, entrypoint: `./${file.replaceAll('\\', '/')}` })
      }
    },
  },
}

const PUBLIC_PAGES = /^https:\/\/adepu\.co\.in(?:\/te)?(?:\/(?:about|tree|privacy)?)?\/?$/

export default defineConfig({
  site: 'https://adepu.co.in',
  output: 'server',
  trailingSlash: 'ignore',
  adapter,
  integrations: [
    react(),
    teluguRoutes,
    sitemap({
      filter: (page) => PUBLIC_PAGES.test(page),
      i18n: { defaultLocale: 'en', locales: { en: 'en', te: 'te' } },
    }),
  ],
  // Shiki needs inline styles, which the content security policy forbids.
  markdown: { syntaxHighlight: false },
  vite: { plugins: [tailwindcss()] },
  env: { schema: envSchema, validateSecrets: true },
  session: {
    driver: { entrypoint: new URL('./src/server/session-driver.ts', import.meta.url) },
    cookie: { name: 'adepu_s', sameSite: 'lax', secure: true },
    ttl: 3600,
  },
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'te'],
    routing: { prefixDefaultLocale: false },
  },
  fonts: [
    {
      provider: fontProviders.google(),
      name: 'Fraunces',
      cssVariable: '--font-fraunces',
      weights: ['300 600'],
      styles: ['normal', 'italic'],
      subsets: ['latin'],
      fallbacks: ['Georgia', 'serif'],
      // SOFT and WONK give the names their rounded, slightly crooked shapes.
      options: { experimental: { variableAxis: { SOFT: [['0', '100']], WONK: [['0', '1']] } } } as never,
    },
    {
      provider: fontProviders.fontshare(),
      name: 'General Sans',
      cssVariable: '--font-general',
      weights: [400, 500, 600],
      styles: ['normal'],
      fallbacks: ['Arial', 'sans-serif'],
    },
    {
      provider: fontProviders.google(),
      name: 'Fragment Mono',
      cssVariable: '--font-fragment',
      weights: [400],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['Courier New', 'monospace'],
    },
    {
      provider: fontProviders.google(),
      name: 'Tiro Telugu',
      cssVariable: '--font-tiro',
      weights: [400],
      styles: ['normal'],
      subsets: ['telugu'],
      fallbacks: ['serif'],
    },
    {
      provider: fontProviders.google(),
      name: 'Noto Sans Telugu',
      cssVariable: '--font-noto-telugu',
      weights: ['400 600'],
      styles: ['normal'],
      subsets: ['telugu'],
      fallbacks: ['sans-serif'],
    },
    // The family's own handwriting, once someone has made the font file.
    ...(existsSync(HAND_FONT)
      ? [
          {
            provider: fontProviders.local(),
            name: 'Family Hand',
            cssVariable: '--font-family-hand',
            fallbacks: ['serif'],
            options: { variants: [{ src: [HAND_FONT], weight: 400, style: 'normal' }] },
          } as never,
        ]
      : []),
  ],
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
        "img-src 'self' data: blob:",
        "media-src 'self' blob: https://storage.googleapis.com",
        "worker-src 'self'",
        `frame-src https://${env.PUBLIC_FIREBASE_AUTH_DOMAIN} https://www.google.com${emulators}`,
        `connect-src 'self' https://apis.google.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebasestorage.googleapis.com https://content-firebaseappcheck.googleapis.com https://www.google.com https://plausible.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io${emulators}`,
      ],
      scriptDirective: { resources: ["'self'"], hashes: [bootHash] },
      // style="" attributes carry the photo tilts and branch colours. Style sheets stay hash-checked.
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] },
    },
  },
})
