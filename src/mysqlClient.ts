import { ClassLevelInfo, Major, Exam, BankTemplate, Settings, SessionItem, TokenMode } from './types';
import { ASATScheduleItem } from './scheduleData';

export interface DatabaseSyncStatus {
  connected: boolean;
  message: string;
  isTablesConfigured: boolean;
  isSettingsSynced: boolean;
  databaseName?: string;
}

export interface MySqlAllData {
  classes: ClassLevelInfo[] | null;
  majors: Major[] | null;
  exams: Exam[] | null;
  templates: BankTemplate[] | null;
  settings: Settings | null;
  sessions: SessionItem[] | null;
  schedules: ASATScheduleItem[] | null;
  checklists: Record<string, boolean> | null;
  sessionTokens: {
    sessionTokens: Record<number, string>;
    sessionTokensRequired: Record<number, boolean>;
    sessionTokenModes?: Record<number, TokenMode>;
  } | null;
}

const API_BASE = './api.php';

async function callApi<T = any>(
  action: string,
  method: 'GET' | 'POST' = 'GET',
  body?: Record<string, any>
): Promise<T | null> {
  try {
    const url = `${API_BASE}?action=${encodeURIComponent(action)}`;
    const options: RequestInit = {
      method,
      headers: {
        Accept: 'application/json',
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      cache: 'no-store',
      ...(method === 'POST' && body ? { body: JSON.stringify(body) } : {}),
    };

    const res = await fetch(url, options);
    const rawText = await res.text();

    // Jika PHP tidak aktif (misal di Vite dev preview tanpa Apache/PHP),
    // server mengembalikan source PHP atau HTML bukan JSON.
    const trimmed = rawText.trim();
    if (!trimmed) {
      return res.ok ? null : ({ success: false, message: `Server merespons kosong (HTTP ${res.status}).` } as unknown as T);
    }
    if (trimmed.startsWith('<?php') || trimmed.startsWith('<!')) {
      if (res.status === 413) {
        return { success: false, message: 'Ukuran data atau logo terlalu besar untuk server (HTTP 413).' } as unknown as T;
      }
      if (!res.ok && res.status !== 404) {
        return { success: false, message: `Gagal menghubungi API server (HTTP ${res.status}).` } as unknown as T;
      }
      return null;
    }

    const parsed = JSON.parse(trimmed);
    return parsed as T;
  } catch (err) {
    console.warn(`MySQL API (${action}) unavailable:`, err);
    return null;
  }
}

export async function checkMySqlConnection(): Promise<DatabaseSyncStatus> {
  const res = await callApi<{
    success?: boolean;
    connected?: boolean;
    tablesConfigured?: boolean;
    database?: string;
    message?: string;
  }>('ping', 'GET');

  if (!res) {
    return {
      connected: false,
      message: 'API PHP (api.php) tidak aktif di preview lokal. Gunakan penyimpanan lokal, atau unggah hasil build ke Hostinger/cPanel.',
      isTablesConfigured: false,
      isSettingsSynced: false,
    };
  }

  return {
    connected: Boolean(res.connected && res.tablesConfigured),
    message: res.message || (res.connected ? 'Koneksi MySQL aktif' : 'Gagal terhubung ke MySQL'),
    isTablesConfigured: Boolean(res.tablesConfigured),
    isSettingsSynced: Boolean(res.connected && res.tablesConfigured),
    databaseName: res.database,
  };
}

export async function loadAllMySqlData(): Promise<MySqlAllData | null> {
  const res = await callApi<{
    success?: boolean;
    classes?: ClassLevelInfo[];
    majors?: Major[];
    exams?: Exam[];
    templates?: BankTemplate[];
    settings?: Settings | null;
    sessions?: SessionItem[];
    schedules?: ASATScheduleItem[];
    checklists?: Record<string, boolean>;
    sessionTokens?: {
      sessionTokens: Record<number, string>;
      sessionTokensRequired: Record<number, boolean>;
      sessionTokenModes?: Record<number, TokenMode>;
    } | null;
  }>('load_all', 'GET');

  if (!res || !res.success) return null;

  return {
    classes: Array.isArray(res.classes) && res.classes.length > 0 ? res.classes : null,
    majors: Array.isArray(res.majors) && res.majors.length > 0 ? res.majors : null,
    exams: Array.isArray(res.exams) ? res.exams : null,
    templates: Array.isArray(res.templates) ? res.templates : null,
    settings: res.settings || null,
    sessions: Array.isArray(res.sessions) && res.sessions.length > 0 ? res.sessions : null,
    schedules: Array.isArray(res.schedules) && res.schedules.length > 0 ? res.schedules : null,
    checklists: res.checklists || null,
    sessionTokens: res.sessionTokens || null,
  };
}

export async function saveMySqlClasses(classes: ClassLevelInfo[]): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('save_classes', 'POST', { classes });
  return Boolean(res?.success);
}

export async function saveMySqlMajors(majors: Major[]): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('save_majors', 'POST', { majors });
  return Boolean(res?.success);
}

export async function saveMySqlExams(exams: Exam[]): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('save_exams', 'POST', { exams });
  return Boolean(res?.success);
}

export async function saveMySqlTemplates(templates: BankTemplate[]): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('save_templates', 'POST', { templates });
  return Boolean(res?.success);
}

export async function saveMySqlSettingsDetailed(
  settings: Settings
): Promise<{ ok: boolean; offline: boolean; message?: string }> {
  const res = await callApi<{ success?: boolean; message?: string }>('save_settings', 'POST', { settings });
  if (!res) {
    return {
      ok: false,
      offline: true,
      message: 'API PHP/MySQL tidak merespons. Periksa koneksi internet atau server hosting.'
    };
  }
  if (res.success) {
    return { ok: true, offline: false };
  }
  return {
    ok: false,
    offline: false,
    message: res.message || 'Gagal menyimpan pengaturan sistem ke database MySQL.'
  };
}

export async function saveMySqlSettings(settings: Settings): Promise<boolean> {
  const result = await saveMySqlSettingsDetailed(settings);
  return result.ok;
}

export async function saveMySqlSessions(sessions: SessionItem[]): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('save_sessions', 'POST', { sessions });
  return Boolean(res?.success);
}

export async function deleteMySqlSession(
  sessionId: number,
  remainingSessions: SessionItem[],
  remainingTokens: Record<number, string>,
  remainingRequired: Record<number, boolean>,
  remainingExams?: Exam[],
  remainingModes?: Record<number, TokenMode>
): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('delete_session', 'POST', {
    sessionId,
    remainingSessions,
    remainingTokens,
    remainingRequired,
    ...(remainingModes ? { remainingModes } : {}),
    remainingExams,
  });
  return Boolean(res?.success);
}

export async function saveMySqlSessionTokens(
  sessionTokens: Record<number, string>,
  sessionTokensRequired: Record<number, boolean>,
  sessionTokenModes?: Record<number, TokenMode>
): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('save_session_tokens', 'POST', {
    sessionTokens,
    sessionTokensRequired,
    ...(sessionTokenModes ? { sessionTokenModes } : {}),
  });
  return Boolean(res?.success);
}

export async function verifyMySqlToken(
  sessionId: number,
  token: string
): Promise<{ valid: boolean; mode?: TokenMode; remainingSeconds?: number } | null> {
  const res = await callApi<{
    success?: boolean;
    valid?: boolean;
    mode?: TokenMode;
    remainingSeconds?: number;
  }>('verify_token', 'POST', { sessionId, token });

  if (!res || !res.success) return null;
  return {
    valid: Boolean(res.valid),
    mode: res.mode,
    remainingSeconds: typeof res.remainingSeconds === 'number' ? res.remainingSeconds : undefined,
  };
}

export async function fetchMySqlAutoTokens(
  adminPassword: string,
  sessionIds: number[]
): Promise<{ tokens: Record<number, string>; remainingSeconds: number; serverTime: number; slot: number } | null> {
  const res = await callApi<{
    success?: boolean;
    tokens?: Record<string, string>;
    remainingSeconds?: number;
    serverTime?: number;
    slot?: number;
  }>('get_auto_tokens', 'POST', { adminPassword, sessionIds });

  if (!res || !res.success || !res.tokens) return null;
  const normalizedTokens: Record<number, string> = {};
  Object.entries(res.tokens).forEach(([k, v]) => {
    const numKey = Number(k);
    if (!Number.isNaN(numKey) && typeof v === 'string') {
      normalizedTokens[numKey] = v;
    }
  });
  return {
    tokens: normalizedTokens,
    remainingSeconds: typeof res.remainingSeconds === 'number' ? res.remainingSeconds : 300,
    serverTime: typeof res.serverTime === 'number' ? res.serverTime : Math.floor(Date.now() / 1000),
    slot: typeof res.slot === 'number' ? res.slot : 0,
  };
}

export async function saveMySqlSchedules(schedules: ASATScheduleItem[]): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('save_schedules', 'POST', { schedules });
  return Boolean(res?.success);
}

export async function deleteMySqlSchedule(
  scheduleId: string,
  remainingSchedules: ASATScheduleItem[]
): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('delete_schedule', 'POST', {
    scheduleId,
    remainingSchedules,
  });
  return Boolean(res?.success);
}

export async function saveMySqlChecklists(checkedSchedules: Record<string, boolean>): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('save_checklists', 'POST', { checkedSchedules });
  return Boolean(res?.success);
}

export async function pushAllLocalToMySql(payload: {
  classes: ClassLevelInfo[];
  majors: Major[];
  exams: Exam[];
  templates: BankTemplate[];
  settings: Settings;
  sessions: SessionItem[];
  sessionTokens: Record<number, string>;
  sessionTokensRequired: Record<number, boolean>;
  sessionTokenModes?: Record<number, TokenMode>;
  checkedSchedules: Record<string, boolean>;
  schedules: ASATScheduleItem[];
}): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('push_all', 'POST', payload);
  return Boolean(res?.success);
}

export async function clearAllMySqlData(): Promise<boolean> {
  const res = await callApi<{ success?: boolean }>('clear_all', 'POST', {});
  return Boolean(res?.success);
}
