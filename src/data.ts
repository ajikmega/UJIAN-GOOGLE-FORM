import { Major, Exam, Settings, ClassLevelInfo, BankTemplate, SessionItem } from './types';

export const DEFAULT_SESSIONS: SessionItem[] = [
  { id: 1, name: 'Sesi 1 (Pagi)', time: '07.30 - 09.30' },
  { id: 2, name: 'Sesi 2 (Siang)', time: '09.30 - 11.30' },
  { id: 3, name: 'Sesi 3 (Sore)', time: '12.30 - 14.30' },
  { id: 4, name: 'Sesi 4 (Susulan)', time: '14.30 - 16.30' }
];

export const getTodayString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatIndonesianDate = (dateStr: string) => {
  if (!dateStr) return '';
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parts[0];
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  
  if (monthIdx >= 0 && monthIdx < 12) {
    return `${day} ${months[monthIdx]} ${year}`;
  }
  return dateStr;
};

export const INITIAL_CLASSES: ClassLevelInfo[] = [
  {
    id: 'kelas-10',
    name: 'KELAS X',
    code: 'X'
  },
  {
    id: 'kelas-11',
    name: 'KELAS XI',
    code: 'XI'
  },
  {
    id: 'kelas-12',
    name: 'KELAS XII',
    code: 'XII'
  }
];

export const INITIAL_MAJORS: Major[] = [
  {
    id: 'AK',
    code: 'AK',
    name: 'AKUNTANSI & KEUANGAN LEMBAGA'
  },
  {
    id: 'DKV',
    code: 'DKV',
    name: 'DESAIN KOMUNIKASI VISUAL'
  },
  {
    id: 'MPLB',
    code: 'MPLB',
    name: 'MANAJEMEN PERKANTORAN & LAYANAN BISNIS'
  },
  {
    id: 'TBSM',
    code: 'TBSM',
    name: 'TBSM'
  }
];

// Helper to get tomorrow's date string
const getTomorrowString = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const INITIAL_EXAMS: Exam[] = [];

export const INITIAL_TEMPLATES: BankTemplate[] = [];

export const DEFAULT_SETTINGS: Settings = {
  schoolName: 'SMK MUHAMMADIYAH KALIBAWANG',
  academicYear: 'TP 2025/2026',
  isSystemOnline: true,
  adminPassword: 'admin',
  examNameShort: 'CBT ASAT',
  examNameLong: 'ASESMEN SUMATIF AKHIR TAHUN',
  logoUrl: '',
  customSessions: DEFAULT_SESSIONS
};

const STORE_KEYS = {
  CLASSES: 'cbt_classes_v3',
  MAJORS: 'cbt_majors_v3',
  EXAMS: 'cbt_exams_v3',
  TEMPLATES: 'cbt_templates_v3',
  SETTINGS: 'cbt_settings_v3'
};

export const clearLocalStorageAll = () => {
  try {
    Object.values(STORE_KEYS).forEach(k => localStorage.removeItem(k));
    localStorage.removeItem('asat_checked_schedules');
    localStorage.removeItem('asat_official_schedules');
    localStorage.removeItem('cbt_session_tokens_v2');
    localStorage.removeItem('cbt_session_tokens_required');
    localStorage.removeItem('cbt_session_token_modes');
    localStorage.removeItem('cbt_selected_class');
    localStorage.removeItem('cbt_selected_major');
    localStorage.removeItem('cbt_selected_exam');
    localStorage.removeItem('cbt_active_exam');
    localStorage.removeItem('cbt_exam_end_time');
    localStorage.removeItem('cbt_current_step');
  } catch (e) {
    console.error('Error clearing localStorage', e);
  }
};

export const loadState = () => {
  let classes = INITIAL_CLASSES;
  let majors = INITIAL_MAJORS;
  let exams: Exam[] = [];
  let templates: BankTemplate[] = [];
  let settings = DEFAULT_SETTINGS;

  try {
    const storedClasses = localStorage.getItem(STORE_KEYS.CLASSES);
    if (storedClasses) {
      classes = JSON.parse(storedClasses);
    } else {
      localStorage.setItem(STORE_KEYS.CLASSES, JSON.stringify(INITIAL_CLASSES));
    }

    const storedMajors = localStorage.getItem(STORE_KEYS.MAJORS);
    if (storedMajors) {
      majors = JSON.parse(storedMajors);
    } else {
      localStorage.setItem(STORE_KEYS.MAJORS, JSON.stringify(INITIAL_MAJORS));
    }

    const storedExams = localStorage.getItem(STORE_KEYS.EXAMS);
    if (storedExams) {
      exams = JSON.parse(storedExams);
    } else {
      localStorage.setItem(STORE_KEYS.EXAMS, JSON.stringify([]));
    }

    const storedTemplates = localStorage.getItem(STORE_KEYS.TEMPLATES);
    if (storedTemplates) {
      templates = JSON.parse(storedTemplates);
    } else {
      localStorage.setItem(STORE_KEYS.TEMPLATES, JSON.stringify([]));
    }

    const storedSettings = localStorage.getItem(STORE_KEYS.SETTINGS);
    if (storedSettings) {
      settings = JSON.parse(storedSettings);
      if (settings.isSystemOnline === undefined) {
        settings.isSystemOnline = true;
      }
      if (!settings.schoolName) {
        settings.schoolName = DEFAULT_SETTINGS.schoolName;
      } else {
        settings.schoolName = settings.schoolName
          .replace(/SMK MUHAMMADIYAH KALIBAWANG 1/gi, 'SMK MUHAMMADIYAH KALIBAWANG')
          .replace(/SMK Muhammadiyah Kalibawang 1/gi, 'SMK Muhammadiyah Kalibawang');
      }
      if (!settings.academicYear) {
        settings.academicYear = DEFAULT_SETTINGS.academicYear;
      }
      if (!settings.examNameShort) {
        settings.examNameShort = DEFAULT_SETTINGS.examNameShort;
      }
      if (!settings.examNameLong) {
        settings.examNameLong = DEFAULT_SETTINGS.examNameLong;
      }
      if (!settings.customSessions || !Array.isArray(settings.customSessions)) {
        settings.customSessions = DEFAULT_SESSIONS;
      }
    } else {
      localStorage.setItem(STORE_KEYS.SETTINGS, JSON.stringify(DEFAULT_SETTINGS));
    }
  } catch (e) {
    console.error('Error loading localStorage state', e);
  }

  return { classes, majors, exams, templates, settings };
};

export const saveState = (state: { 
  classes?: ClassLevelInfo[]; 
  majors?: Major[]; 
  exams?: Exam[]; 
  templates?: BankTemplate[];
  settings?: Settings;
}) => {
  try {
    if (state.classes) {
      localStorage.setItem(STORE_KEYS.CLASSES, JSON.stringify(state.classes));
    }
    if (state.majors) {
      localStorage.setItem(STORE_KEYS.MAJORS, JSON.stringify(state.majors));
    }
    if (state.exams) {
      localStorage.setItem(STORE_KEYS.EXAMS, JSON.stringify(state.exams));
    }
    if (state.templates) {
      localStorage.setItem(STORE_KEYS.TEMPLATES, JSON.stringify(state.templates));
    }
    if (state.settings) {
      if (state.settings.schoolName) {
        state.settings.schoolName = state.settings.schoolName
          .replace(/SMK MUHAMMADIYAH KALIBAWANG 1/gi, 'SMK MUHAMMADIYAH KALIBAWANG')
          .replace(/SMK Muhammadiyah Kalibawang 1/gi, 'SMK Muhammadiyah Kalibawang');
      }
      localStorage.setItem(STORE_KEYS.SETTINGS, JSON.stringify(state.settings));
    }
  } catch (e) {
    console.error('Error saving localStorage state', e);
  }
};
