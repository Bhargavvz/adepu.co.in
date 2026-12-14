import { en } from './en'
import { te } from './te'

export type Locale = 'en' | 'te'
const dictionaries = { en, te }

export const t = (locale: Locale) => dictionaries[locale]

export const localeOf = (path: string): Locale => (/^\/te(?:\/|$)/.test(path) ? 'te' : 'en')
export const stripLocale = (path: string): string => path.replace(/^\/te(?=\/|$)/, '') || '/'
export const localPath = (locale: Locale, path: string): string =>
  locale === 'te' ? `/te${path === '/' ? '' : path}` : path

/** Kinship words in Telugu script, by the spelling the rest of the code uses. */
const KIN: Record<string, string> = {
  Thatha: 'తాత',
  Nanamma: 'నానమ్మ',
  Ammamma: 'అమ్మమ్మ',
  Nanna: 'నాన్న',
  Amma: 'అమ్మ',
  Babai: 'బాబాయి',
  Peddananna: 'పెద్దనాన్న',
  Pinni: 'పిన్ని',
  Peddamma: 'పెద్దమ్మ',
  Atta: 'అత్త',
  Mavayya: 'మావయ్య',
  Anna: 'అన్న',
  Tammudu: 'తమ్ముడు',
  Akka: 'అక్క',
  Chelli: 'చెల్లి',
  Bava: 'బావ',
  Vadina: 'వదిన',
  Maradalu: 'మరదలు',
  Bavamaridi: 'బావమరిది',
  Koduku: 'కొడుకు',
  Kuthuru: 'కూతురు',
  Manavadu: 'మనవడు',
  Manavaralu: 'మనవరాలు',
  Bharta: 'భర్త',
  Bharya: 'భార్య',
  Alludu: 'అల్లుడు',
  Kodalu: 'కోడలు',
  Menalludu: 'మేనల్లుడు',
  Menakodalu: 'మేనకోడలు',
  Viyyankudu: 'వియ్యంకుడు',
  Viyyapuralu: 'వియ్యపురాలు',
}
export const kinScript = (term: string): string => KIN[term] ?? term
