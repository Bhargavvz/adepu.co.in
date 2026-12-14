import { render } from '@react-email/render'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { logger } from 'firebase-functions'
import { onDocumentCreated } from 'firebase-functions/firestore'
import { Body, Button, Container, Head, Heading, Hr, Html, Preview, Text } from 'react-email'
import { Resend } from 'resend'
import { EMAIL_DEFAULTS } from '../../src/shared/email-defaults'
import { EMAIL_TEMPLATES, type EmailTemplate, emailSettings } from '../../src/shared/schemas'
import { isEmulator, RESEND_API_KEY, SENDER, SITE } from './config'

type Vars = Record<string, string>
const fill = (text: string, vars: Vars) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => vars[name] ?? '')

const serif = 'Georgia, "Times New Roman", serif'
const sans = 'Arial, Helvetica, sans-serif'

function Letter({ subject, body }: { subject: string; body: string }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{subject}</Preview>
      <Body
        style={{ background: '#f6f0e4', color: '#1f1a14', fontFamily: sans, margin: 0, padding: '32px 16px' }}
      >
        <Container style={{ maxWidth: 520, background: '#fffdf8', border: '1px solid #d9cdb8', padding: 32 }}>
          <Text style={{ fontFamily: serif, fontSize: 30, lineHeight: '32px', margin: 0, color: '#6e4d32' }}>
            Adepu <span lang="te">ఆదెపు</span>
          </Text>
          <Hr style={{ borderColor: '#d9cdb8', margin: '20px 0' }} />
          <Heading
            as="h1"
            style={{ fontFamily: serif, fontWeight: 400, fontSize: 24, lineHeight: '30px', margin: 0 }}
          >
            {subject}
          </Heading>
          {body
            .split(/\n\s*\n/)
            .filter((paragraph) => paragraph.trim())
            .map((paragraph) => (
              <Text key={paragraph} style={{ fontSize: 16, lineHeight: '26px' }}>
                {paragraph}
              </Text>
            ))}
          <Button
            href={`${SITE}/home`}
            style={{
              background: '#6e4d32',
              color: '#f6f0e4',
              padding: '12px 20px',
              fontSize: 16,
              borderRadius: 2,
            }}
          >
            Open the family site
          </Button>
        </Container>
      </Body>
    </Html>
  )
}

/** Everything the site sends goes through mailQueue, so admins can see what left and what failed. */
export const sendMail = onDocumentCreated(
  { document: 'mailQueue/{id}', secrets: [RESEND_API_KEY] },
  async (event) => {
    const mail = event.data
    if (!mail) return
    const settle = (status: string, error?: string) =>
      mail.ref.update({ status, ...(error && { error }), settledAt: FieldValue.serverTimestamp() })

    try {
      const template = mail.get('template') as EmailTemplate
      if (!EMAIL_TEMPLATES.includes(template)) return void (await settle('failed', 'Unknown template'))
      const toUid: unknown = mail.get('toUid')
      const to =
        (mail.get('to') as string | undefined) ??
        (typeof toUid === 'string'
          ? (
              await getAuth()
                .getUser(toUid)
                .catch(() => null)
            )?.email
          : undefined)
      if (!to) return void (await settle('failed', 'No email address'))

      const saved = emailSettings.safeParse(
        (await getFirestore().collection('settings').doc('emails').get()).data()?.templates,
      )
      const { subject, body } = (saved.success ? saved.data : EMAIL_DEFAULTS)[template]
      const vars = (mail.get('vars') ?? {}) as Vars
      const letter = { subject: fill(subject, vars), body: fill(body, vars) }

      const key = RESEND_API_KEY.value()
      if (isEmulator || !key) return void (await settle('skipped', 'No email is sent from the emulator'))
      const { error } = await new Resend(key).emails.send(
        {
          from: SENDER,
          to,
          subject: letter.subject,
          html: await render(<Letter {...letter} />),
          text: await render(<Letter {...letter} />, { plainText: true }),
        },
        // Firestore may deliver this event twice. Resend then drops the second copy.
        { idempotencyKey: event.params.id },
      )
      await (error ? settle('failed', error.message) : settle('sent'))
    } catch (error) {
      logger.error('Email failed', { id: event.params.id, error })
      await settle('failed', error instanceof Error ? error.message : 'Unknown error')
    }
  },
)
