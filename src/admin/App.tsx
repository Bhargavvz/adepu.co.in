import { type ComponentType, lazy, Suspense, useEffect, useState } from 'react'
import { ROLES, type Role } from '@/shared/roles'
import './admin.css'
import { Feedback } from './feedback'
import { RESOURCES, type Resource, type ResourceName } from './resources'
import { go, ScreenLink, useScreen } from './ui'

const people = () => import('./screens/People')
const content = () => import('./screens/Content')
const system = () => import('./screens/System')

const Dashboard = lazy(() => import('./screens/Dashboard'))
const Relationships = lazy(() => import('./screens/Relationships'))
const Invites = lazy(() => people().then((m) => ({ default: m.Invites })))
const Approvals = lazy(() => import('./screens/Approvals'))
const Media = lazy(() => import('./screens/Media'))
const Stories = lazy(() => content().then((m) => ({ default: m.Stories })))
const Capsules = lazy(() => content().then((m) => ({ default: m.Capsules })))
const Polls = lazy(() => content().then((m) => ({ default: m.Polls })))
const Homepage = lazy(() => content().then((m) => ({ default: m.Homepage })))
const Emails = lazy(() => import('./screens/Emails'))
const Audit = lazy(() => system().then((m) => ({ default: m.Audit })))
const Trash = lazy(() => system().then((m) => ({ default: m.Trash })))
const Backups = lazy(() => system().then((m) => ({ default: m.Backups })))
const Settings = lazy(() => system().then((m) => ({ default: m.Settings })))
const List = lazy(() => import('./List').then((m) => ({ default: m.List })))

interface Screen {
  path: string
  label: string
  role?: Role
  show?: ComponentType<{ role: Role }>
  resource?: ResourceName
}

const MENU: { title: string; screens: Screen[] }[] = [
  {
    title: 'Today',
    screens: [
      { path: '', label: 'Dashboard', show: Dashboard },
      { path: 'approvals', label: 'Approvals', show: Approvals },
      { path: 'homepage', label: 'Home page', show: Homepage },
    ],
  },
  {
    title: 'People',
    screens: [
      { path: 'members', label: 'Members', role: 'admin', resource: 'members' },
      { path: 'relationships', label: 'Relationships', role: 'admin', show: Relationships },
      { path: 'branches', label: 'Branches', role: 'admin', resource: 'branches' },
      { path: 'invites', label: 'Invites and roles', role: 'admin', show: Invites },
    ],
  },
  {
    title: 'Content',
    screens: [
      { path: 'media', label: 'Photos and videos', show: Media },
      { path: 'albums', label: 'Albums', resource: 'albums' },
      { path: 'events', label: 'Events', resource: 'events' },
      { path: 'festivals', label: 'Festival dates', resource: 'festivalDates' },
      { path: 'stories', label: 'Stories', show: Stories },
      { path: 'recipes', label: 'Recipes', resource: 'recipes' },
      { path: 'achievements', label: 'Achievements', resource: 'achievements' },
      { path: 'archive', label: 'Archive', resource: 'archiveItems' },
      { path: 'capsules', label: 'Time capsules', show: Capsules },
      { path: 'quiz', label: 'Quiz', resource: 'quizQuestions' },
      { path: 'polls', label: 'Polls', show: Polls },
    ],
  },
  {
    title: 'Site',
    screens: [
      { path: 'emails', label: 'Emails', role: 'admin', show: Emails },
      { path: 'audit', label: 'Audit log', role: 'admin', show: Audit },
      { path: 'trash', label: 'Trash', role: 'admin', show: Trash },
      { path: 'backups', label: 'Backups and export', role: 'owner', show: Backups },
      { path: 'settings', label: 'Settings', role: 'admin', show: Settings },
    ],
  },
]
const JUMPS: Record<string, string> = {
  d: '',
  a: 'approvals',
  p: 'media',
  s: 'stories',
  m: 'members',
  e: 'events',
}

export default function App({ role, email }: { role: Role; email: string }) {
  const path = useScreen()
  const [menu, setMenu] = useState(false)
  const allowed = (screen: Screen) => ROLES.indexOf(role) >= ROLES.indexOf(screen.role ?? 'editor')
  const groups = MENU.map((group) => ({ ...group, screens: group.screens.filter(allowed) })).filter(
    (g) => g.screens.length,
  )
  const screen = groups.flatMap((group) => group.screens).find((s) => s.path === path)

  // biome-ignore lint/correctness/useExhaustiveDependencies: closes the menu whenever the screen changes
  useEffect(() => {
    setMenu(false)
    document.title = `${screen?.label ?? 'Admin'} · Admin`
  }, [path])

  useEffect(() => {
    let jump = 0
    const press = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (target.closest('input, textarea, select, [contenteditable="true"], dialog')) return
      if (Date.now() - jump < 1000 && event.key in JUMPS) go(JUMPS[event.key] as string)
      else if (event.key === 'n') window.dispatchEvent(new Event('admin:new'))
      else if (event.key === '/') document.querySelector<HTMLElement>('[data-filter]')?.focus()
      else if (event.key === 'g') {
        jump = Date.now()
        return
      } else return
      jump = 0
      event.preventDefault()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  const Show = screen?.show
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15rem_1fr]">
      <div className="border-b border-edge bg-sheet p-4 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 lg:mb-6">
          <a href="/home" className="link">
            Back to the site
          </a>
          <button
            type="button"
            className="button quiet lg:hidden"
            aria-expanded={menu}
            aria-controls="admin-menu"
            onClick={() => setMenu(!menu)}
          >
            Menu
          </button>
        </div>
        <nav
          id="admin-menu"
          aria-label="Admin"
          className={`${menu ? '' : 'hidden'} lg:sticky lg:top-4 lg:block`}
        >
          {groups.map((group) => (
            <div key={group.title} className="mt-4">
              <h2 className="label">{group.title}</h2>
              <ul>
                {group.screens.map((item) => (
                  <li key={item.path}>
                    <ScreenLink
                      to={item.path}
                      className="flex min-h-11 items-center border-l-4 border-transparent pl-3 aria-[current]:border-kumkum aria-[current]:font-semibold lg:min-h-9"
                    >
                      {item.label}
                    </ScreenLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="label mt-6 break-all">
            {email}, {role}
          </p>
          <details className="label mt-3 hidden lg:block">
            <summary>Keyboard shortcuts</summary>
            <ul className="mt-2 space-y-1">
              <li>n: add an entry</li>
              <li>/: filter the list</li>
              <li>Ctrl+S: save</li>
              <li>g then d, a, p, s, m, e: dashboard, approvals, photos, stories, members, events</li>
            </ul>
          </details>
        </nav>
      </div>
      <div className="min-w-0 p-4 pb-24 sm:p-8">
        <Suspense fallback={<p role="status">Loading…</p>}>
          {Show ? (
            <Show role={role} />
          ) : screen?.resource ? (
            <List key={screen.resource} resource={RESOURCES[screen.resource] as Resource} />
          ) : (
            <p>There is no screen here, or your role does not include it.</p>
          )}
        </Suspense>
      </div>
      <Feedback />
    </div>
  )
}
