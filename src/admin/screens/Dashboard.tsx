import { actions } from 'astro:actions'
import type { Role } from '@/shared/roles'
import { run, useLoad } from '../data'
import { bytes, Heading, ScreenLink, Status, sentence, when } from '../ui'

const away = (days: number) => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`)
const VERBS = { create: 'added', update: 'changed', delete: 'deleted', restore: 'restored' }

export default function Dashboard({ role }: { role: Role }) {
  const { data, error, again } = useLoad(() => run(actions.admin.dashboard({})))
  const waiting = data ? Object.values(data.pending).reduce((sum, count) => sum + count, 0) : 0
  return (
    <>
      <Heading title="Dashboard" />
      <Status ready={data !== null} error={error} retry={again}>
        {data && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[3fr_2fr]">
            <div className="space-y-10">
              <section className="border-l-4 border-kumkum pl-4">
                <h2 className="text-2xl">Waiting for you</h2>
                {waiting === 0 ? (
                  <p className="mt-2">Nothing is waiting for approval.</p>
                ) : (
                  <p className="mt-2">
                    {Object.entries(data.pending)
                      .filter(([, count]) => count > 0)
                      .map(([name, count]) => `${name}: ${count}`)
                      .join(', ')}
                    .{' '}
                    <ScreenLink to="approvals" className="link">
                      Go through them
                    </ScreenLink>
                  </p>
                )}
              </section>
              <section>
                <h2 className="text-2xl">Coming up</h2>
                {data.upcoming.length === 0 ? (
                  <p className="mt-2">No dates in the next 45 days. Festival dates are entered each year.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-edge">
                    {data.upcoming.map((item) => (
                      <li key={`${item.id}${item.date}`} className="flex justify-between gap-4 py-2">
                        <span>{item.title}</span>
                        <span className="label">{away(item.daysAway)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {(role === 'admin' || role === 'owner') && (
                <section>
                  <h2 className="text-2xl">Latest changes</h2>
                  {data.activity.length === 0 ? (
                    <p className="mt-2">No changes recorded yet.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-edge">
                      {data.activity.map((entry) => (
                        <li key={entry.id} className="py-2">
                          {entry.title} {VERBS[entry.change]} in {sentence(entry.collection)}{' '}
                          <span className="label block">{when(entry.at)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <ScreenLink to="audit" className="link mt-3 inline-block">
                    Full audit log
                  </ScreenLink>
                </section>
              )}
            </div>
            <section>
              <h2 className="text-2xl">On the site</h2>
              <dl className="mt-3 divide-y divide-edge">
                {Object.entries(data.counts).map(([name, count]) => (
                  <div key={name} className="flex items-baseline justify-between py-2">
                    <dt>{name}</dt>
                    <dd className="text-2xl">{count}</dd>
                  </div>
                ))}
                <div className="flex items-baseline justify-between py-2">
                  <dt>Storage used</dt>
                  <dd>{data.storageBytes === null ? 'Measured each night' : bytes(data.storageBytes)}</dd>
                </div>
              </dl>
            </section>
          </div>
        )}
      </Status>
    </>
  )
}
