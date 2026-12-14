import { actions } from 'astro:actions'
import { EMAIL_DEFAULTS } from '@/shared/email-defaults'
import { EMAIL_TEMPLATES, type EmailTemplate } from '@/shared/schemas'
import { attempt, run, useLoad } from '../data'
import { Form } from '../Form'
import type { FieldDef } from '../resources'
import { Heading, Status, when } from '../ui'

const ABOUT: Record<EmailTemplate, { title: string; words: string }> = {
  invite: { title: 'Invitation', words: 'Goes out when someone is invited.' },
  birthday: {
    title: 'Birthday reminder',
    words: 'You can use {{name}} and {{day}}, which becomes “today” or the number of days.',
  },
  anniversary: { title: 'Anniversary reminder', words: 'You can use {{title}} and {{day}}.' },
  review: { title: 'Answer to something sent in', words: 'You can use {{title}}, {{result}} and {{note}}.' },
}
const FIELDS: FieldDef[] = [
  { name: 'subject', label: 'Subject', kind: 'text' },
  { name: 'body', label: 'Message', kind: 'textarea' },
]

export default function Emails() {
  const { data, error, again } = useLoad(() => run(actions.admin.settings({})))
  const log = useLoad(() => run(actions.admin.emailLog({})))
  const test = async (template: EmailTemplate) => {
    const ok = await attempt(
      () => run(actions.admin.testEmail({ template })),
      'A test is on its way to your own address.',
    )
    if (ok) setTimeout(log.again, 4000)
  }

  return (
    <>
      <Heading title="Emails" />
      <Status ready={data !== null} error={error} retry={again}>
        <div className="divide-y divide-edge border-y border-edge">
          {EMAIL_TEMPLATES.map((name) => {
            const current = data?.emails ?? EMAIL_DEFAULTS
            return (
              <details key={name} className="py-4">
                <summary className="text-xl">{ABOUT[name].title}</summary>
                <p className="my-3">{ABOUT[name].words}</p>
                <Form
                  fields={FIELDS}
                  start={current[name]}
                  onSave={async (values) => {
                    await run(actions.admin.saveEmails({ ...current, [name]: values } as typeof current))
                    await again()
                  }}
                />
                <button type="button" className="button quiet mt-3" onClick={() => test(name)}>
                  Send me the saved version
                </button>
              </details>
            )
          })}
        </div>
      </Status>

      <section className="mt-12">
        <div className="mb-3 flex items-center gap-4">
          <h2 className="text-2xl">Last 50 emails</h2>
          <button type="button" className="button quiet" onClick={log.again}>
            Refresh
          </button>
        </div>
        <Status
          ready={log.data !== null}
          error={log.error}
          retry={log.again}
          empty={log.data?.length === 0 && 'No email has gone out yet.'}
        >
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard */}
          <section className="relative overflow-x-auto" aria-label="Email log" tabIndex={0}>
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Kind</th>
                  <th>To</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {log.data?.map((mail) => (
                  <tr key={mail.id}>
                    <td>{when(mail.createdAt)}</td>
                    <td>{mail.template}</td>
                    <td>{mail.to ?? 'A family member'}</td>
                    <td className={mail.status === 'failed' ? 'error' : ''}>
                      {mail.status}
                      {mail.error && `: ${mail.error}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </Status>
      </section>
    </>
  )
}
