import type { AstroGlobal } from 'astro'

/** Google sign-in and App Check load scripts from Google. Only pages that use them may. */
export function allowFirebase(page: Pick<AstroGlobal, 'csp'>) {
  for (const source of [
    'https://apis.google.com',
    'https://www.google.com/recaptcha/',
    'https://www.gstatic.com/recaptcha/',
  ]) {
    page.csp?.insertScriptResource(source)
  }
}
