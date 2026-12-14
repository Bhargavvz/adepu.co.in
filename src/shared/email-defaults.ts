import type { EmailSettings } from './schemas'

/** Used until an admin saves their own wording. {{name}} and friends are filled in when the email goes out. */
export const EMAIL_DEFAULTS: EmailSettings = {
  invite: {
    subject: 'Your place on the Adepu family site',
    body: 'You have been invited to the Adepu family site: our photos, stories, family tree and birthdays, kept for us only.\n\nSign in with this email address. Use Google, or ask for a sign-in link. There is no password to remember.',
  },
  birthday: {
    subject: '{{name}}’s birthday is {{day}}',
    body: '{{name}}’s birthday is {{day}}.\n\nYou can leave a wish on the wishes wall.',
  },
  anniversary: {
    subject: '{{title}} is {{day}}',
    body: '{{title}} is {{day}}.\n\nYou can leave a wish on the wishes wall.',
  },
  review: {
    subject: 'About what you sent: {{title}}',
    body: 'Thank you for adding to the family site. “{{title}}” was {{result}}.\n\n{{note}}',
  },
}
