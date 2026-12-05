import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from './types';

const SESSION_KEY = '@fuel_changeover_session_v2';

export async function saveSession(session: Session): Promise<void> {
  const updated = { ...session, updatedAt: new Date().toISOString() };
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(updated));
}

export async function loadSession(): Promise<Session | null> {
  try {
    const data = await AsyncStorage.getItem(SESSION_KEY);
    return data ? (JSON.parse(data) as Session) : null;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_KEY);
}
