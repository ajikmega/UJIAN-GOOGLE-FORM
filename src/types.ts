export type ClassLevel = 'X' | 'XI' | 'XII';

export interface ClassLevelInfo {
  id: string; // e.g. kelas-10
  name: string; // e.g. KELAS X
  code: ClassLevel;
}

export interface Major {
  id: string; // e.g. 'AK'
  name: string; // e.g. 'AKUNTANSI & KEUANGAN LEMBAGA'
  code: string; // e.g. 'AK'
}

export interface Exam {
  id: string;
  classLevel: ClassLevel; // primary class
  majorId: string;       // primary major path
  subject: string;
  durationMinutes: number;
  tokenRequired: boolean;
  tokenValue: string;
  redirectUrl: string;
  isActive: boolean;
  date?: string; // TANGGAL column, e.g. '2026-05-25'
  targetClasses?: ClassLevel[]; // multi selector support e.g. ['X', 'XI', 'XII']
  targetMajors?: string[]; // multi selector support e.g. ['AK', 'DKV']
  sessions?: number[]; // list of active sessions e.g. [1, 2, 3, 4]
}

export interface BankTemplate {
  id: string;
  subject: string;
  durationMinutes: number;
  redirectUrl: string;
  targetClasses?: ClassLevel[];
  targetMajors?: string[];
}

export interface SessionItem {
  id: number;
  name: string;
  time?: string;
}

export type TokenMode = 'manual' | 'auto5m' | 'none';

export interface Settings {
  schoolName: string;
  academicYear: string;
  isSystemOnline: boolean;
  adminPassword?: string;
  sessionTokens?: Record<number, string>;
  sessionTokensRequired?: Record<number, boolean>;
  sessionTokenModes?: Record<number, TokenMode>;
  customSessions?: SessionItem[];
  examNameShort?: string;
  examNameLong?: string;
  logoUrl?: string;
}
