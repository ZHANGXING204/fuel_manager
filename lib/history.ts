import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeLegacyInspection } from './equipment-check';
import { removeSavedPdf, clearSavedPdfs } from './pdf-store';
import { deleteAllHistoryPhotos, deleteHistoryPhotos } from './photos';
import type { FormulaParams, Session } from './types';

const HISTORY_KEY = '@fuel_changeover_history';

/**
 * 本地持久化的历史记录。旧版本记录可能不包含完整会话快照。
 */
export interface HistoryRecord {
  /** 本地唯一 ID */
  id: string;
  /** 填报开始时间（session.createdAt） */
  startedAt: string;
  /** 提交完成时间 */
  completedAt: string;
  /** 填写用时（毫秒） */
  durationMs: number;
  /** 已复制到 documents/history/<id>/ 下的图片 URI 列表 */
  photoUris: string[];
  /** 理论换油小时数 */
  theoreticalHours?: number;
  /** 公式参数快照 */
  formulaParams: FormulaParams;
  /** 步骤记录快照（兼容旧数据，可能不存在） */
  stepRecords?: Record<string, unknown>;
  /** 归档时的完整流程快照 */
  session?: Session;
}

/**
 * 读取所有历史记录。存储损坏时返回空数组。
 */
export async function loadHistory(): Promise<HistoryRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as HistoryRecord[]).map((record) => {
      const inspections = record.session?.inspections;
      if (!record.session || !inspections) return record;
      const nextInspections = { ...inspections };
      let changed = false;
      for (const [name, inspection] of Object.entries(nextInspections)) {
        const next = normalizeLegacyInspection(inspection);
        if (next && next !== inspection) {
          nextInspections[name] = next;
          changed = true;
        }
      }
      return changed
        ? { ...record, session: { ...record.session, inspections: nextInspections } }
        : record;
    });
  } catch {
    return [];
  }
}

/**
 * 直接覆盖写入整份历史记录列表。
 */
export async function saveHistory(list: HistoryRecord[]): Promise<void> {
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(list));
}

/**
 * 追加一条历史记录。若 id 已存在则覆盖之，防止同一 submissionId 被重复插入。
 */
export async function appendHistory(record: HistoryRecord): Promise<void> {
  const list = await loadHistory();
  const filtered = list.filter((r) => r.id !== record.id);
  filtered.push(record);
  await saveHistory(filtered);
}

/**
 * 删除一条历史记录，并同步清理其关联的本地图片目录。
 */
export async function deleteHistory(id: string): Promise<void> {
  const list = await loadHistory();
  const rest = list.filter((r) => r.id !== id);
  await saveHistory(rest);
  await Promise.all([deleteHistoryPhotos(id), removeSavedPdf(id)]);
}

/**
 * 按 id 查找单条历史记录，找不到返回 null。
 */
export async function getHistoryById(
  id: string,
): Promise<HistoryRecord | null> {
  const list = await loadHistory();
  return list.find((r) => r.id === id) ?? null;
}

/**
 * 一键清空所有历史记录及其关联图片目录。
 */
export async function clearAllHistory(): Promise<void> {
  await AsyncStorage.removeItem(HISTORY_KEY);
  await Promise.all([deleteAllHistoryPhotos(), clearSavedPdfs()]);
}
