import { initializeApp } from 'firebase-admin/app'
import { setGlobalOptions } from 'firebase-functions'

initializeApp()
// Mumbai, next to Firestore. maxInstances caps the bill if something runs away.
setGlobalOptions({ region: 'asia-south1', maxInstances: 5 })

export { auditTrail } from './audit'
export { nightlyBackup, runBackupJob } from './backup'
export { unsealCapsules } from './capsules'
export { sendMail } from './mail'
export { onMediaUploaded } from './media'
export { dailyReminders } from './reminders'
export { syncRoles } from './roles'
