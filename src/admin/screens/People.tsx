import { actions } from 'astro:actions'
import { useCallback } from 'react'
import type { Role } from '@/shared/roles'
import { attempt, run } from '../data'
import { confirm } from '../feedback'
import { type Item, List } from '../List'
import { RESOURCES } from '../resources'

export function Invites({ role }: { role: Role }) {
  const rowTools = useCallback((doc: Item) => {
    const email = String(doc.email)
    return (
      <div className="flex gap-2">
        <button
          type="button"
          className="button quiet"
          onClick={() =>
            attempt(() => run(actions.admin.resendInvite({ email })), `Invitation on its way to ${email}.`)
          }
        >
          Send again
        </button>
        <button
          type="button"
          className="button quiet"
          onClick={async () => {
            if (
              await confirm(
                'Sign this person out everywhere?',
                `${email} has to sign in again on every device.`,
                'Sign out',
              )
            ) {
              attempt(() => run(actions.admin.revokeSessions({ email })), 'Signed out everywhere.')
            }
          }}
        >
          Sign out
        </button>
      </div>
    )
  }, [])
  return (
    <List
      resource={RESOURCES.invites}
      rowTools={rowTools}
      locked={(doc) =>
        doc.role === 'admin' && role !== 'owner' ? 'Only an owner can change an admin.' : undefined
      }
    >
      <p className="mb-6 max-w-prose">
        Only these addresses can sign in. Deleting one takes away its access at once. Owners are set on the
        server and never appear here.
      </p>
    </List>
  )
}
