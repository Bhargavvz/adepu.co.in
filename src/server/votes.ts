import type { Viewer } from '@/shared/roles'
import { db } from './firebase'

export async function votedPolls(viewer: Viewer | null): Promise<Set<string>> {
  if (!viewer) return new Set()
  const votes = await db.collection('pollVotes').where('uid', '==', viewer.uid).get()
  return new Set(votes.docs.map((vote) => vote.get('pollId') as string))
}
