import { areAllNodesComplete, shouldAutoArchiveSession } from './changeover-progress';
import { appendHistory, type HistoryRecord } from './history';
import { copyPhotosToHistory } from './photos';
import { clearSession } from './storage';
import type { Session } from './types';

let archivePromise: Promise<HistoryRecord> | null = null;

export function sessionRecordId(session: Session): string {
  const startedAt = new Date(session.createdAt).getTime();
  return `flow-${Number.isFinite(startedAt) ? startedAt : session.createdAt}`;
}

export function canArchiveSession(session: Session): boolean {
  return areAllNodesComplete(session);
}

export function shouldAutoArchive(session: Session, now = Date.now()): boolean {
  return shouldAutoArchiveSession(session, now);
}

/** 归档完整流程并清除当前会话；稳定 ID 保证重复调用不会产生重复记录。 */
export async function archiveSession(
  session: Session,
  completedAt = new Date().toISOString(),
): Promise<HistoryRecord> {
  if (archivePromise) return archivePromise;

  archivePromise = (async () => {
    const id = sessionRecordId(session);
    const archivedPhotos = session.bdnPhotoUri
      ? (await copyPhotosToHistory(id, [session.bdnPhotoUri])).filter(Boolean)
      : [];
    const archivedSession: Session = {
      ...session,
      bdnPhotoUri: archivedPhotos[0],
      completed: true,
    };
    const record: HistoryRecord = {
      id,
      startedAt: session.createdAt,
      completedAt,
      durationMs: Math.max(
        0,
        new Date(completedAt).getTime() - new Date(session.createdAt).getTime(),
      ),
      photoUris: archivedPhotos,
      theoreticalHours: session.formulaParams.T,
      formulaParams: session.formulaParams,
      stepRecords: session.inspections,
      session: archivedSession,
    };
    await appendHistory(record);
    await clearSession();
    return record;
  })();

  try {
    return await archivePromise;
  } finally {
    archivePromise = null;
  }
}
