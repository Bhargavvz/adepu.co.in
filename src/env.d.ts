declare namespace App {
  interface Locals {
    viewer: import('./shared/roles').Viewer | null
    locale: import('./i18n').Locale
    settings: import('./shared/schemas').SiteSettings | null
  }
  interface SessionData {
    csrf: string
  }
}
