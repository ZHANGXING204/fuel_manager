import { isInspectionComplete } from '@/lib/equipment-check';
import type { Session } from '@/lib/types';

export type SetupStage = 'formula' | 'keyNodes' | 'fuelSystem';

export function isSetupStageComplete(
  session: Session | null,
  stage: SetupStage,
): boolean {
  if (!session) return false;
  if (stage === 'formula') return !!session.formulaParams;
  if (stage === 'keyNodes') {
    const config = session.keyNodes;
    return !!config &&
      config.count >= 6 &&
      config.names.length === config.count &&
      config.times.length === config.count;
  }
  return !!session.fuelSystem;
}

export function canAccessSetupStage(
  session: Session | null,
  stage: SetupStage,
): boolean {
  if (stage === 'formula') return true;
  if (stage === 'keyNodes') return isSetupStageComplete(session, 'formula');
  return isSetupStageComplete(session, 'keyNodes');
}

export function getSetupStageBlockMessage(stage: SetupStage): string {
  if (stage === 'keyNodes') return '请先完成换油时间设置。';
  if (stage === 'fuelSystem') return '请先完成关键节点设置。';
  return '请先完善船舶信息。';
}

export function isNodeComplete(session: Session, nodeIndex: number): boolean {
  const name = session.keyNodes?.names[nodeIndex];
  if (!name || !session.inspectionCompletedAt?.[name]) return false;
  return isInspectionComplete(
    session.inspections?.[name],
    !!session.bdnPhotoUri,
    nodeIndex === 0,
  );
}

export function getFirstIncompleteNodeIndex(session: Session): number {
  const names = session.keyNodes?.names ?? [];
  const index = names.findIndex((_, nodeIndex) => !isNodeComplete(session, nodeIndex));
  return index === -1 ? names.length : index;
}

export function areAllNodesComplete(session: Session): boolean {
  const names = session.keyNodes?.names ?? [];
  return names.length > 0 && names.every((_, index) => isNodeComplete(session, index));
}

export function getFlowEndAt(session: Session): Date {
  const finalNodeHours = Math.max(0, ...(session.keyNodes?.times ?? []));
  return dateAfterHours(
    session.createdAt,
    Math.max(session.formulaParams.T, finalNodeHours),
  );
}

export function shouldAutoArchiveSession(session: Session, now = Date.now()): boolean {
  return areAllNodesComplete(session) && getFlowEndAt(session).getTime() <= now;
}

export function canAccessNode(session: Session | null, nodeIndex: number): boolean {
  if (!session || !isSetupStageComplete(session, 'fuelSystem')) return false;
  const names = session.keyNodes?.names ?? [];
  if (nodeIndex < 0 || nodeIndex >= names.length) return false;
  return names.slice(0, nodeIndex).every((_, index) => isNodeComplete(session, index));
}

export function getNodeCompletedAt(
  session: Session,
  nodeIndex: number,
): string | undefined {
  const name = session.keyNodes?.names[nodeIndex];
  if (!name || !isNodeComplete(session, nodeIndex)) return undefined;
  return session.inspectionCompletedAt?.[name] ?? session.updatedAt;
}

export function dateAfterHours(startedAt: string, hours: number): Date {
  return new Date(new Date(startedAt).getTime() + hours * 3600000);
}

export function elapsedHours(startedAt: string, now = Date.now()): string {
  const start = new Date(startedAt).getTime();
  if (Number.isNaN(start)) return '0.0';
  return Math.max(0, (now - start) / 3600000).toFixed(1);
}
