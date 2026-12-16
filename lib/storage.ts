import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeLegacyInspection } from './equipment-check';
import type { Session } from './types';

const SESSION_KEY = '@fuel_changeover_session_v2';

export async function saveSession(session: Session): Promise<void> {
  const updated = { ...session, updatedAt: new Date().toISOString() };
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(updated));
}

export async function loadSession(): Promise<Session | null> {
  try {
    const data = await AsyncStorage.getItem(SESSION_KEY);
    if (!data) return null;
    const session = JSON.parse(data) as Session;
    if (!session.inspections) return session;
    const inspections = { ...session.inspections };
    let changed = false;
    for (const [name, inspection] of Object.entries(inspections)) {
      const next = normalizeLegacyInspection(inspection);
      if (next && next !== inspection) {
        inspections[name] = next;
        changed = true;
      }
    }
    return changed ? { ...session, inspections } : session;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_KEY);
}
