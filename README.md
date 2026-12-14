# The Adepu Family

The private family site at [adepu.co.in](https://adepu.co.in): the tree, photos, stories, recipes and dates of the Adepu family. Visitors see a short introduction. Everything else needs an invitation.

Built with Astro, React (only in the admin, tree, search and photo viewer), Tailwind and Firebase, hosted on Vercel.

## Privacy rules that the code enforces

- Nothing is public until an admin marks it public.
- People in the third generation can never be public, nor can photos they are tagged in.
- Keep land records, ID papers, phone numbers and home addresses off the site.
- Keep this repository private. `src/shared/seed-data.ts` holds the family's names and birthdays.

## Run it on your computer

You need Node 24, pnpm 12 and Java 21 or newer (for the Firebase emulators). No Firebase account is needed.

```sh
pnpm install
cp .env.example .env
pnpm --filter functions build
pnpm dev:all
```

In a second terminal, fill the local database once it is running:

```sh
pnpm seed
```

Open http://localhost:4321. The emulator dashboard is at http://localhost:4000. To sign in, choose "email link": the link appears in the terminal running the emulators. The local owner is `owner@example.com`, from `.env`.

| Command                             | What it does                                            |
| ----------------------------------- | ------------------------------------------------------- |
| `pnpm lint`, `pnpm format`          | Check or fix the code style                             |
| `pnpm typecheck`                    | Types, for the site and the functions                   |
| `pnpm test`                         | Unit tests                                              |
| `pnpm test:rules`                   | Firestore and Storage rules, in the emulators           |
| `pnpm build:local && pnpm test:e2e` | Browser tests and accessibility, on a production build  |
| `pnpm test:lighthouse`              | Speed, accessibility and SEO scores of the public pages |

## Where things are

| Folder                             | Contents                                                                                |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| `src/pages`                        | One file per page. Every page also exists under `/te` in Telugu                         |
| `src/admin`                        | The admin app at `/admin`. `resources.ts` describes most screens                        |
| `src/shared`                       | Rules and data shapes used by the site, the admin and the functions                     |
| `src/server`, `src/actions`        | Server code. All reads go through `canSee()` in `src/shared/permissions.ts`             |
| `functions`                        | Cloud Functions: photo processing, emails, reminders, audit log, backups, time capsules |
| `firestore.rules`, `storage.rules` | A second lock, for anyone who talks to Firebase directly                                |

## Put it online

### 1. Firebase

1. Create a project on the **Blaze** plan. Cloud Functions need it. A site this size should cost little, so set a budget: Google Cloud console > Billing > Budgets & alerts > Create budget. Choose a monthly amount with email alerts at 50%, 90% and 100%. **A budget only warns. It does not stop spending.**
2. Authentication: turn on **Google** and **Email link**. Under Settings > Authorised domains add `adepu.co.in`.
3. Create Firestore and Storage in `asia-south1` (Mumbai).
4. Project settings > General: add a web app and note its configuration.
5. App Check: register the web app with **reCAPTCHA Enterprise** for `adepu.co.in`. Turn on enforcement for Firestore, Storage and Authentication after the first real sign-in works.
6. Project settings > Service accounts: create a key. Turn it into one line:

   ```sh
   node -p "require('fs').readFileSync('key.json').toString('base64')"
   ```

   Store the result in Vercel only, then delete the file.

### 2. Storage for backups

Make a second bucket in `asia-south1`, for example `your-project-backups`, closed to the public. Give the service accounts access:

- the functions' account: **Cloud Datastore Import Export Admin** on the project and **Storage Object Admin** on the backup bucket
- `service-PROJECT_NUMBER@gcp-sa-firestore.iam.gserviceaccount.com`: **Storage Object Admin** on the backup bucket

### 3. Email

In [Resend](https://resend.com), add the domain `adepu.co.in` and copy the DNS records it shows to the domain's DNS. Wait until it says verified, then make an API key with sending access only. Emails come from `family@adepu.co.in`.

### 4. Rules and functions

```sh
pnpm exec firebase login
pnpm exec firebase functions:secrets:set RESEND_API_KEY --project YOUR_PROJECT
pnpm exec firebase deploy --project YOUR_PROJECT
```

The first deploy asks for `OWNER_EMAILS` and `BACKUP_BUCKET`. Use exactly the same owners as in Vercel.

Expired sign-in tokens in `sessions` are removed by a TTL policy, which is part of `firestore.indexes.json`.

### 5. Vercel

Import the repository and add the variables from `.env.example`:

| Variable                                       | Value                                       |
| ---------------------------------------------- | ------------------------------------------- |
| `OWNER_EMAILS`                                 | At least two addresses, separated by commas |
| `PUBLIC_FIREBASE_*`                            | From the web app configuration              |
| `FIREBASE_SERVICE_ACCOUNT`                     | The one-line key. Mark it sensitive         |
| `PUBLIC_RECAPTCHA_SITE_KEY`                    | The reCAPTCHA Enterprise site key           |
| `PUBLIC_SENTRY_DSN`, `PUBLIC_PLAUSIBLE_DOMAIN` | Optional                                    |

On Windows, `pnpm build` stops at its last step with a symlink error unless Developer Mode is on. Vercel builds on Linux, so this does not affect it. Use `pnpm build:local` on your computer.

Leave `PUBLIC_USE_EMULATORS` out. The build stops if it is on.

Add `adepu.co.in` under Settings > Domains and set the DNS records Vercel shows at the registrar. Keep the Resend records.

### 6. Fill in the family

With the real values in `.env`:

```sh
pnpm seed -- --live YOUR_PROJECT
```

It never touches entries that already exist, so it is safe to run twice. Then sign in as an owner and go to `/admin`.

## Owners and everyone else

Owners come from `OWNER_EMAILS` only, so nobody can remove them from inside the site. To add or remove one, change the variable in Vercel, redeploy, change it for the functions too, and deploy those. Use accounts with two-step verification.

Everyone else is invited under **Admin > Invites and roles**.

| Role   | Can do                                                           |
| ------ | ---------------------------------------------------------------- |
| Member | Read, upload, send stories and wishes, vote, edit their own page |
| Editor | Also edit content and approve what members send                  |
| Admin  | Also manage people, relationships, invites, emails and settings  |
| Owner  | Also make admins, back up, restore and export                    |

## Each year

Festival dates follow the panchangam and move every year. Add them under **Admin > Festival dates**. The site changes its colours around those days.

## Things the family can add

- `public/fonts/family-hand.woff2`: a font made from someone's handwriting. The next build uses it for margin notes. Until then an italic stands in.
- A finished logo. The tree and icons are drawn in `src/lib/tree-art.ts` and `src/lib/icon-art.ts`.
- Telugu wording in `src/i18n/te.ts`. It needs a careful read by someone in the family.

## If something goes wrong

- **Deleted by mistake:** Admin > Trash, within 30 days.
- **Lost more than that:** Admin > Backups and export. A backup is made every night and kept for 30 days. Photo files are not part of it. Turn on Object Versioning or soft delete for the main bucket to protect them.
- **Someone lost a phone:** Admin > Invites and roles > Sign out.
- **A photo stays on "Getting ready":** open it in the admin and choose "Try again", then look at `pnpm exec firebase functions:log`.
