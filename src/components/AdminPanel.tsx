import React, { useState, useEffect, useCallback } from 'react';
import { 
  Major, Exam, Settings, ClassLevel, ClassLevelInfo, BankTemplate, SessionItem, TokenMode 
} from '../types';
import { formatIndonesianDate, DEFAULT_SESSIONS } from '../data';
import { 
  Plus, Edit, Trash2, Settings as SettingsIcon, Database, 
  Layers, Lock, Eye, EyeOff, Save, Check, X, ShieldAlert, 
  ExternalLink, RefreshCw, LogOut, ClipboardList, Info, 
  GraduationCap, BookOpen, Calendar, FolderClosed, Trash, 
  ArrowRight, School, Laptop, CheckCircle, Copy, HelpCircle, Key, Clock, CloudUpload
} from 'lucide-react';
import {
  DatabaseSyncStatus,
  deleteMySqlSession,
  deleteMySqlSchedule,
  saveMySqlSessions,
  saveMySqlSessionTokens,
  fetchMySqlAutoTokens
} from '../mysqlClient';
import {
  AUTO_TOKEN_INTERVAL_SECONDS,
  formatCountdownMMSS,
  generateLocalAutoToken,
  getAutoTokenSlot,
  getRemainingAutoTokenSeconds,
  resolveSessionTokenMode
} from '../tokenUtils';
import SchoolLogo from './SchoolLogo';
import { ASAT_OFFICIAL_SCHEDULE, ASATScheduleItem } from '../scheduleData';

interface AdminPanelProps {
  classes: ClassLevelInfo[];
  majors: Major[];
  exams: Exam[];
  templates: BankTemplate[];
  settings: Settings;
  checkedSchedules: Record<string, boolean>;
  schedules?: ASATScheduleItem[];
  onToggleScheduleCheck: (level: string, major: string, subject: string) => void;
  onUpdateClasses: (classes: ClassLevelInfo[]) => void;
  onUpdateExams: (exams: Exam[]) => void;
  onUpdateMajors: (majors: Major[]) => void;
  onUpdateTemplates: (templates: BankTemplate[]) => void;
  onUpdateSettings: (settings: Settings) => Promise<{ ok: boolean; savedToDb: boolean; error?: string } | void>;
  onClose: () => void;
  dbStatus?: DatabaseSyncStatus;
  isSyncing?: boolean;
  onTriggerDbSync?: () => Promise<void>;
  onForcePushToDb?: () => Promise<void>;
  sessionTokens: Record<number, string>;
  onUpdateSessionTokens: (tokens: Record<number, string>) => void;
  sessionTokensRequired: Record<number, boolean>;
  onUpdateSessionTokensRequired: (required: Record<number, boolean>) => void;
  sessionTokenModes?: Record<number, TokenMode>;
  onUpdateSessionTokenModes?: (modes: Record<number, TokenMode>) => void;
  onUpdateSchedules?: (schedules: ASATScheduleItem[]) => void;
  onClearAllData?: () => Promise<void>;
  onDeleteSession?: (sessionId: number) => Promise<void>;
}

export default function AdminPanel({
  classes,
  majors,
  exams,
  templates,
  settings,
  checkedSchedules,
  schedules = ASAT_OFFICIAL_SCHEDULE,
  onToggleScheduleCheck,
  onUpdateClasses,
  onUpdateExams,
  onUpdateMajors,
  onUpdateTemplates,
  onUpdateSettings,
  onClose,
  dbStatus = { connected: false, message: 'Offline', isTablesConfigured: false, isSettingsSynced: false },
  isSyncing = false,
  onTriggerDbSync = async () => {},
  onForcePushToDb = async () => {},
  sessionTokens,
  onUpdateSessionTokens,
  sessionTokensRequired,
  onUpdateSessionTokensRequired,
  sessionTokenModes = {},
  onUpdateSessionTokenModes,
  onUpdateSchedules,
  onClearAllData = async () => {},
  onDeleteSession
}: AdminPanelProps) {
  // Authentication status
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Layout tabs: 'structure' | 'exams' | 'templates' | 'settings' | 'schedule' | 'tokens'
  const [activeTab, setActiveTab] = useState<'structure' | 'exams' | 'templates' | 'settings' | 'schedule' | 'tokens'>('structure');

  // Modal / Form Toggles & Edit states
  const [isClassFormOpen, setIsClassFormOpen] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classForm, setClassForm] = useState<Partial<ClassLevelInfo>>({
    id: '',
    name: '',
    code: 'X'
  });

  const [isMajorFormOpen, setIsMajorFormOpen] = useState(false);
  const [editingMajorId, setEditingMajorId] = useState<string | null>(null);
  const [majorForm, setMajorForm] = useState<Partial<Major>>({
    id: '',
    code: '',
    name: ''
  });

  const [isExamFormOpen, setIsExamFormOpen] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [examForm, setExamForm] = useState<Partial<Exam>>({
    classLevel: 'X',
    majorId: '',
    subject: '',
    durationMinutes: 90,
    tokenRequired: true,
    tokenValue: '',
    redirectUrl: '',
    isActive: true,
    date: '',
    targetClasses: [],
    targetMajors: [],
    sessions: [1, 2, 3, 4]
  });

  const [isTemplateFormOpen, setIsTemplateFormOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateForm, setTemplateForm] = useState<Partial<BankTemplate>>({
    subject: '',
    durationMinutes: 90,
    redirectUrl: '',
    targetClasses: [],
    targetMajors: []
  });

  // Helper to get active list of sessions
  const getSessionsList = (): SessionItem[] => {
    if (Array.isArray(settings.customSessions)) {
      return settings.customSessions;
    }
    return DEFAULT_SESSIONS;
  };

  // Auto-rotating 5-minute token state for admin preview
  const [autoTokens, setAutoTokens] = useState<Record<number, string>>({});
  const [autoRemainingSeconds, setAutoRemainingSeconds] = useState<number>(() => getRemainingAutoTokenSeconds());
  const [isRefreshingAutoTokens, setIsRefreshingAutoTokens] = useState<boolean>(false);

  const syncAutoTokens = useCallback(async () => {
    const list = Array.isArray(settings.customSessions) ? settings.customSessions : DEFAULT_SESSIONS;
    const ids = list.map(s => s.id);
    if (ids.length === 0) {
      setAutoTokens({});
      return;
    }

    setIsRefreshingAutoTokens(true);
    try {
      if (dbStatus.connected && dbStatus.isTablesConfigured) {
        const res = await fetchMySqlAutoTokens(settings.adminPassword || 'admin', ids);
        if (res) {
          setAutoTokens(res.tokens);
          setAutoRemainingSeconds(res.remainingSeconds);
          return;
        }
      }
      const slot = getAutoTokenSlot();
      const localMap: Record<number, string> = {};
      ids.forEach(id => {
        localMap[id] = generateLocalAutoToken(id, slot);
      });
      setAutoTokens(localMap);
      setAutoRemainingSeconds(getRemainingAutoTokenSeconds());
    } finally {
      setIsRefreshingAutoTokens(false);
    }
  }, [dbStatus.connected, dbStatus.isTablesConfigured, settings.adminPassword, settings.customSessions]);

  useEffect(() => {
    if (!isAuthenticated || activeTab !== 'tokens') return;
    syncAutoTokens();
  }, [isAuthenticated, activeTab, syncAutoTokens]);

  useEffect(() => {
    if (!isAuthenticated || activeTab !== 'tokens') return;
    const timer = window.setInterval(() => {
      setAutoRemainingSeconds(prev => {
        if (prev <= 1) {
          syncAutoTokens();
          return AUTO_TOKEN_INTERVAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, activeTab, syncAutoTokens]);

  const handleChangeSessionMode = (sessionId: number, mode: TokenMode) => {
    const updatedModes: Record<number, TokenMode> = {
      ...sessionTokenModes,
      [sessionId]: mode
    };
    if (onUpdateSessionTokenModes) {
      onUpdateSessionTokenModes(updatedModes);
    } else {
      const updatedRequired = {
        ...sessionTokensRequired,
        [sessionId]: mode !== 'none'
      };
      onUpdateSessionTokensRequired(updatedRequired);
    }
  };

  // Custom Sessions Modal / Form State
  const [isSessionFormOpen, setIsSessionFormOpen] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<number | null>(null);
  const [sessionForm, setSessionForm] = useState<{
    id?: number;
    name: string;
    time: string;
    tokenValue: string;
    tokenMode: TokenMode;
  }>({
    name: '',
    time: '',
    tokenValue: '',
    tokenMode: 'manual'
  });

  const handleOpenAddSession = () => {
    const list = getSessionsList();
    const nextId = list.length > 0 ? Math.max(...list.map(s => s.id)) + 1 : 1;
    const randomToken = Math.random().toString(36).substring(2, 8).toUpperCase();
    setEditingSessionId(null);
    setSessionForm({
      id: nextId,
      name: `Sesi ${nextId}`,
      time: '08.00 - 10.00',
      tokenValue: randomToken,
      tokenMode: 'manual'
    });
    setIsSessionFormOpen(true);
  };

  const handleOpenEditSession = (session: SessionItem) => {
    setEditingSessionId(session.id);
    setSessionForm({
      id: session.id,
      name: session.name,
      time: session.time || '',
      tokenValue: sessionTokens[session.id] || '',
      tokenMode: resolveSessionTokenMode(session.id, sessionTokenModes, sessionTokensRequired)
    });
    setIsSessionFormOpen(true);
  };

  const handleSaveSession = (e: React.FormEvent) => {
    e.preventDefault();
    const list = getSessionsList();
    const isReq = sessionForm.tokenMode !== 'none';

    if (editingSessionId !== null) {
      const updatedList = list.map(s => {
        if (s.id === editingSessionId) {
          return {
            ...s,
            name: sessionForm.name.trim() || `Sesi ${editingSessionId}`,
            time: sessionForm.time.trim()
          };
        }
        return s;
      });

      const newTokens = { ...sessionTokens, [editingSessionId]: sessionForm.tokenValue.toUpperCase().trim() };
      const newRequired = { ...sessionTokensRequired, [editingSessionId]: isReq };
      const newModes = { ...sessionTokenModes, [editingSessionId]: sessionForm.tokenMode };

      onUpdateSettings({
        ...settings,
        customSessions: updatedList,
        sessionTokens: newTokens,
        sessionTokensRequired: newRequired,
        sessionTokenModes: newModes
      });
    } else {
      const newId = sessionForm.id || (list.length > 0 ? Math.max(...list.map(s => s.id)) + 1 : 1);
      const newSessionItem: SessionItem = {
        id: newId,
        name: sessionForm.name.trim() || `Sesi ${newId}`,
        time: sessionForm.time.trim()
      };
      const updatedList = [...list, newSessionItem];

      const newTokens = { ...sessionTokens, [newId]: sessionForm.tokenValue.toUpperCase().trim() };
      const newRequired = { ...sessionTokensRequired, [newId]: isReq };
      const newModes = { ...sessionTokenModes, [newId]: sessionForm.tokenMode };

      onUpdateSettings({
        ...settings,
        customSessions: updatedList,
        sessionTokens: newTokens,
        sessionTokensRequired: newRequired,
        sessionTokenModes: newModes
      });
    }

    setIsSessionFormOpen(false);
  };

  const handleDeleteSession = async (sessionId: number, sessionName: string) => {
    if (confirm(`Apakah Anda yakin ingin menghapus "${sessionName}"? Sesi ini akan dihapus permanen dari daftar, penugasan ujian, dan database MySQL.`)) {
      const list = getSessionsList();
      const updatedList = list.filter(s => s.id !== sessionId);

      const newTokens = { ...sessionTokens };
      delete newTokens[sessionId];

      const newRequired = { ...sessionTokensRequired };
      delete newRequired[sessionId];

      const newModes = { ...sessionTokenModes };
      delete newModes[sessionId];

      const updatedExams = exams.map(exam => {
        if (exam.sessions && exam.sessions.includes(sessionId)) {
          return {
            ...exam,
            sessions: exam.sessions.filter(id => id !== sessionId)
          };
        }
        return exam;
      });

      onUpdateExams(updatedExams);
      onUpdateSettings({
        ...settings,
        customSessions: updatedList,
        sessionTokens: newTokens,
        sessionTokensRequired: newRequired,
        sessionTokenModes: newModes
      });

      if (onDeleteSession) {
        await onDeleteSession(sessionId);
      } else {
        try {
          if (dbStatus.connected) {
            await deleteMySqlSession(sessionId, updatedList, newTokens, newRequired, updatedExams, newModes);
          }
        } catch (err: any) {
          console.warn('Error deleting session from MySQL:', err.message);
        }
      }
    }
  };

  const handleClearAllSessions = async () => {
    if (confirm('Apakah Anda yakin ingin mengosongkan/menghapus seluruh sesi ujian? Semua sesi dan token akan dihapus permanen dari sistem dan database MySQL.')) {
      const updatedExams = exams.map(exam => ({
        ...exam,
        sessions: []
      }));
      onUpdateExams(updatedExams);
      onUpdateSettings({
        ...settings,
        customSessions: [],
        sessionTokens: {},
        sessionTokensRequired: {},
        sessionTokenModes: {}
      });
      try {
        if (dbStatus.connected) {
          await saveMySqlSessions([]);
          await saveMySqlSessionTokens({}, {}, {});
        }
      } catch (err: any) {
        console.warn('Error clearing all sessions in MySQL:', err.message);
      }
    }
  };

  // Schedule Customization State & Handlers
  const [isScheduleFormOpen, setIsScheduleFormOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [scheduleForm, setScheduleForm] = useState<ASATScheduleItem>({
    id: '',
    no: 1,
    day: 'Senin',
    date: '',
    dateDisplay: '',
    time: '07.30-09.00',
    subjects: {
      X: { AKL: '', TSM: '', DKV: '' },
      XI: { AKL: '', MPLB: '', DKV: '' }
    }
  });

  const handleOpenAddSchedule = () => {
    setEditingScheduleId(null);
    const today = new Date().toISOString().split('T')[0];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const d = new Date();
    const dateDisp = `${d.getDate()}-${months[d.getMonth()]}-${d.getFullYear()}`;
    
    setScheduleForm({
      id: `asat-${Date.now()}`,
      no: schedules.length + 1,
      day: 'Senin',
      date: today,
      dateDisplay: dateDisp,
      time: '07.30-09.00',
      subjects: {
        X: { AKL: '', TSM: '', DKV: '' },
        XI: { AKL: '', MPLB: '', DKV: '' }
      }
    });
    setIsScheduleFormOpen(true);
  };

  const handleOpenEditSchedule = (item: ASATScheduleItem) => {
    setEditingScheduleId(item.id);
    setScheduleForm(JSON.parse(JSON.stringify(item)));
    setIsScheduleFormOpen(true);
  };

  const handleDeleteSchedule = async (id: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus slot jadwal ini dari matrik acuan? Slot sesi ini juga akan dihapus dari database MySQL.')) {
      const updated = schedules.filter(s => s.id !== id);
      if (onUpdateSchedules) {
        onUpdateSchedules(updated);
      }
      try {
        if (dbStatus.connected) {
          await deleteMySqlSchedule(id, updated);
        }
      } catch (err: any) {
        console.warn('Error deleting schedule from MySQL:', err.message);
      }
    }
  };

  const handleResetSchedule = () => {
    if (confirm('Apakah Anda yakin ingin mengembalikan seluruh jadwal ke Jadwal Resmi Default ASAT? Perubahan kustom akan ditimpa.')) {
      if (onUpdateSchedules) {
        onUpdateSchedules(ASAT_OFFICIAL_SCHEDULE);
      }
    }
  };

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleForm.day || !scheduleForm.date || !scheduleForm.time) {
      alert('Hari, tanggal, dan waktu jam ujian wajib diisi!');
      return;
    }

    let formattedDateDisplay = scheduleForm.dateDisplay;
    if (scheduleForm.date) {
      try {
        const parts = scheduleForm.date.split('-');
        if (parts.length === 3) {
          const year = parts[0];
          const monthIdx = parseInt(parts[1], 10) - 1;
          const dayNum = parseInt(parts[2], 10);
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
          if (monthIdx >= 0 && monthIdx < 12) {
            formattedDateDisplay = `${dayNum}-${months[monthIdx]}-${year}`;
          }
        }
      } catch (err) {
        console.error(err);
      }
    }

    const itemToSave: ASATScheduleItem = {
      ...scheduleForm,
      dateDisplay: formattedDateDisplay || scheduleForm.date,
      no: Number(scheduleForm.no) || 1
    };

    let updatedList: ASATScheduleItem[];
    if (editingScheduleId) {
      updatedList = schedules.map(s => s.id === editingScheduleId ? itemToSave : s);
    } else {
      updatedList = [...schedules, itemToSave];
    }

    if (onUpdateSchedules) {
      onUpdateSchedules(updatedList);
    }
    setIsScheduleFormOpen(false);
  };

  // Settings inputs
  const [schoolNameInput, setSchoolNameInput] = useState(settings.schoolName);
  const [academicYearInput, setAcademicYearInput] = useState(settings.academicYear);
  const [examNameShortInput, setExamNameShortInput] = useState(settings.examNameShort || 'CBT ASAT');
  const [examNameLongInput, setExamNameLongInput] = useState(settings.examNameLong || 'ASESMEN SUMATIF AKHIR TAHUN');
  const [logoUrlInput, setLogoUrlInput] = useState(settings.logoUrl || '');
  const [isSystemOnlineInput, setIsSystemOnlineInput] = useState(settings.isSystemOnline);
  const [adminPasswordInput, setAdminPasswordInput] = useState(settings.adminPassword || 'admin');
  const [settingsSuccessMsg, setSettingsSuccessMsg] = useState('');
  const [settingsErrorMsg, setSettingsErrorMsg] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSettingsDirty, setIsSettingsDirty] = useState(false);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Harap pilih file gambar (PNG, JPG, SVG, WebP)!');
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      alert('Ukuran file gambar terlalu besar! Maksimal 4MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const rawDataUrl = event.target?.result;
      if (typeof rawDataUrl !== 'string') return;

      // SVG tetap dipakai langsung bila ukurannya ringan
      if (file.type === 'image/svg+xml') {
        setLogoUrlInput(rawDataUrl);
        setIsSettingsDirty(true);
        setSettingsSuccessMsg('');
        setSettingsErrorMsg('');
        return;
      }

      // Kompres & ubah ukuran logo raster agar ringan disimpan di MySQL & localStorage
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 320;
          let width = img.width || maxDim;
          let height = img.height || maxDim;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            setLogoUrlInput(rawDataUrl);
          } else {
            ctx.clearRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL('image/png');
            // Gunakan versi terkompresi jika lebih kecil atau jika file asli besar
            setLogoUrlInput(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
          }
        } catch {
          setLogoUrlInput(rawDataUrl);
        }
        setIsSettingsDirty(true);
        setSettingsSuccessMsg('');
        setSettingsErrorMsg('');
      };
      img.onerror = () => {
        setLogoUrlInput(rawDataUrl);
        setIsSettingsDirty(true);
        setSettingsSuccessMsg('');
        setSettingsErrorMsg('');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Schedule filtering & searching states
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [scheduleClassFilter, setScheduleClassFilter] = useState<'All' | 'X' | 'XI'>('All');
  const [scheduleMajorFilter, setScheduleMajorFilter] = useState<'All' | 'AKL' | 'TSM' | 'DKV' | 'MPLB'>('All');
  const [checklistFilter, setChecklistFilter] = useState<'all' | 'pending' | 'completed'>('all');

  // Synchronize local states when settings props update (skip jika user sedang mengedit yang belum disimpan)
  React.useEffect(() => {
    if (isSettingsDirty || isSavingSettings) return;
    setSchoolNameInput(settings.schoolName);
    setAcademicYearInput(settings.academicYear);
    setExamNameShortInput(settings.examNameShort || 'CBT ASAT');
    setExamNameLongInput(settings.examNameLong || 'ASESMEN SUMATIF AKHIR TAHUN');
    setLogoUrlInput(settings.logoUrl || '');
    setIsSystemOnlineInput(settings.isSystemOnline);
    setAdminPasswordInput(settings.adminPassword || 'admin');
  }, [settings, isSettingsDirty, isSavingSettings]);

  // Authentication Pin Handler
  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const correctPassword = settings.adminPassword || 'admin';
    if (passwordInput === correctPassword) {
      setIsAuthenticated(true);
      setAuthError('');
    } else {
      setAuthError('PIN / Password admin salah! Coba gunakan "admin"');
    }
  };

  // --- CRUD GURU: CLASS LEVELS ---
  const triggerNewClass = () => {
    setEditingClassId(null);
    setClassForm({
      id: `kelas-${Math.random().toString(36).substring(2, 6)}`,
      name: '',
      code: 'X'
    });
    setIsClassFormOpen(true);
  };

  const handleEditClass = (cls: ClassLevelInfo) => {
    setEditingClassId(cls.id);
    setClassForm({ ...cls });
    setIsClassFormOpen(true);
  };

  const handleDeleteClass = (id: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus kelas ini?')) {
      const updated = classes.filter(c => c.id !== id);
      onUpdateClasses(updated);
    }
  };

  const handleSaveClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!classForm.name || !classForm.code) {
      alert('Nama kelas dan kode kelas wajib diisi!');
      return;
    }

    if (editingClassId) {
      const updated = classes.map(c => c.id === editingClassId ? { ...c, name: classForm.name!, code: classForm.code! } : c);
      onUpdateClasses(updated);
    } else {
      const newClass: ClassLevelInfo = {
        id: classForm.id || `kelas-${Date.now()}`,
        name: classForm.name,
        code: classForm.code as ClassLevel
      };
      onUpdateClasses([...classes, newClass]);
    }
    setIsClassFormOpen(false);
    setEditingClassId(null);
  };

  // --- CRUD GURU: MAJORS ---
  const triggerNewMajor = () => {
    setEditingMajorId(null);
    setMajorForm({ id: '', code: '', name: '' });
    setIsMajorFormOpen(true);
  };

  const handleEditMajor = (m: Major) => {
    setEditingMajorId(m.id);
    setMajorForm({ ...m });
    setIsMajorFormOpen(true);
  };

  const handleDeleteMajor = (id: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus kompetensi keahlian ini?')) {
      const updated = majors.filter(m => m.id !== id);
      onUpdateMajors(updated);
    }
  };

  const handleSaveMajor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!majorForm.name || !majorForm.code) {
      alert('Nama juridikasi dan Kode singkatan wajib diisi!');
      return;
    }

    const calculatedId = majorForm.id || majorForm.code.toUpperCase().trim();

    if (editingMajorId) {
      const updated = majors.map(m => m.id === editingMajorId ? { ...m, name: majorForm.name!, code: majorForm.code!.toUpperCase().trim() } : m);
      onUpdateMajors(updated);
    } else {
      const newMajor: Major = {
        id: calculatedId,
        code: majorForm.code.toUpperCase().trim(),
        name: majorForm.name
      };
      if (majors.some(m => m.id === newMajor.id)) {
        alert('ID / Kode jurusan ini sudah digunakan!');
        return;
      }
      onUpdateMajors([...majors, newMajor]);
    }
    setIsMajorFormOpen(false);
    setEditingMajorId(null);
  };

  // --- CRUD GURU: SCHEDULED EXAMS ---
  const triggerNewExam = () => {
    setEditingExamId(null);
    setExamForm({
      classLevel: classes[0]?.code || 'X',
      majorId: majors[0]?.id || '',
      subject: '',
      durationMinutes: 90,
      tokenRequired: true,
      tokenValue: '',
      redirectUrl: '',
      isActive: true,
      date: new Date().toISOString().split('T')[0],
      targetClasses: [classes[0]?.code || 'X'],
      targetMajors: majors.map(m => m.id),
      sessions: getSessionsList().map(s => s.id)
    });
    setIsExamFormOpen(true);
  };

  const handleEditExam = (e: Exam) => {
    setEditingExamId(e.id);
    setExamForm({
      ...e,
      targetClasses: e.targetClasses || [e.classLevel],
      targetMajors: e.targetMajors || [e.majorId],
      sessions: e.sessions || getSessionsList().map(s => s.id),
      date: e.date || new Date().toISOString().split('T')[0]
    });
    setIsExamFormOpen(true);
  };

  const handleDeleteExam = (id: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus jadwal ujian ini?')) {
      const updated = exams.filter(e => e.id !== id);
      onUpdateExams(updated);
    }
  };

  const handleSaveExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examForm.subject || !examForm.redirectUrl) {
      alert('Nama pelajaran dan link Google Form wajib diisi!');
      return;
    }

    const isTokenRequired = true;
    const finalToken = '';

    const selClasses = examForm.targetClasses || [examForm.classLevel || 'X'];
    const selMajors = examForm.targetMajors || [examForm.majorId || ''];

    if (selClasses.length === 0 || selMajors.length === 0) {
      alert('Tentukan target enrolment kelas dan jurusan minimal 1 pilihan!');
      return;
    }

    if (editingExamId) {
      const updated = exams.map(item => {
        if (item.id === editingExamId) {
          return {
            ...item,
            subject: examForm.subject!,
            durationMinutes: Number(examForm.durationMinutes) || 90,
            tokenRequired: isTokenRequired,
            tokenValue: isTokenRequired ? finalToken : '',
            redirectUrl: examForm.redirectUrl!,
            isActive: examForm.isActive ?? true,
            date: examForm.date || new Date().toISOString().split('T')[0],
            classLevel: selClasses[0],
            majorId: selMajors[0],
            targetClasses: selClasses as ClassLevel[],
            targetMajors: selMajors,
            sessions: examForm.sessions || []
          };
        }
        return item;
      });
      onUpdateExams(updated);
    } else {
      const newExam: Exam = {
        id: `exam-${Date.now()}`,
        classLevel: selClasses[0],
        majorId: selMajors[0],
        subject: examForm.subject,
        durationMinutes: Number(examForm.durationMinutes) || 90,
        tokenRequired: isTokenRequired,
        tokenValue: isTokenRequired ? finalToken : '',
        redirectUrl: examForm.redirectUrl,
        isActive: examForm.isActive ?? true,
        date: examForm.date || new Date().toISOString().split('T')[0],
        targetClasses: selClasses as ClassLevel[],
        targetMajors: selMajors,
        sessions: examForm.sessions || []
      };
      onUpdateExams([...exams, newExam]);
    }
    setIsExamFormOpen(false);
    setEditingExamId(null);
  };

  // --- CRUD GURU: QUESTION BANK TEMPLATES ---
  const triggerNewTemplate = () => {
    setEditingTemplateId(null);
    setTemplateForm({
      subject: '',
      durationMinutes: 90,
      redirectUrl: '',
      targetClasses: classes.map(c => c.code),
      targetMajors: majors.map(m => m.id)
    });
    setIsTemplateFormOpen(true);
  };

  const handleEditTemplate = (t: BankTemplate) => {
    setEditingTemplateId(t.id);
    setTemplateForm({ 
      ...t,
      targetClasses: t.targetClasses || classes.map(c => c.code),
      targetMajors: t.targetMajors || majors.map(m => m.id)
    });
    setIsTemplateFormOpen(true);
  };

  const handleDeleteTemplate = (id: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus master template ini?')) {
      const updated = templates.filter(t => t.id !== id);
      onUpdateTemplates(updated);
    }
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateForm.subject) {
      alert('Nama pelajaran master template wajib diisi!');
      return;
    }

    const selClasses = templateForm.targetClasses || [];
    if (selClasses.length === 0) {
      alert('Pilih minimal satu target kelas bawaan!');
      return;
    }

    const selMajors = templateForm.targetMajors || [];
    if (selMajors.length === 0) {
      alert('Pilih minimal satu target jurusan!');
      return;
    }

    if (editingTemplateId) {
      const updated = templates.map(t => t.id === editingTemplateId ? {
        ...t,
        subject: templateForm.subject!,
        durationMinutes: Number(templateForm.durationMinutes) || 90,
        redirectUrl: templateForm.redirectUrl?.trim() || '',
        targetClasses: selClasses,
        targetMajors: selMajors
      } : t);
      onUpdateTemplates(updated);
    } else {
      const newTemp: BankTemplate = {
        id: `temp-${Date.now()}`,
        subject: templateForm.subject,
        durationMinutes: Number(templateForm.durationMinutes) || 90,
        redirectUrl: templateForm.redirectUrl?.trim() || '',
        targetClasses: selClasses,
        targetMajors: selMajors
      };
      onUpdateTemplates([...templates, newTemp]);
    }
    setIsTemplateFormOpen(false);
    setEditingTemplateId(null);
  };

  // "Gunakan" Template Action: Prefill Scheduled Exam instantly
  const handleUseTemplate = (temp: BankTemplate) => {
    const selClasses = temp.targetClasses && temp.targetClasses.length > 0
      ? temp.targetClasses
      : [classes[0]?.code || 'X'];

    const selMajors = temp.targetMajors && temp.targetMajors.length > 0
      ? temp.targetMajors
      : majors.map(m => m.id);

    setExamForm({
      subject: temp.subject,
      durationMinutes: temp.durationMinutes,
      redirectUrl: temp.redirectUrl,
      tokenRequired: true,
      tokenValue: '',
      isActive: true,
      date: new Date().toISOString().split('T')[0],
      classLevel: selClasses[0] || 'X',
      majorId: selMajors[0] || majors[0]?.id || '',
      targetClasses: selClasses,
      targetMajors: selMajors
    });
    setEditingExamId(null);
    setIsExamFormOpen(true);
    setActiveTab('exams'); // Switch tab to exams configuration instantly
  };

  // Save Settings Admin
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingSettings) return;

    const cleanSchool = schoolNameInput.trim() || 'SMK MUHAMMADIYAH KALIBAWANG';
    const cleanYear = academicYearInput.trim() || 'TP 2025/2026';
    const cleanShort = examNameShortInput.trim() || 'CBT ASAT';
    const cleanLong = examNameLongInput.trim() || 'ASESMEN SUMATIF AKHIR TAHUN';
    const cleanPass = adminPasswordInput.trim() || 'admin';

    setSchoolNameInput(cleanSchool);
    setAcademicYearInput(cleanYear);
    setExamNameShortInput(cleanShort);
    setExamNameLongInput(cleanLong);
    setAdminPasswordInput(cleanPass);

    setIsSavingSettings(true);
    setSettingsSuccessMsg('');
    setSettingsErrorMsg('');

    try {
      const updated: Settings = {
        ...settings,
        schoolName: cleanSchool,
        academicYear: cleanYear,
        examNameShort: cleanShort,
        examNameLong: cleanLong,
        logoUrl: logoUrlInput,
        isSystemOnline: isSystemOnlineInput,
        adminPassword: cleanPass
      };
      const result = await onUpdateSettings(updated);
      if (result && result.ok === false) {
        setSettingsErrorMsg(result.error || 'Gagal menyimpan konfigurasi sistem ke database MySQL.');
        return;
      }

      setIsSettingsDirty(false);
      setSettingsSuccessMsg(
        result && result.savedToDb
          ? 'Konfigurasi sistem berhasil disimpan ke database MySQL!'
          : 'Konfigurasi sistem berhasil disimpan (Mode Lokal)!'
      );
      window.setTimeout(() => setSettingsSuccessMsg(''), 4000);
    } catch (err: any) {
      setSettingsErrorMsg(err?.message || 'Terjadi kesalahan saat menyimpan konfigurasi.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  // Helper toggle elements multi select array
  const toggleSelectClass = (cls: ClassLevel) => {
    const list = examForm.targetClasses || [];
    if (list.includes(cls)) {
      setExamForm({ ...examForm, targetClasses: list.filter(item => item !== cls) });
    } else {
      setExamForm({ ...examForm, targetClasses: [...list, cls] });
    }
  };

  const toggleSelectMajor = (mId: string) => {
    const list = examForm.targetMajors || [];
    if (list.includes(mId)) {
      setExamForm({ ...examForm, targetMajors: list.filter(item => item !== mId) });
    } else {
      setExamForm({ ...examForm, targetMajors: [...list, mId] });
    }
  };

  const toggleSelectSession = (sessionNum: number) => {
    const list = examForm.sessions || [];
    if (list.includes(sessionNum)) {
      setExamForm({ ...examForm, sessions: list.filter(item => item !== sessionNum) });
    } else {
      setExamForm({ ...examForm, sessions: [...list, sessionNum] });
    }
  };

  const getMajorIdFromScheduleCode = (code: string) => {
    const found = majors.find(m => 
      m.code.toUpperCase().trim() === code.toUpperCase().trim() ||
      m.id.toUpperCase().trim() === code.toUpperCase().trim() ||
      m.name.toUpperCase().includes(code.toUpperCase().trim())
    );
    return found ? found.id : code;
  };

  const findActiveCbtExam = (subject: string, level: 'X' | 'XI', major: string) => {
    if (!subject || subject === '-') return null;
    const majorId = getMajorIdFromScheduleCode(major);
    return exams.find(e => {
      const isSubjMatch = e.subject.toLowerCase().trim() === subject.toLowerCase().trim();
      
      const isClassMatch = e.targetClasses 
        ? e.targetClasses.includes(level) 
        : e.classLevel === level;
      
      const isMajorMatch = e.targetMajors 
        ? (e.targetMajors.includes(majorId) || e.targetMajors.length === 0)
        : (e.majorId === majorId || !e.majorId);
      
      return isSubjMatch && isClassMatch && isMajorMatch;
    });
  };

  const handleCreateExamFromSchedule = (subjectName: string, level: 'X' | 'XI', majorCode: string, dateStr: string, timeSlot: string) => {
    const majorId = getMajorIdFromScheduleCode(majorCode);
    
    let dur = 90;
    if (timeSlot.includes('08.30') && timeSlot.includes('07.30')) dur = 60;
    if (timeSlot.includes('09.30') && timeSlot.includes('08.30')) dur = 60;
    if (timeSlot.includes('11.00') && timeSlot.includes('10.00')) dur = 60;
    
    const targetCls = [level] as ClassLevel[];
    const targetMaj = [majorId];

    const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let token = '';
    for (let i = 0; i < 6; i++) {
      token += characters.charAt(Math.floor(Math.random() * characters.length));
    }

    // Infer session number dynamically from schedules prop
    const dayItems = schedules.filter(item => item.date === dateStr);
    const sessionIndex = dayItems.findIndex(item => item.time === timeSlot);
    const sessionNum = sessionIndex >= 0 ? sessionIndex + 1 : 1;

    setExamForm({
      subject: subjectName,
      classLevel: level,
      majorId: majorId,
      durationMinutes: dur,
      tokenRequired: true,
      tokenValue: token,
      redirectUrl: '',
      isActive: true,
      date: dateStr,
      targetClasses: targetCls,
      targetMajors: targetMaj,
      sessions: [sessionNum]
    });
    setEditingExamId(null);
    setIsExamFormOpen(true);
    setActiveTab('exams');
  };

  const renderSubjectCell = (subjectName: string, level: 'X' | 'XI', major: string, date: string, timeSlot: string) => {
    if (!subjectName || subjectName === '-') {
      return <span className="text-gray-300 font-mono font-medium block text-center">-</span>;
    }

    if (scheduleMajorFilter !== 'All' && scheduleMajorFilter !== major) {
      return (
        <div className="opacity-30 select-none text-[11px] font-medium text-gray-400">
          {subjectName}
        </div>
      );
    }

    const key = `${level}-${major}-${subjectName}`;
    const isChecked = !!checkedSchedules[key];

    return (
      <button
        type="button"
        onClick={() => onToggleScheduleCheck(level, major, subjectName)}
        className={`inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
          isChecked
            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 shadow-xs'
            : 'bg-white text-gray-400 hover:text-gray-600 hover:bg-gray-50 border-gray-200'
        }`}
        title="Klik untuk menandai kesiapan ujian"
      >
        {isChecked ? (
          <>
            <CheckCircle className="w-3.5 h-3.5 text-emerald-600 fill-emerald-50 mr-1" />
            <span>Siap</span>
          </>
        ) : (
          <>
            <span className="w-3 h-3 rounded-full border border-gray-300 bg-white mr-1 block" />
            <span className="text-gray-550 font-normal">Belum</span>
          </>
        )}
      </button>
    );
  };

  const getFilteredSchedule = () => {
    return schedules.filter(item => {
      const searchLower = scheduleSearch.toLowerCase().trim();
      const matchesSearch = !searchLower || 
        item.day.toLowerCase().includes(searchLower) ||
        item.dateDisplay.toLowerCase().includes(searchLower) ||
        item.subjects.X.AKL.toLowerCase().includes(searchLower) ||
        item.subjects.X.TSM.toLowerCase().includes(searchLower) ||
        item.subjects.X.DKV.toLowerCase().includes(searchLower) ||
        item.subjects.XI.AKL.toLowerCase().includes(searchLower) ||
        item.subjects.XI.MPLB.toLowerCase().includes(searchLower) ||
        item.subjects.XI.DKV.toLowerCase().includes(searchLower);

      if (!matchesSearch) return false;

      if (scheduleClassFilter !== 'All') {
        const level = scheduleClassFilter;
        if (scheduleMajorFilter !== 'All') {
          const major = scheduleMajorFilter;
          const hasMajorSubject = (item.subjects[level] as any)[major];
          if (!hasMajorSubject || hasMajorSubject === '-') return false;
        }
      } else {
        if (scheduleMajorFilter !== 'All') {
          const m = scheduleMajorFilter;
          const hasMajorSubjectX = (item.subjects.X as any)[m];
          const hasMajorSubjectXI = (item.subjects.XI as any)[m];
          if ((!hasMajorSubjectX || hasMajorSubjectX === '-') && (!hasMajorSubjectXI || hasMajorSubjectXI === '-')) return false;
        }
      }

      return true;
    });
  };

  interface RequiredExamItem {
    no: number;
    day: string;
    date: string;
    dateDisplay: string;
    timeSlot: string;
    subjectName: string;
    level: 'X' | 'XI';
    majorCode: string;
    majorName: string;
  }

  const getRequiredExams = (): RequiredExamItem[] => {
    const list: RequiredExamItem[] = [];
    schedules.forEach(item => {
      // Class X majors
      const xMajors = ['AKL', 'TSM', 'DKV'];
      xMajors.forEach(m => {
        const subj = item.subjects.X[m as keyof typeof item.subjects.X];
        if (subj && subj !== '-') {
          const isDup = list.some(x => x.subjectName.toLowerCase() === subj.toLowerCase() && x.level === 'X' && x.majorCode === m);
          if (!isDup) {
            list.push({
              no: item.no,
              day: item.day,
              date: item.date,
              dateDisplay: item.dateDisplay,
              timeSlot: item.time,
              subjectName: subj,
              level: 'X',
              majorCode: m,
              majorName: m === 'AKL' ? 'Akuntansi (AKL)' : m === 'TSM' ? 'Teknik Sepeda Motor (TSM)' : 'Desain Komunikasi Visual (DKV)'
            });
          }
        }
      });

      // Class XI majors
      const xiMajors = ['AKL', 'MPLB', 'DKV'];
      xiMajors.forEach(m => {
        const subj = item.subjects.XI[m as keyof typeof item.subjects.XI];
        if (subj && subj !== '-') {
          const isDup = list.some(x => x.subjectName.toLowerCase() === subj.toLowerCase() && x.level === 'XI' && x.majorCode === m);
          if (!isDup) {
            list.push({
              no: item.no,
              day: item.day,
              date: item.date,
              dateDisplay: item.dateDisplay,
              timeSlot: item.time,
              subjectName: subj,
              level: 'XI',
              majorCode: m,
              majorName: m === 'AKL' ? 'Akuntansi (AKL)' : m === 'MPLB' ? 'Manajemen Perkantoran Layanan Bisnis (MPLB)' : 'Desain Komunikasi Visual (DKV)'
            });
          }
        }
      });
    });
    return list;
  };

  interface GroupedDayItem {
    no: number;
    day: string;
    date: string;
    dateDisplay: string;
    items: ASATScheduleItem[];
  }

  const getGroupedScheduleByDay = (): GroupedDayItem[] => {
    const map: { [key: string]: GroupedDayItem } = {};
    const filteredItems = getFilteredSchedule();
    
    filteredItems.forEach(item => {
      if (!map[item.date]) {
        map[item.date] = {
          no: item.no,
          day: item.day,
          date: item.date,
          dateDisplay: item.dateDisplay,
          items: []
        };
      }
      map[item.date].items.push(item);
    });

    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
  };

  const getDayCbtStatus = (items: ASATScheduleItem[]) => {
    let totalNum = 0;
    let activeNum = 0;
    
    items.forEach(item => {
      // Class X
      const xMajors = ['AKL', 'TSM', 'DKV'];
      xMajors.forEach(m => {
        const subj = item.subjects.X[m as keyof typeof item.subjects.X];
        if (subj && subj !== '-') {
          totalNum++;
          const key = `X-${m}-${subj}`;
          if (checkedSchedules[key]) {
            activeNum++;
          }
        }
      });

      // Class XI
      const xiMajors = ['AKL', 'MPLB', 'DKV'];
      xiMajors.forEach(m => {
        const subj = item.subjects.XI[m as keyof typeof item.subjects.XI];
        if (subj && subj !== '-') {
          totalNum++;
          const key = `XI-${m}-${subj}`;
          if (checkedSchedules[key]) {
            activeNum++;
          }
        }
      });
    });

    return { totalNum, activeNum, percent: totalNum === 0 ? 0 : Math.round((activeNum / totalNum) * 100) };
  };

  const getFilteredRequiredExams = () => {
    let list = getRequiredExams();
    
    // Search keyword filter
    if (scheduleSearch.trim()) {
      const q = scheduleSearch.toLowerCase();
      list = list.filter(item => 
        item.subjectName.toLowerCase().includes(q) ||
        item.majorName.toLowerCase().includes(q) ||
        item.dateDisplay.toLowerCase().includes(q)
      );
    }

    // Class level filter
    if (scheduleClassFilter !== 'All') {
      list = list.filter(item => item.level === scheduleClassFilter);
    }

    // Major filter
    if (scheduleMajorFilter !== 'All') {
      list = list.filter(item => item.majorCode === scheduleMajorFilter);
    }

    // Checklist state filter
    if (checklistFilter === 'completed') {
      list = list.filter(item => !!checkedSchedules[`${item.level}-${item.majorCode}-${item.subjectName}`]);
    } else if (checklistFilter === 'pending') {
      list = list.filter(item => !checkedSchedules[`${item.level}-${item.majorCode}-${item.subjectName}`]);
    }

    return list;
  };

  const handlePrintSchedule = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>Jadwal Ujian Resmi ASAT 2025/2026</title>
          <style>
            body { font-family: 'Inter', sans-serif; padding: 30px; font-size: 11px; line-height: 1.4; color: #333; }
            h1, h2 { text-align: center; margin: 2px 0; font-family: sans-serif; }
            h1 { font-size: 16px; font-weight: bold; color: #111; letter-spacing: 0.5px; }
            h2 { font-size: 12px; font-weight: normal; margin-bottom: 25px; text-transform: uppercase; color: #555; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            th, td { border: 1px solid #222; padding: 10px 8px; text-align: center; font-size: 11px; }
            th { background-color: #f5f5f5; font-weight: bold; text-transform: uppercase; }
            .class-header { background-color: #eef7f2; font-weight: 800; font-size: 11.5px; }
            .class-header-xi { background-color: #f0f7fc; font-weight: 800; font-size: 11.5px; }
            .date-col { font-weight: bold; text-align: left; }
            .time-col { font-family: monospace; font-weight: bold; }
            .sign-section { margin-top: 50px; float: right; text-align: center; width: 250px; font-size: 11px; }
            .sign-title { margin-bottom: 70px; }
          </style>
        </head>
        <body>
          <div style="text-align: center; margin-bottom: 10px;">
            <span style="font-weight: bold; text-transform: uppercase; border: 1.5px solid #222; padding: 4px 10px; font-size: 10px; letter-spacing: 1px;">DOKUMEN UTAMA PANITIA</span>
          </div>
          <h1 style="margin-top: 15px;">JADWAL ASESMEN SUMATIF AKHIR TAHUN (ASAT)</h1>
          <h2>SMK MUHAMMADIYAH KALIBAWANG - TAHUN AJARAN 2025/2026</h2>
          
          <table>
            <thead>
              <tr>
                <th rowspan="2" style="width: 4%">No</th>
                <th rowspan="2" style="width: 15%">Hari & Tanggal</th>
                <th rowspan="2" style="width: 13%">Waktu</th>
                <th colspan="3" class="class-header">Kelas X</th>
                <th colspan="3" class="class-header-xi">Kelas XI</th>
              </tr>
              <tr>
                <th style="width: 11.3%">AKL</th>
                <th style="width: 11.3%">TSM</th>
                <th style="width: 11.3%">DKV</th>
                <th style="width: 11.3%">AKL</th>
                <th style="width: 11.3%">MPLB</th>
                <th style="width: 11.3%">DKV</th>
              </tr>
            </thead>
            <tbody>
              \${schedules.map(item => \`
                <tr>
                  <td style="font-weight: bold;">\${item.no}</td>
                  <td class="date-col">\${item.day}, \${item.dateDisplay}</td>
                  <td class="time-col">\${item.time}</td>
                  <td style="\${item.subjects.X.AKL === '-' ? 'color:#888;' : 'font-weight: 500;'}>\${item.subjects.X.AKL}</td>
                  <td style="\${item.subjects.X.TSM === '-' ? 'color:#888;' : 'font-weight: 500;'}>\${item.subjects.X.TSM}</td>
                  <td style="\${item.subjects.X.DKV === '-' ? 'color:#888;' : 'font-weight: 500;'}>\${item.subjects.X.DKV}</td>
                  <td style="\${item.subjects.XI.AKL === '-' ? 'color:#888;' : 'font-weight: 500;'}>\${item.subjects.XI.AKL}</td>
                  <td style="\${item.subjects.XI.MPLB === '-' ? 'color:#888;' : 'font-weight: 500;'}>\${item.subjects.XI.MPLB}</td>
                  <td style="\${item.subjects.XI.DKV === '-' ? 'color:#888;' : 'font-weight: 500;'}>\${item.subjects.XI.DKV}</td>
                </tr>
              \`).join('')}
            </tbody>
          </table>
          
          <div class="sign-section">
            <p>Kalibawang, Mei 2026</p>
            <p class="sign-title">Panitia Ujian ASAT</p>
            <p style="text-decoration: underline; font-weight: bold;">_______________________</p>
            <p style="font-size: 10px; color: #555; margin-top: 4px;">NBM/NIP Panitia Sekolah</p>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 500);
  };


  // --- ADMIN LOGIN BOX SCREEN ---
  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto my-12 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden text-gray-700 font-sans">
        <div className="p-8 bg-gradient-to-br from-slate-900 to-slate-800 text-white text-center relative overflow-hidden">
          {/* Background decorative logo watermark */}
          <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 opacity-5 select-none pointer-events-none">
            <SchoolLogo size={180} />
          </div>
          <div className="mx-auto w-16 h-16 transform hover:scale-105 transition-transform duration-300 mb-3 drop-shadow-md">
            <SchoolLogo size="100%" logoUrl={settings.logoUrl} />
          </div>
          <h2 className="text-xl font-bold tracking-tight">Panel Administrasi CBT</h2>
          <p className="text-xs text-slate-300 mt-1">Masukkan PIN / Kunci Keamanan CBT ASAT Anda</p>
        </div>

        <form onSubmit={handleLoginSubmit} className="p-8 space-y-6">
          {authError && (
            <div className="flex bg-rose-50 border border-rose-200 text-rose-700 rounded-lg p-3 text-sm items-center space-x-2">
              <ShieldAlert className="w-5 h-5 flex-shrink-0" />
              <span className="font-semibold">{authError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-2">
              PIN AKSES GURU
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password"
                className="w-full pl-4 pr-10 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all font-mono placeholder:font-sans placeholder:text-gray-400 font-bold"
                required
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 text-xs font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
            >
              Kembali
            </button>
            <button
              type="submit"
              className="flex-1 py-3 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition shadow-md shadow-emerald-600/20"
            >
              Log In
            </button>
          </div>
        </form>
      </div>
    );
  }

  // --- RENDERING ADMIN WORKSPACE CORE ---
  return (
    <div className="bg-slate-50 min-h-screen text-gray-700 font-sans">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
        
        {/* Left menu sidebar navigation */}
        <div className="md:col-span-1 bg-white border border-gray-200 rounded-2xl p-5 space-y-5 shadow-sm">
          <div className="pb-4 border-b border-gray-100 flex items-center space-x-3.5">
            <div className="w-10 h-10 flex-shrink-0">
              <SchoolLogo size="100%" logoUrl={settings.logoUrl} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-emerald-700 font-extrabold text-xs tracking-wider uppercase truncate leading-tight">
                {settings.schoolName || 'SMK MUHAMMADIYAH'}
              </div>
              <div className="flex items-center space-x-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="text-[9px] uppercase font-bold text-gray-400 tracking-widest">
                  PANEL ADMIN
                </span>
              </div>
            </div>
          </div>

          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 px-3 hidden md:block">
            MENU UTAMA
          </div>
          
          <div className="flex flex-row md:flex-col overflow-x-auto md:overflow-x-visible gap-2 pb-2 md:pb-0 md:space-y-1 no-scrollbar -mx-5 px-5 md:mx-0 md:px-0">
            
            <button
              onClick={() => { setActiveTab('structure'); }}
              className={`whitespace-nowrap flex-shrink-0 md:w-full flex items-center space-x-2.5 md:space-x-3 px-3.5 md:px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'structure'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/10'
                  : 'bg-slate-100/70 md:bg-transparent hover:bg-gray-100 text-gray-650 hover:text-gray-950 mt-0'
              }`}
            >
              <Layers className={`w-4 h-4 flex-shrink-0 ${activeTab === 'structure' ? 'text-white' : 'text-emerald-600 md:text-inherit'}`} />
              <span>Struktur Sekolah</span>
            </button>

            <button
              onClick={() => { setActiveTab('exams'); }}
              className={`whitespace-nowrap flex-shrink-0 md:w-full flex items-center space-x-2.5 md:space-x-3 px-3.5 md:px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'exams'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/10'
                  : 'bg-slate-100/70 md:bg-transparent hover:bg-gray-100 text-gray-650 hover:text-gray-950'
              }`}
            >
              <ClipboardList className={`w-4 h-4 flex-shrink-0 ${activeTab === 'exams' ? 'text-white' : 'text-emerald-600 md:text-inherit'}`} />
              <span>Konfigurasi Ujian</span>
            </button>

            <button
              onClick={() => { setActiveTab('tokens'); }}
              className={`whitespace-nowrap flex-shrink-0 md:w-full flex items-center space-x-2.5 md:space-x-3 px-3.5 md:px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'tokens'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/10'
                  : 'bg-slate-100/70 md:bg-transparent hover:bg-gray-100 text-gray-650 hover:text-gray-950'
              }`}
            >
              <Key className={`w-4 h-4 flex-shrink-0 ${activeTab === 'tokens' ? 'text-white' : 'text-emerald-600 md:text-inherit'}`} />
              <span>Menu Token Sesi</span>
            </button>


            <button
              onClick={() => { setActiveTab('templates'); }}
              className={`whitespace-nowrap flex-shrink-0 md:w-full flex items-center space-x-2.5 md:space-x-3 px-3.5 md:px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'templates'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/10'
                  : 'bg-slate-100/70 md:bg-transparent hover:bg-gray-100 text-gray-650 hover:text-gray-950'
              }`}
            >
              <FolderClosed className={`w-4 h-4 flex-shrink-0 ${activeTab === 'templates' ? 'text-white' : 'text-emerald-600 md:text-inherit'}`} />
              <span>Bank Soal (Template)</span>
            </button>

            <button
              onClick={() => { setActiveTab('settings'); }}
              className={`whitespace-nowrap flex-shrink-0 md:w-full flex items-center space-x-2.5 md:space-x-3 px-3.5 md:px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/10'
                  : 'bg-slate-100/70 md:bg-transparent hover:bg-gray-100 text-gray-650 hover:text-gray-950'
              }`}
            >
              <SettingsIcon className={`w-4 h-4 flex-shrink-0 ${activeTab === 'settings' ? 'text-white' : 'text-emerald-600 md:text-inherit'}`} />
              <span>Pengaturan Sistem</span>
            </button>
          </div>
 
          <div className="pt-4 border-t border-gray-100 flex flex-col gap-2">
            <div className="flex flex-wrap sm:flex-nowrap md:flex-col items-center justify-between gap-2 w-full">
              <button
                onClick={onClose}
                className="flex-1 md:w-full flex items-center justify-center md:justify-start space-x-2.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-rose-50/70 md:bg-transparent hover:bg-rose-50 text-rose-600 hover:text-rose-700 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4 flex-shrink-0" />
                <span>Portal Siswa</span>
              </button>
              <div className="flex items-center justify-between gap-3 text-[10px] font-bold px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200/80 md:w-full">
                <span className="flex items-center gap-1.5 text-slate-600 font-extrabold">
                  <Database className="w-3 h-3 text-amber-500 flex-shrink-0" />
                  <span>MySQL DB</span>
                </span>
                <span className={`inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider ${
                  dbStatus.connected ? 'text-emerald-600' : 'text-amber-600'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${dbStatus.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
                  {dbStatus.connected ? 'Online' : 'Lokal'}
                </span>
              </div>
            </div>
            <div className="text-[9px] text-gray-400 font-bold uppercase tracking-widest text-center">
              Version 1.0.2 • CBT Engine
            </div>
          </div>
        </div>

        {/* Right side workspace views */}
        <div className="md:col-span-3 space-y-6 min-w-0">

          {/* TAB 1: STRUKTUR SEKOLAH */}
          {activeTab === 'structure' && (
            <div className="space-y-6">
              
              <div className="bg-white border border-gray-250/60 rounded-2xl p-6 shadow-sm">
                <h2 className="text-xl font-extrabold text-gray-900 tracking-tight">Struktur Sekolah</h2>
                <p className="text-xs text-gray-500 mt-0.5">Kelola data tingkatan Kelas dan Kompetensi Keahlian (Program Jurusan) dalam satu panel ringkas.</p>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                
                {/* Daftar Kelas Block */}
                <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
                  <div className="flex justify-between items-center pb-3 border-b border-gray-100">
                    <div>
                      <h3 className="font-bold text-gray-900 text-sm">DAFTAR KELAS</h3>
                      <p className="text-[11px] text-gray-400 leading-none mt-0.5">Kelola tingkatan kelas aktif</p>
                    </div>
                    <button
                      onClick={triggerNewClass}
                      className="flex items-center space-x-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Kelas</span>
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[400px] overflow-y-auto">
                    {classes.map(cls => (
                      <div key={cls.id} className="flex items-center justify-between p-3.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-100 rounded-xl transition-colors">
                        <div className="flex items-center space-x-3.5">
                          <div className="w-9 h-9 rounded-lg bg-slate-800 text-white font-mono text-sm font-bold flex items-center justify-center">
                            {cls.code}
                          </div>
                          <div>
                            <h4 className="font-extrabold text-xs text-slate-800 uppercase">{cls.name}</h4>
                            <span className="text-[10px] text-slate-400 font-mono font-medium">{cls.id}</span>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => handleEditClass(cls)}
                            className="p-1 text-slate-400 hover:text-emerald-600 rounded transition"
                            title="Edit"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteClass(cls.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {classes.length === 0 && (
                      <div className="text-center py-8 text-xs text-gray-400">Belum ada tingkatan kelas terdaftar.</div>
                    )}
                  </div>
                </div>

                {/* Daftar Jurusan Block */}
                <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
                  <div className="flex justify-between items-center pb-3 border-b border-gray-100">
                    <div>
                      <h3 className="font-bold text-gray-900 text-sm">DAFTAR JURUSAN</h3>
                      <p className="text-[11px] text-gray-400 leading-none mt-0.5">Kelola kompetensi keahlian</p>
                    </div>
                    <button
                      onClick={triggerNewMajor}
                      className="flex items-center space-x-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Jurusan</span>
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[400px] overflow-y-auto">
                    {majors.map(m => (
                      <div key={m.id} className="flex items-center justify-between p-3.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-100 rounded-xl transition-colors">
                        <div className="flex items-center space-x-3.5">
                          <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 font-mono text-xs font-bold flex items-center justify-center">
                            <GraduationCap className="w-4.5 h-4.5 text-slate-600" />
                          </div>
                          <div>
                            <h4 className="font-extrabold text-xs text-slate-800 uppercase max-w-[180px] sm:max-w-xs truncate">{m.name}</h4>
                            <span className="text-[10px] text-slate-400 font-mono font-bold uppercase">ID: {m.id}</span>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => handleEditMajor(m)}
                            className="p-1 text-slate-400 hover:text-emerald-600 rounded transition"
                            title="Edit"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteMajor(m.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {majors.length === 0 && (
                      <div className="text-center py-8 text-xs text-gray-400">Belum ada jurusan terdaftar.</div>
                    )}
                  </div>
                </div>

              </div>

            </div>
          )}

          {/* TAB 2: KONFIGURASI UJIAN / ACTIVE EXAMS */}
          {activeTab === 'exams' && (
            <div className="space-y-6">
              
              <div className="bg-white border border-gray-250/60 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h2 className="text-xl font-extrabold text-gray-900 tracking-tight">Konfigurasi Ujian Aktif</h2>
                  <p className="text-xs text-gray-500 mt-0.5">Buat, edit, dan awasi token soal ujian yang sedang berlangsung secara real-time.</p>
                </div>
                <button
                  onClick={triggerNewExam}
                  className="flex items-center space-x-1.5 px-4.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Jadwal Ujian</span>
                </button>
              </div>

              {/* Exams list table card panel */}
              <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
                {exams.length === 0 ? (
                  <div className="p-12 text-center text-gray-400">
                    <Database className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                    <p className="font-bold text-sm">Belum Ada Jadwal Ujian Aktif</p>
                    <p className="text-xs text-gray-400 max-w-sm mx-auto mt-1">Silakan jadwalkan baru di atas atau salin langsung dari Bank Soal Template!</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-gray-50 text-[10px] font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100">
                          <th className="py-3.5 px-6">Mata Pelajaran</th>
                          <th className="py-3.5 px-4">Tanggal</th>
                          <th className="py-3.5 px-4">Durasi</th>
                          <th className="py-3.5 px-4">Target Enrolment</th>
                          <th className="py-3.5 px-6 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-xs text-gray-700">
                        {exams.map(exam => {
                          const customCls = exam.targetClasses || [exam.classLevel];
                          const customMj = exam.targetMajors || [exam.majorId];
                          return (
                            <tr key={exam.id} className="hover:bg-gray-50/50 transition-colors">
                              <td className="py-4 px-6 md:max-w-[280px]">
                                <div className="font-bold text-gray-950 text-xs sm:text-sm">{exam.subject}</div>
                                <div className="flex items-center space-x-1 mt-1 font-mono text-[10px] text-gray-400">
                                  <span>{exam.redirectUrl.length > 50 ? exam.redirectUrl.substring(0, 50) + '...' : exam.redirectUrl}</span>
                                  <a href={exam.redirectUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-600 hover:underline">
                                    <ExternalLink className="w-3 h-3 inline ml-0.5" />
                                  </a>
                                </div>
                              </td>
                              <td className="py-4 px-4 font-semibold text-gray-600 whitespace-nowrap">
                                {formatIndonesianDate(exam.date || '2026-05-25')}
                              </td>

                              <td className="py-4 px-4 font-bold text-gray-900 whitespace-nowrap">
                                {exam.durationMinutes} Mnt
                              </td>
                              <td className="py-4 px-4 space-y-1 md:max-w-[200px]">
                                <div className="flex items-center space-x-1.5 text-slate-800">
                                  <School className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                                  <span className="font-bold text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded truncate">
                                    {customCls.join(', ')}
                                  </span>
                                </div>
                                <div className="flex items-center space-x-1.5 text-slate-800">
                                  <GraduationCap className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                                  <span className="font-bold text-[10px] bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded truncate">
                                    {customMj.join(', ')}
                                  </span>
                                </div>
                                <div className="flex items-center space-x-1.5 text-slate-800">
                                  <Calendar className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                                  <span className="font-bold text-[10px] bg-sky-50 text-sky-850 px-1.5 py-0.5 rounded truncate">
                                    {exam.sessions && exam.sessions.length > 0 
                                      ? `Sesi ${[...exam.sessions].sort((a,b)=>a-b).join(', ')}` 
                                      : 'Sesi: Semua'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-4 px-6 text-right whitespace-nowrap">
                                <div className="flex justify-end items-center space-x-2">
                                  <button
                                    onClick={() => handleEditExam(exam)}
                                    className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded transition"
                                    title="Edit jadwal"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteExam(exam.id)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                                    title="Hapus"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

            </div>
          )}

          {/* TAB 3: BANK SOAL (TEMPLATE) */}
          {activeTab === 'templates' && (
            <div className="space-y-6">
              
              <div className="bg-white border border-gray-250/60 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <div className="flex items-center space-x-2">
                    <h2 className="text-xl font-extrabold text-gray-900 tracking-tight">Bank Soal (Template)</h2>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                      dbStatus.connected
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${dbStatus.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
                      {dbStatus.connected ? 'Tersimpan di MySQL' : 'Mode Lokal'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">Daftar master template naskah soal tersimpan permanen di tabel MySQL (`cbt_templates`). Klik 'Gunakan' untuk menjadwalkannya instan.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (onUpdateTemplates) {
                        await onUpdateTemplates([...templates]);
                        alert('Seluruh data Bank Soal (Template) berhasil dikonfirmasi dan disinkronkan!');
                      }
                    }}
                    disabled={isSyncing}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition border border-slate-200 cursor-pointer disabled:opacity-50"
                    title="Simpan & pastikan Bank Soal tersimpan di MySQL"
                  >
                    <CloudUpload className="w-3.5 h-3.5 text-amber-600" />
                    <span>Sinkron ke Cloud</span>
                  </button>

                  <button
                    onClick={triggerNewTemplate}
                    className="flex items-center space-x-1.5 px-4.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Template Soal</span>
                  </button>
                </div>
              </div>

              {/* Master Google Form Templates Table */}
              <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
                {templates.length === 0 ? (
                  <div className="p-12 text-center text-gray-400">
                    <FolderClosed className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                    <p className="font-bold text-sm">Belum Ada Master Template Soal</p>
                    <p className="text-xs text-gray-400 max-w-sm mx-auto mt-1">Silakan tambahkan naskah template master baru di atas dengan mudah.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-gray-50 text-[10px] font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100">
                          <th className="py-3.5 px-6">Mata Pelajaran</th>
                          <th className="py-3.5 px-4">Durasi</th>
                          <th className="py-3.5 px-4">Pilihan Kelas</th>
                          <th className="py-3.5 px-4">Pilihan Jurusan</th>
                          <th className="py-3.5 px-4">Link Google Form</th>
                          <th className="py-3.5 px-6 text-right">Tindakan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-xs text-gray-700">
                        {[...templates].sort((a, b) => a.subject.localeCompare(b.subject, 'id', { sensitivity: 'base' })).map(temp => (
                          <tr key={temp.id} className="hover:bg-gray-50/50 transition-colors">
                            <td className="py-4 px-6 font-extrabold text-slate-900 text-xs sm:text-sm">
                              {temp.subject}
                            </td>
                            <td className="py-4 px-4 font-bold text-slate-700">
                              {temp.durationMinutes} Menit
                            </td>
                            <td className="py-4 px-4">
                              <div className="flex flex-wrap gap-1 max-w-[150px]">
                                {(temp.targetClasses || []).length === 0 ? (
                                  <span className="text-[10px] text-gray-400 italic font-semibold">Belum dipilih</span>
                                ) : (
                                  (temp.targetClasses || []).map(code => (
                                    <span key={code} className="bg-emerald-50 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded font-extrabold border border-emerald-100">
                                      Kelas {code}
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <div className="flex flex-wrap gap-1 max-w-[200px]">
                                {(temp.targetMajors || []).length === 0 ? (
                                  <span className="text-[10px] text-gray-400 italic font-semibold">Belum dipilih</span>
                                ) : (
                                  (temp.targetMajors || []).map(majId => {
                                    const m = majors.find(x => x.id === majId);
                                    return (
                                      <span key={majId} className="bg-blue-50 text-blue-800 text-[10px] px-1.5 py-0.5 rounded font-extrabold border border-blue-100" title={m?.name}>
                                        {m?.code || majId}
                                      </span>
                                    );
                                  })
                                )}
                              </div>
                            </td>
                            <td className="py-4 px-4 font-mono text-[11px] text-gray-400 max-w-[240px] truncate">
                              {temp.redirectUrl ? (
                                <a href={temp.redirectUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline flex items-center space-x-0.5">
                                  <span className="truncate">{temp.redirectUrl}</span>
                                  <ExternalLink className="w-3 h-3 flex-shrink-0" />
                                </a>
                              ) : (
                                <span className="text-gray-400 italic font-sans text-xs">(Kosong)</span>
                              )}
                            </td>
                            <td className="py-4 px-6 text-right">
                              <div className="flex justify-end items-center space-x-3.5">
                                <button
                                  onClick={() => handleUseTemplate(temp)}
                                  className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 hover:border-emerald-300 rounded-lg text-xs font-extrabold transition"
                                  title="Gunakan template untuk langsung menjadwalkan"
                                >
                                  <Calendar className="w-3.5 h-3.5" />
                                  <span>Gunakan</span>
                                </button>
                                <button
                                  onClick={() => handleEditTemplate(temp)}
                                  className="p-1 text-slate-400 hover:text-emerald-600 transition"
                                  title="Edit master template"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteTemplate(temp.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 transition"
                                  title="Hapus"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

            </div>
          )}

          {/* TAB 4: SYSTEM SETTINGS PARAMETERS */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
              <div className="p-6 border-b border-gray-100">
                <h3 className="font-extrabold text-gray-950 text-base">Parameter Sistem CBT</h3>
                <p className="text-xs text-gray-400">Informasi sekolah, tahun pembelajaran, dan konfigurasi portal utama</p>
              </div>

              <div className="p-6 space-y-6">
                {settingsSuccessMsg && (
                  <div className="flex bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg p-3.5 text-xs font-bold items-center space-x-2">
                    <CheckCircle className="w-4.5 h-4.5 flex-shrink-0 text-emerald-600" />
                    <span>{settingsSuccessMsg}</span>
                  </div>
                )}

                {settingsErrorMsg && (
                  <div className="flex bg-rose-50 border border-rose-200 text-rose-700 rounded-lg p-3.5 text-xs font-bold items-center space-x-2">
                    <ShieldAlert className="w-4.5 h-4.5 flex-shrink-0 text-rose-600" />
                    <span>{settingsErrorMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-extrabold text-gray-600 mb-1.5 uppercase tracking-wider">Nama Instansi / Sekolah</label>
                    <input
                      type="text"
                      value={schoolNameInput}
                      onChange={(e) => {
                        setSchoolNameInput(e.target.value);
                        setIsSettingsDirty(true);
                        setSettingsSuccessMsg('');
                        setSettingsErrorMsg('');
                      }}
                      placeholder="Contoh: SMK MUHAMMADIYAH KALIBAWANG"
                      className="w-full px-3.5 py-2.5 border rounded-lg text-xs font-bold focus:ring-2 focus:ring-emerald-500 outline-none text-gray-900"
                      required
                    />
                  </div>

                  {/* Logo Upload Section */}
                  <div className="md:col-span-2 bg-slate-50 border border-slate-200/80 rounded-2xl p-4.5 space-y-3">
                    <div>
                      <label className="block text-xs font-extrabold text-gray-800 uppercase tracking-wider mb-1">
                        Logo Sekolah / Instansi (PNG / Gambar)
                      </label>
                      <p className="text-[11.5px] text-gray-500">
                        Unggah file logo sekolah dalam format <strong>PNG (disarankan transparan)</strong>, JPG, atau SVG. Logo otomatis dioptimalkan ukurannya agar cepat tersimpan.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-1">
                      {/* Preview Box */}
                      <div className="flex items-center space-x-3.5 bg-white p-3 rounded-xl border border-gray-200 shrink-0 shadow-xs">
                        <div className="w-14 h-14 flex items-center justify-center rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                          {logoUrlInput ? (
                            <img src={logoUrlInput} alt="Preview Logo" className="w-full h-full object-contain p-1" />
                          ) : (
                            <SchoolLogo size={48} />
                          )}
                        </div>
                        <div>
                          <span className="text-xs font-bold text-gray-900 block">
                            {logoUrlInput ? 'Logo Kustom Aktif' : 'Logo Default (Standard)'}
                          </span>
                          <span className="text-[10.5px] text-gray-400 block mt-0.5">
                            {logoUrlInput ? 'PNG / Image Data URL' : 'Ikon Cap Wisuda Default'}
                          </span>
                        </div>
                      </div>

                      {/* Upload & Delete Buttons */}
                      <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                        <label className="cursor-pointer inline-flex items-center justify-center space-x-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold transition shadow-sm active:scale-98">
                          <Plus className="w-4 h-4" />
                          <span>Pilih File Logo PNG</span>
                          <input 
                            type="file" 
                            accept="image/png, image/jpeg, image/webp, image/svg+xml" 
                            onChange={handleLogoUpload} 
                            className="hidden" 
                          />
                        </label>

                        {logoUrlInput && (
                          <button
                            type="button"
                            onClick={() => {
                              setLogoUrlInput('');
                              setIsSettingsDirty(true);
                              setSettingsSuccessMsg('');
                              setSettingsErrorMsg('');
                            }}
                            className="inline-flex items-center justify-center space-x-1.5 px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus Logo</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-gray-600 mb-1.5 uppercase tracking-wider">Nama Singkat Ujian / Header System</label>
                    <input
                      type="text"
                      value={examNameShortInput}
                      onChange={(e) => {
                        setExamNameShortInput(e.target.value);
                        setIsSettingsDirty(true);
                        setSettingsSuccessMsg('');
                        setSettingsErrorMsg('');
                      }}
                      placeholder="Contoh: CBT ASAT, CBT PAS, CBT PAT"
                      className="w-full px-3.5 py-2.5 border rounded-lg text-xs font-bold focus:ring-2 focus:ring-emerald-500 outline-none text-gray-900"
                      required
                    />
                    <p className="text-[10.5px] text-gray-400 mt-1">Ditampilkan pada bilah menu header (Navbar)</p>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-gray-600 mb-1.5 uppercase tracking-wider">Nama Lengkap Ujian / Dashboard</label>
                    <input
                      type="text"
                      value={examNameLongInput}
                      onChange={(e) => {
                        setExamNameLongInput(e.target.value);
                        setIsSettingsDirty(true);
                        setSettingsSuccessMsg('');
                        setSettingsErrorMsg('');
                      }}
                      placeholder="Contoh: ASESMEN SUMATIF AKHIR TAHUN, PENILAIAN AKHIR SEMESTER"
                      className="w-full px-3.5 py-2.5 border rounded-lg text-xs font-bold focus:ring-2 focus:ring-emerald-500 outline-none text-gray-900"
                      required
                    />
                    <p className="text-[10.5px] text-gray-400 mt-1">Ditampilkan sebagai salam/judul utama di halaman siswa</p>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-gray-600 mb-1.5 uppercase tracking-wider">Tahun Pelajaran (TP)</label>
                    <input
                      type="text"
                      value={academicYearInput}
                      onChange={(e) => {
                        setAcademicYearInput(e.target.value);
                        setIsSettingsDirty(true);
                        setSettingsSuccessMsg('');
                        setSettingsErrorMsg('');
                      }}
                      placeholder="Contoh: TP 2025/2026"
                      className="w-full px-3.5 py-2.5 border rounded-lg text-xs font-bold focus:ring-2 focus:ring-emerald-500 outline-none text-gray-700 font-medium"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-gray-600 mb-1.5 uppercase tracking-wider">PIN Akses Kontrol Admin</label>
                    <input
                      type="password"
                      value={adminPasswordInput}
                      onChange={(e) => {
                        setAdminPasswordInput(e.target.value);
                        setIsSettingsDirty(true);
                        setSettingsSuccessMsg('');
                        setSettingsErrorMsg('');
                      }}
                      placeholder="PIN admin keamanan"
                      className="w-full px-3.5 py-2.5 border border-emerald-200 outline-none rounded-lg text-xs font-mono font-bold text-emerald-800 bg-emerald-50/10 focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                  </div>

                  <div className="md:col-span-2 bg-slate-50/50 rounded-2xl p-4.5 border border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="font-extrabold text-xs text-gray-900">Portal Ujian Status Aktif</h4>
                      <p className="text-[11.5px] text-gray-400 mt-0.5 max-w-md">Apabila status dinonaktifkan / offline, seluruh siswa tidak dapat masuk ujian sampai diaktifkan kembali.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSystemOnlineInput(!isSystemOnlineInput);
                        setIsSettingsDirty(true);
                        setSettingsSuccessMsg('');
                        setSettingsErrorMsg('');
                      }}
                      className={`font-semibold text-xs uppercase tracking-wider px-4 py-2 rounded-lg border shadow-sm transition-all whitespace-nowrap text-center cursor-pointer ${
                        isSystemOnlineInput 
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100' 
                          : 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100'
                      }`}
                    >
                      {isSystemOnlineInput ? 'Status: ONLINE' : 'Status: OFFLINE'}
                    </button>
                  </div>

                  {/* MYSQL (HOSTINGER / CPANEL) INTEGRATION STATUS CARD */}
                  <div className="md:col-span-2 bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-5 text-white shadow-md space-y-4">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-700/60">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                          <Database className="w-5 h-5 text-amber-400" />
                        </div>
                        <div>
                          <div className="flex items-center space-x-2">
                            <h4 className="font-extrabold text-sm text-white">Status Database MySQL (Hostinger / cPanel)</h4>
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                              dbStatus.connected 
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' 
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${dbStatus.connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
                              {dbStatus.connected ? 'TERHUBUNG (MYSQL)' : 'MODE LOKAL'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-0.5">
                            Semua konfigurasi kelas, jurusan, mapel ujian, template Google Form, dan sesi disinkronkan ke MySQL melalui <code className="text-amber-300 font-mono">api.php</code>.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-stretch sm:self-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => onTriggerDbSync()}
                          disabled={isSyncing}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center space-x-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition border border-slate-700 cursor-pointer disabled:opacity-50"
                          title="Tarik & sinkronisasi data terbaru dari MySQL"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-amber-400' : 'text-slate-400'}`} />
                          <span>{isSyncing ? 'Menyinkron...' : 'Sync MySQL'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (confirm('Apakah Anda yakin ingin mengunggah seluruh data lokal saat ini untuk menimpa/memperbarui data di database MySQL?')) {
                              onForcePushToDb();
                            }
                          }}
                          disabled={isSyncing}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center space-x-1.5 px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl text-xs transition shadow cursor-pointer disabled:opacity-50"
                          title="Paksa upload & timpa seluruh konfigurasi ke MySQL"
                        >
                          <CloudUpload className="w-3.5 h-3.5" />
                          <span>Upload ke MySQL</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="bg-slate-800/60 rounded-xl p-3 border border-slate-700/50">
                        <span className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider">Endpoint & Database</span>
                        <span className="font-mono font-bold text-amber-300 text-[11px] truncate block mt-0.5">
                          {dbStatus.databaseName ? `${dbStatus.databaseName} (api.php)` : './api.php + db_config.php'}
                        </span>
                      </div>
                      <div className="bg-slate-800/60 rounded-xl p-3 border border-slate-700/50">
                        <span className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider">Tabel MySQL</span>
                        <span className="font-bold text-emerald-400 text-[11px] block mt-0.5">
                          cbt_classes, cbt_exams, cbt_templates, cbt_settings
                        </span>
                      </div>
                      <div className="bg-slate-800/60 rounded-xl p-3 border border-slate-700/50">
                        <span className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider">Status Koneksi</span>
                        <span className="font-bold text-slate-200 text-[11px] block mt-0.5 truncate" title={dbStatus.message}>
                          {dbStatus.message || 'Koneksi aktif'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* DANGER ZONE: KOSONGKAN SEMUA DATA */}
                  <div className="md:col-span-2 bg-rose-50 border border-rose-200 rounded-2xl p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="flex items-start space-x-3">
                        <div className="w-10 h-10 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center shrink-0 text-rose-600 mt-0.5">
                          <Trash2 className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-extrabold text-sm text-rose-950">Zona Berbahaya: Kosongkan Semua Data</h4>
                          <p className="text-[11.5px] text-rose-700 mt-0.5 max-w-xl">
                            Tindakan ini akan menghapus dan mengosongkan seluruh data aplikasi (jadwal ujian, bank soal/template, tingkatan kelas, jurusan, sesi/token) baik di perangkat lokal maupun di database MySQL.
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          const confirm1 = confirm('PERINGATAN: Apakah Anda benar-benar yakin ingin MENGOSONGKAN SEMUA DATA di aplikasi dan database cloud?');
                          if (!confirm1) return;
                          const confirm2 = prompt('Ketik "KOSONGKAN" untuk mengonfirmasi penghapusan permanen:');
                          if (confirm2 !== 'KOSONGKAN') {
                            alert('Konfirmasi dibatalkan. Data tidak dihapus.');
                            return;
                          }
                          await onClearAllData();
                        }}
                        className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black transition shadow-sm whitespace-nowrap cursor-pointer flex items-center space-x-1.5 shrink-0 self-stretch sm:self-auto justify-center"
                      >
                        <Trash className="w-3.5 h-3.5" />
                        <span>Kosongkan Semua Data</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4.5 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="text-xs font-bold flex items-center space-x-2">
                  {settingsSuccessMsg ? (
                    <span className="text-emerald-700 flex items-center space-x-1.5">
                      <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>{settingsSuccessMsg}</span>
                    </span>
                  ) : settingsErrorMsg ? (
                    <span className="text-rose-700 flex items-center space-x-1.5">
                      <ShieldAlert className="w-4 h-4 text-rose-600 flex-shrink-0" />
                      <span>{settingsErrorMsg}</span>
                    </span>
                  ) : isSettingsDirty ? (
                    <span className="text-amber-700 flex items-center space-x-1.5">
                      <Info className="w-4 h-4 text-amber-600 flex-shrink-0" />
                      <span>Ada perubahan yang belum disimpan.</span>
                    </span>
                  ) : (
                    <span className="text-gray-400 font-medium">Klik Simpan Konfigurasi untuk menerapkan perubahan.</span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="inline-flex items-center justify-center space-x-1.5 px-5 py-2.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 transition shadow-md shadow-emerald-600/10 cursor-pointer shrink-0"
                >
                  {isSavingSettings ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{isSavingSettings ? 'Menyimpan...' : 'Simpan Konfigurasi'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 5: SCHEDULE MATRIX MANAGEMENT */}
          {activeTab === 'schedule' && (
            <div className="space-y-6">
              
              {/* Header Title Block */}
              <div className="bg-white border border-gray-250/60 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1 font-sans">
                  <div className="inline-flex items-center space-x-2 bg-emerald-50 text-emerald-800 rounded-full px-3.5 py-1 text-xs font-bold border border-emerald-100">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>Tahun Ajaran 2025/2026</span>
                  </div>
                  <h2 className="text-xl font-black text-gray-900 tracking-tight mt-1 animate-in slide-in-from-left duration-250">Jadwal Acuan Ujian ASAT</h2>
                  <p className="text-xs text-gray-400">Sinkronisasi & visualisasi jadwal Asesmen Sumatif Akhir Tahun (ASAT) SMK Muhammadiyah Kalibawang.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 flex-shrink-0 w-full md:w-auto">
                  <button
                    type="button"
                    onClick={handleOpenAddSchedule}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold transition shadow-sm cursor-pointer font-sans"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Slot Jadwal</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetSchedule}
                    className="inline-flex items-center space-x-1.5 px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition border border-slate-200 cursor-pointer font-sans"
                    title="Reset ke Jadwal Default Official"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Reset Default</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrintSchedule}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer font-sans"
                  >
                    <span>Cetak Jadwal (A4)</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Statistics Row Card & CBT Configuration Progress */}
              {(() => {
                const totalReq = getRequiredExams().length;
                const activeCbt = getRequiredExams().filter(req => checkedSchedules[`${req.level}-${req.majorCode}-${req.subjectName}`]).length;
                const percent = totalReq > 0 ? Math.round((activeCbt / totalReq) * 100) : 0;
                const daysCount = getGroupedScheduleByDay().length;
                
                return (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
                    <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm flex items-center space-x-4 font-sans">
                      <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                        <Calendar className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Hari ASAT</span>
                        <span className="text-lg font-black text-slate-800">{daysCount} Hari Ujian</span>
                      </div>
                    </div>

                    <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm flex items-center space-x-4 font-sans">
                      <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Jadwal Sesi</span>
                        <span className="text-lg font-black text-slate-800">{schedules.length} Slot Sesi</span>
                      </div>
                    </div>

                    <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm flex items-center space-x-4 font-sans col-span-1 md:col-span-2 flex-col sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center space-x-4">
                        <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
                          <Laptop className="w-5 h-5 animate-pulse" />
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Kesiapan Berkas Ujian (Ceklist)</span>
                          <span className="text-[15px] font-black text-slate-800">{activeCbt} / {totalReq} Mapel Siap ({percent}%)</span>
                        </div>
                      </div>
                      {/* Interactive Progress Bar */}
                      <div className="w-full sm:w-1/3 mt-3 sm:mt-0 bg-gray-100 rounded-full h-3 overflow-hidden border border-gray-200">
                        <div 
                          style={{ width: `${percent}%` }}
                          className={`h-full transition-all duration-500 rounded-full ${
                            percent === 100 ? 'bg-gradient-to-r from-emerald-500 to-teal-500' :
                            percent > 50 ? 'bg-gradient-to-r from-amber-500 to-emerald-500' : 'bg-gradient-to-r from-rose-500 to-amber-500'
                          }`}
                        ></div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Filtering Controls Card */}
              <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4 font-sans">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-gray-100">
                  <div>
                    <h3 className="font-extrabold text-sm text-gray-900 uppercase tracking-wide">Pencarian & Penapisan Jadwal</h3>
                    <p className="text-[11px] text-gray-400">Gunakan filter untuk mempersempit jadwal per sesi di bawah atau melihat kelengkapan mapel.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Search Bar */}
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5 font-sans">MAPEL ATAU KATA KUNCI</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={scheduleSearch}
                        onChange={(e) => setScheduleSearch(e.target.value)}
                        placeholder="Nama mapel, hari, atau kode..."
                        className="w-full pl-9 pr-4 py-2.5 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all text-gray-700"
                      />
                      <span className="absolute left-3 top-3 text-gray-400">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                        </svg>
                      </span>
                    </div>
                  </div>

                  {/* Class Filter */}
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5 font-sans">TINGKATAN KELAS</label>
                    <select
                      value={scheduleClassFilter}
                      onChange={(e: any) => setScheduleClassFilter(e.target.value)}
                      className="w-full px-4 py-2.5 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all text-gray-700 font-bold"
                    >
                      <option value="All">Semua Tingkat (X & XI)</option>
                      <option value="X">Hanya KELAS X</option>
                      <option value="XI">Hanya KELAS XI</option>
                    </select>
                  </div>

                  {/* Major Filter */}
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5 font-sans">KOMPETENSI KEAHLIAN (JURUSAN)</label>
                    <select
                      value={scheduleMajorFilter}
                      onChange={(e: any) => setScheduleMajorFilter(e.target.value)}
                      className="w-full px-4 py-2.5 text-xs rounded-lg border border-gray-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all text-gray-700 font-bold"
                    >
                      <option value="All">Semua Kompetensi Keahlian</option>
                      <option value="AKL">AKL - Akuntansi & Keuangan Lembaga</option>
                      <option value="TSM">TSM - Teknik Sepeda Motor</option>
                      <option value="DKV">DKV - Desain Komunikasi Visual</option>
                      <option value="MPLB">MPLB - Manajemen Perkantoran Layanan Bisnis</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Main Contents Grid - Split screen layout */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start font-sans">
                
                {/* LEFT COLUMN: Visual Grouped Schedule per Day & Sesi (lg:col-span-8) */}
                <div className="lg:col-span-8 space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-sm text-gray-700 uppercase tracking-wider flex items-center space-x-2">
                      <span>📆 JALUR JADWAL PILIHAN (PER HARI & SESI)</span>
                    </h3>
                    <span className="text-xs bg-slate-100 border text-slate-700 rounded-full px-3 py-1 font-semibold">
                      {getGroupedScheduleByDay().length} Hari Terkonsolidasi
                    </span>
                  </div>

                  {getGroupedScheduleByDay().map((groupedDay, dayIdx) => {
                    const dayStatus = getDayCbtStatus(groupedDay.items);
                    
                    return (
                      <div key={groupedDay.date} className="bg-white border border-gray-250 rounded-2xl overflow-hidden shadow-sm hover:border-emerald-500/40 transition-all duration-200">
                        {/* Day Card Header with completions indicator */}
                        <div className="p-4 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-gray-150">
                          <div className="flex items-center space-x-3">
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-500 font-black text-xs text-white">
                              {dayIdx + 1}
                            </span>
                            <div>
                              <h4 className="font-black text-sm tracking-tight text-white leading-tight">
                                {groupedDay.day}, {groupedDay.dateDisplay}
                              </h4>
                              <p className="text-[10px] text-gray-300 font-mono">Kode Tanggal: {groupedDay.date}</p>
                            </div>
                          </div>
                          
                          {/* Daily completion status */}
                          <div className="flex items-center space-x-2 self-start sm:self-center">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              dayStatus.percent === 100 ? 'bg-emerald-600 text-emerald-100' :
                              dayStatus.activeNum > 0 ? 'bg-amber-600 text-amber-100' : 'bg-slate-700 text-gray-300'
                            }`}>
                              CBT: {dayStatus.activeNum} / {dayStatus.totalNum} Aktif
                            </span>
                          </div>
                        </div>

                        {/* Sessions inside this Day */}
                        <div className="divide-y divide-gray-100 bg-white">
                          {groupedDay.items.map((sessionItem, sesIdx) => {
                            return (
                              <div key={sessionItem.id} className="p-5 hover:bg-slate-50/50 transition duration-200">
                                
                                {/* Session Title / Time Section */}
                                <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-2">
                                  <div className="flex items-center space-x-2">
                                    <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded font-black text-[10px] uppercase tracking-wide">
                                      Sesi {sesIdx + 1}
                                    </span>
                                    <span className="text-xs font-mono font-bold text-gray-600">
                                      ⏰ {sessionItem.time}
                                    </span>
                                  </div>

                                  <div className="flex items-center space-x-1.5 font-sans">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditSchedule(sessionItem)}
                                      className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-[11px] font-bold transition flex items-center space-x-1 cursor-pointer border border-emerald-200/60"
                                      title="Edit Mapel & Waktu Sesi Ini"
                                    >
                                      <Edit className="w-3 h-3 text-emerald-600" />
                                      <span>Edit Slot</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteSchedule(sessionItem.id)}
                                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                      title="Hapus Slot Jadwal Ini"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* Subjects Grid Layout within the same Session Row */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  
                                  {/* CLASS X SECTION */}
                                  {(scheduleClassFilter === 'All' || scheduleClassFilter === 'X') && (
                                    <div className="bg-emerald-50/15 border border-emerald-100/60 rounded-xl p-3.5 space-y-3">
                                      <div className="flex items-center justify-between border-b border-emerald-100/30 pb-1.5">
                                        <span className="text-[10px] font-black text-emerald-800 uppercase tracking-widest">KELAS X (Sepuluh)</span>
                                        <span className="text-[9px] bg-emerald-100 border border-emerald-200 text-emerald-900 rounded px-1.5 py-0.5 font-bold uppercase">Tingkat 10</span>
                                      </div>
                                      <div className="space-y-2.5">
                                        {['AKL', 'TSM', 'DKV'].map(major => {
                                          const subject = sessionItem.subjects.X[major as keyof typeof sessionItem.subjects.X];
                                          if (!subject || subject === '-') return null;
                                          if (scheduleMajorFilter !== 'All' && scheduleMajorFilter !== major) return null;
                                          
                                          const isCbtActive = !!findActiveCbtExam(subject, 'X', major);
                                          
                                          return (
                                            <div key={major} className="flex items-start justify-between p-2 bg-white border border-gray-150/75 rounded-lg text-xs hover:border-gray-300 transition shadow-xs">
                                              <div className="space-y-1">
                                                <div className="flex items-center space-x-1.5">
                                                  <span className="px-1.5 py-0.5 bg-blue-50 border border-blue-200 text-blue-900 rounded text-[9px] font-extrabold uppercase">
                                                    {major}
                                                  </span>
                                                  <span className="font-extrabold text-slate-800 leading-tight text-[11px] block">{subject}</span>
                                                </div>
                                              </div>
                                              <div className="flex-shrink-0 ml-2">
                                                {renderSubjectCell(subject, 'X', major, sessionItem.date, sessionItem.time)}
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {/* CLASS XI SECTION */}
                                  {(scheduleClassFilter === 'All' || scheduleClassFilter === 'XI') && (
                                    <div className="bg-sky-50/15 border border-sky-100/60 rounded-xl p-3.5 space-y-3">
                                      <div className="flex items-center justify-between border-b border-sky-100/30 pb-1.5">
                                        <span className="text-[10px] font-black text-sky-800 uppercase tracking-widest">KELAS XI (Sebelas)</span>
                                        <span className="text-[9px] bg-sky-100 border border-sky-200 text-sky-900 rounded px-1.5 py-0.5 font-bold uppercase">Tingkat 11</span>
                                      </div>
                                      <div className="space-y-2.5">
                                        {['AKL', 'MPLB', 'DKV'].map(major => {
                                          const subject = sessionItem.subjects.XI[major as keyof typeof sessionItem.subjects.XI];
                                          if (!subject || subject === '-') return null;
                                          if (scheduleMajorFilter !== 'All' && scheduleMajorFilter !== major) return null;

                                          const isCbtActive = !!findActiveCbtExam(subject, 'XI', major);
                                          
                                          return (
                                            <div key={major} className="flex items-start justify-between p-2 bg-white border border-gray-150/75 rounded-lg text-xs hover:border-gray-300 transition shadow-xs">
                                              <div className="space-y-1">
                                                <div className="flex items-center space-x-1.5">
                                                  <span className="px-1.5 py-0.5 bg-sky-50 border border-sky-200 text-sky-900 rounded text-[9px] font-extrabold uppercase">
                                                    {major}
                                                  </span>
                                                  <span className="font-extrabold text-slate-800 leading-tight text-[11px] block">{subject}</span>
                                                </div>
                                              </div>
                                              <div className="flex-shrink-0 ml-2">
                                                {renderSubjectCell(subject, 'XI', major, sessionItem.date, sessionItem.time)}
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {getGroupedScheduleByDay().length === 0 && (
                    <div className="bg-white border border-dashed border-gray-300 rounded-3xl py-12 px-6 text-center text-gray-400 font-bold max-w-lg mx-auto">
                      Belum ada jadwal ujian ASAT yang cocok dengan kriteria pencarian atau filter yang Anda terapkan.
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN: Interactive CBT Exam Checklist Panel (lg:col-span-4) */}
                <div className="lg:col-span-4 space-y-6">
                  
                  {/* Checklist Header Title block */}
                  <div className="bg-slate-900 border border-slate-950 text-white rounded-3xl p-5 shadow-lg space-y-3.5 relative overflow-hidden">
                    <div className="absolute right-0 top-0 translate-x-1/4 -translate-y-1/4 opacity-10">
                      <ClipboardList className="w-40 h-40" />
                    </div>
                    <div className="space-y-1 relative z-10">
                      <span className="inline-flex items-center space-x-1 bg-emerald-500 text-white rounded-full px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest">
                        CBT AUDIT SYSTEM
                      </span>
                      <h3 className="font-black text-gray-50 leading-tight tracking-tight text-base">Ceklist Kelengkapan Ujian</h3>
                      <p className="text-[10.5px] text-gray-300 leading-normal">
                        Ceklist manual kelengkapan berkas/kelayakan mata pelajaran berdasarkan jadwal resmi ujian ASAT.
                      </p>
                    </div>

                    {/* Progress Bar overall */}
                    {(() => {
                      const totalList = getRequiredExams().length;
                      const activeList = getRequiredExams().filter(req => checkedSchedules[`${req.level}-${req.majorCode}-${req.subjectName}`]).length;
                      const percent = totalList > 0 ? Math.round((activeList / totalList) * 100) : 0;
                      return (
                        <div className="space-y-1.5 pt-1.5 relative z-10">
                          <div className="flex items-center justify-between text-[11px] font-semibold text-gray-250">
                            <span>Belum Siap: {totalList - activeList} Mapel</span>
                            <span>{percent}% Lengkap</span>
                          </div>
                          <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-750/30">
                            <div 
                              style={{ width: `${percent}%` }}
                              className="h-full bg-gradient-to-r from-teal-400 to-emerald-400 rounded-full transition-all duration-300"
                            ></div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Checklist Filters and List */}
                  <div className="bg-white border border-gray-250 rounded-2xl p-4 shadow-sm space-y-4">
                    {/* Checklist filters */}
                    <div className="flex rounded-lg bg-gray-100 p-1 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setChecklistFilter('all')}
                        className={`flex-1 py-1.5 text-center rounded-md transition cursor-pointer ${
                          checklistFilter === 'all' 
                            ? 'bg-white shadow-xs text-gray-900 border-b border-gray-200' 
                            : 'text-gray-550 hover:text-gray-905'
                        }`}
                      >
                        Semua ({getRequiredExams().length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setChecklistFilter('pending')}
                        className={`flex-1 py-1.5 text-center rounded-md transition cursor-pointer ${
                          checklistFilter === 'pending'
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'text-gray-550 hover:text-gray-950'
                        }`}
                      >
                        Belum ({getRequiredExams().filter(req => !checkedSchedules[`${req.level}-${req.majorCode}-${req.subjectName}`]).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setChecklistFilter('completed')}
                        className={`flex-1 py-1.5 text-center rounded-md transition cursor-pointer ${
                          checklistFilter === 'completed'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-gray-550 hover:text-gray-950'
                        }`}
                      >
                        Siap ({getRequiredExams().filter(req => checkedSchedules[`${req.level}-${req.majorCode}-${req.subjectName}`]).length})
                      </button>
                    </div>

                    {/* Filtered checklist flow */}
                    <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                      {getFilteredRequiredExams().map(req => {
                        const key = `${req.level}-${req.majorCode}-${req.subjectName}`;
                        const isChecked = !!checkedSchedules[key];

                        return (
                          <div 
                            key={key}
                            className={`p-3 border rounded-xl flex items-start space-x-3 transition-all duration-200 leading-tight ${
                              isChecked 
                                ? 'bg-emerald-50/20 border-emerald-200/60 hover:bg-emerald-50/40' 
                                : 'bg-slate-50/40 border-gray-200 hover:border-slate-300'
                            }`}
                          >
                            {/* Actual Checklist Indicator */}
                            <div className="flex-shrink-0 mt-0.5">
                              <button
                                type="button"
                                onClick={() => onToggleScheduleCheck(req.level, req.majorCode, req.subjectName)}
                                className="focus:outline-none transition-all duration-200 cursor-pointer"
                              >
                                {isChecked ? (
                                  <CheckCircle className="w-5 h-5 text-emerald-600 fill-emerald-50" />
                                ) : (
                                  <div className="w-5 h-5 rounded-full border-2 border-gray-300 bg-white hover:border-emerald-500" />
                                )}
                              </button>
                            </div>

                            {/* Info Block */}
                            <div 
                              onClick={() => onToggleScheduleCheck(req.level, req.majorCode, req.subjectName)}
                              className="flex-1 min-w-0 space-y-1 cursor-pointer"
                            >
                              <span className="font-extrabold text-[11.5px] text-slate-850 leading-tight block truncate">
                                {req.subjectName}
                              </span>
                              <div className="flex flex-wrap gap-1 items-center">
                                <span className="inline-flex items-center px-1 text-[8.5px] font-black uppercase rounded bg-gray-100 border border-gray-200 text-gray-700">
                                  Kelas {req.level}
                                </span>
                                <span className={`inline-flex items-center px-1 text-[8.5px] font-extrabold uppercase rounded ${
                                  req.majorCode === 'AKL' ? 'bg-indigo-50 border border-indigo-200 text-indigo-705' :
                                  req.majorCode === 'TSM' ? 'bg-amber-50 border border-amber-200 text-amber-705' :
                                  req.majorCode === 'DKV' ? 'bg-rose-50 border border-rose-200 text-rose-705' : 'bg-sky-50 border border-sky-200 text-sky-705'
                                }`}>
                                  {req.majorCode}
                                </span>
                                <span className="text-[9px] font-mono font-medium text-gray-400">
                                  {req.day}
                                </span>
                              </div>
                            </div>

                            {/* Status Pill on the Right */}
                            <div className="flex-shrink-0 self-center">
                              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                isChecked ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-gray-400'
                              }`}>
                                {isChecked ? 'Siap' : 'Belum'}
                              </span>
                            </div>
                          </div>
                        );
                      })}

                      {getFilteredRequiredExams().length === 0 && (
                        <p className="text-center text-[11px] text-gray-400 py-6 font-bold">
                          Tidak ada mapel checklist berstatus "{checklistFilter}" dalam filter saat ini.
                        </p>
                      )}
                    </div>
                  </div>

                </div>

              </div>
              
            </div>
          )}

          {activeTab === 'tokens' && (
            <div className="space-y-6">
              <div className="bg-white border border-gray-250/60 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1 font-sans">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center space-x-2 bg-emerald-50 text-emerald-800 rounded-full px-3.5 py-1 text-xs font-bold border border-emerald-100">
                      <Key className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Konfigurasi Sesi & Token Akses</span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50/70 border border-emerald-200/60 px-2.5 py-0.5 rounded-full">
                      <CheckCircle className="w-3 h-3 text-emerald-600" />
                      <span>Tersinkron MySQL (cbt_sessions)</span>
                    </span>
                  </div>
                  <h2 className="text-xl font-black text-gray-900 tracking-tight mt-1">Manajemen Sesi Ujian & Token</h2>
                  <p className="text-xs text-gray-400">Atur & tambah, edit, atau hapus sesi ujian beserta token akses secara terpusat untuk siswa. Menghapus sesi di sini akan langsung menghapusnya dari database MySQL.</p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  {getSessionsList().length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllSessions}
                      className="flex items-center space-x-1.5 px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer flex-shrink-0"
                      title="Hapus dan kosongkan seluruh sesi dari database MySQL"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      <span>Kosongkan Sesi</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleOpenAddSession}
                    className="flex items-center space-x-2 px-4.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold transition shadow-sm cursor-pointer flex-shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Sesi Ujian Baru</span>
                  </button>
                </div>
              </div>

              {/* Grid of Custom Sessions or Empty State */}
              {getSessionsList().length === 0 ? (
                <div className="bg-white border-2 border-dashed border-gray-200 rounded-3xl p-12 text-center space-y-3 font-sans">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center border border-emerald-150">
                    <Layers className="w-6 h-6" />
                  </div>
                  <h4 className="font-extrabold text-slate-800 text-base">Belum Ada Sesi Ujian</h4>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Seluruh sesi telah dihapus dari sistem dan database MySQL. Silakan klik tombol <strong>Tambah Sesi Ujian Baru</strong> di atas untuk membuat sesi ujian dan token akses.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {getSessionsList().map(session => {
                  const sessionNum = session.id;
                  const associatedExams = exams.filter(exam => exam.sessions && exam.sessions.includes(sessionNum));
                  const tokenValue = sessionTokens[sessionNum] || '';
                  const tokenMode = resolveSessionTokenMode(sessionNum, sessionTokenModes, sessionTokensRequired);
                  const activeAutoToken = autoTokens[sessionNum] || generateLocalAutoToken(sessionNum);
                  const activeCopyToken = tokenMode === 'auto5m' ? activeAutoToken : (tokenMode === 'manual' ? tokenValue : '');
                  const countdownPercent = Math.max(0, Math.min(100, Math.round((autoRemainingSeconds / AUTO_TOKEN_INTERVAL_SECONDS) * 100)));

                  return (
                    <div key={sessionNum} className="bg-white border border-gray-200 rounded-3xl p-6 shadow-sm flex flex-col justify-between space-y-4 font-sans">
                      
                      <div className="space-y-4">
                        {/* Session Header */}
                        <div className="flex items-center justify-between border-b border-gray-100 pb-3.5">
                          <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-black text-sm border border-emerald-100 flex-shrink-0">
                              S{sessionNum}
                            </div>
                            <div>
                              <h3 className="font-extrabold text-sm text-gray-900 leading-tight uppercase">{session.name}</h3>
                              {session.time ? (
                                <p className="text-xs text-emerald-700 font-bold mt-0.5 flex items-center space-x-1">
                                  <Clock className="w-3 h-3 text-emerald-600 inline" />
                                  <span>{session.time}</span>
                                </p>
                              ) : (
                                <p className="text-[10px] text-gray-400 font-bold mt-0.5 uppercase">ID Sesi Ujian: {sessionNum}</p>
                              )}
                            </div>
                          </div>
                          
                          <div className="flex items-center space-x-1.5">
                            <span className="text-[10px] bg-slate-100 text-slate-600 font-extrabold px-2.5 py-1 rounded-lg border border-slate-200 uppercase">
                              {associatedExams.length} Mapel
                            </span>

                            <button
                              type="button"
                              onClick={() => handleOpenEditSession(session)}
                              className="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                              title="Edit Sesi Ini"
                            >
                              <Edit className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteSession(session.id, session.name)}
                              className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                              title="Hapus Sesi"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* 3-Mode Validation Selector */}
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-bold text-gray-450 uppercase tracking-wider">
                            Model Validasi Token Sesi
                          </label>
                          <div className="grid grid-cols-3 bg-slate-100/80 p-1 rounded-xl gap-1 border border-slate-200/50">
                            <button
                              type="button"
                              onClick={() => handleChangeSessionMode(sessionNum, 'manual')}
                              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all duration-200 flex items-center justify-center space-x-1 cursor-pointer ${
                                tokenMode === 'manual'
                                  ? 'bg-white text-emerald-800 shadow-sm border border-slate-200/30 font-black'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              <Lock className="w-3 h-3 text-emerald-600 flex-shrink-0" />
                              <span className="truncate">Token Tetap</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleChangeSessionMode(sessionNum, 'auto5m')}
                              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all duration-200 flex items-center justify-center space-x-1 cursor-pointer ${
                                tokenMode === 'auto5m'
                                  ? 'bg-white text-sky-800 shadow-sm border border-sky-200/60 font-black'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              <RefreshCw className="w-3 h-3 text-sky-600 flex-shrink-0" />
                              <span className="truncate">Auto 15 Menit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleChangeSessionMode(sessionNum, 'none')}
                              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all duration-200 flex items-center justify-center space-x-1 cursor-pointer ${
                                tokenMode === 'none'
                                  ? 'bg-white text-amber-700 shadow-sm border border-slate-200/30 font-black'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              <EyeOff className="w-3 h-3 text-amber-500 flex-shrink-0" />
                              <span className="truncate">Tanpa Token</span>
                            </button>
                          </div>
                        </div>

                        {/* Token Display / Input Area based on Mode */}
                        {tokenMode === 'auto5m' ? (
                          <div className="space-y-2.5 bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl p-4 border border-slate-700/60 shadow-inner">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-black uppercase tracking-widest text-sky-300 flex items-center space-x-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                <span>Token Aktif Otomatis (15 Menit)</span>
                              </span>
                              <span className="inline-flex items-center space-x-1 text-[11px] font-mono font-bold bg-slate-800 border border-slate-600 text-amber-300 px-2.5 py-0.5 rounded-full">
                                <Clock className="w-3 h-3 text-amber-400" />
                                <span>{formatCountdownMMSS(autoRemainingSeconds)}</span>
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="flex-1 py-2.5 px-3 rounded-xl bg-slate-950/60 border border-slate-700 text-center font-mono text-xl font-black tracking-[0.3em] text-emerald-400 select-all">
                                {activeAutoToken}
                              </div>
                              <button
                                type="button"
                                onClick={syncAutoTokens}
                                disabled={isRefreshingAutoTokens}
                                className="p-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition cursor-pointer disabled:opacity-50"
                                title="Sinkronkan Token Server Sekarang"
                              >
                                <RefreshCw className={`w-4 h-4 ${isRefreshingAutoTokens ? 'animate-spin' : ''}`} />
                              </button>
                            </div>

                            <div className="space-y-1">
                              <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
                                <div
                                  style={{ width: `${countdownPercent}%` }}
                                  className="h-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-700 rounded-full"
                                />
                              </div>
                              <p className="text-[10px] text-slate-300 flex items-center justify-between">
                                <span>Berganti otomatis tiap 15 menit</span>
                                <span className="font-mono text-slate-400">
                                  {dbStatus.connected ? 'Server MySQL/PHP' : 'Mode Lokal'}
                                </span>
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">
                              Token Access ({session.name})
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={tokenMode === 'manual' ? tokenValue : ''}
                                disabled={tokenMode !== 'manual'}
                                onChange={(e) => {
                                  const newTokens = { ...sessionTokens, [sessionNum]: e.target.value.toUpperCase().trim() };
                                  onUpdateSessionTokens(newTokens);
                                }}
                                placeholder={tokenMode === 'manual' ? "MASUKKAN TOKEN SESI" : "BEBAS MASUK (TANPA TOKEN)"}
                                className="flex-1 px-4 py-3 border-2 border-gray-200 focus:border-emerald-500 outline-none rounded-xl text-center font-mono font-black tracking-widest uppercase text-xs bg-slate-50 focus:bg-white text-slate-800 transition disabled:opacity-50 disabled:bg-slate-100 disabled:cursor-not-allowed disabled:text-gray-400 placeholder:normal-case placeholder:font-sans placeholder:font-bold placeholder:text-[11px] placeholder:tracking-normal"
                              />
                              
                              <button
                                type="button"
                                onClick={() => {
                                  const randomToken = Math.random().toString(36).substring(2, 8).toUpperCase();
                                  const newTokens = { ...sessionTokens, [sessionNum]: randomToken };
                                  onUpdateSessionTokens(newTokens);
                                }}
                                disabled={tokenMode !== 'manual'}
                                className="px-3.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-white rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                title="Hasilkan Token Acak"
                              >
                                <RefreshCw className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        )}

                        {/* List of associated exams */}
                        <div className="bg-slate-50/70 border border-slate-150 rounded-2xl p-4.5 space-y-2.5">
                          <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                            Daftar Ujian Menggunakan Sesi Ini:
                          </span>
                          
                          {associatedExams.length > 0 ? (
                            <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-1">
                              {associatedExams.map(exam => (
                                <div key={exam.id} className="flex justify-between items-center bg-white border border-gray-150/50 rounded-lg py-2 px-3 text-[11px] shadow-2xs">
                                  <span className="font-extrabold text-slate-800 truncate max-w-[170px]">
                                    {exam.subject}
                                  </span>
                                  <div className="flex items-center space-x-1.5 flex-shrink-0">
                                    <span className="px-1.5 py-0.5 bg-indigo-50 border border-indigo-150 text-indigo-700 rounded font-black text-[9px] uppercase">
                                      {exam.classLevel}
                                    </span>
                                    <span className="px-1.5 py-0.5 bg-emerald-50 border border-emerald-150 text-emerald-700 rounded font-black text-[9px] uppercase">
                                      {exam.majorId}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-gray-400 font-bold italic py-1">
                              Belum ada mata ujian yang ditugaskan ke {session.name}.
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Quick copy area */}
                      <div className="flex items-center justify-between border-t border-gray-100 pt-3">
                        <span className="text-[10px] text-gray-400 font-bold">
                          Status Token Sesi:{' '}
                          {tokenMode === 'auto5m' ? (
                            <strong className="text-sky-600 font-bold uppercase">OTOMATIS 15 MENIT</strong>
                          ) : tokenMode === 'manual' ? (
                            <strong className="text-emerald-600 font-bold uppercase">TOKEN TETAP</strong>
                          ) : (
                            <strong className="text-amber-600 font-bold uppercase">BEBAS MASUK</strong>
                          )}
                        </span>
                        
                        <button
                          type="button"
                          onClick={() => {
                            if (navigator.clipboard && activeCopyToken) {
                              navigator.clipboard.writeText(activeCopyToken);
                              alert(`Token ${session.name} (${activeCopyToken}) berhasil disalin ke papan klip!`);
                            }
                          }}
                          disabled={tokenMode === 'none' || !activeCopyToken}
                          className="inline-flex items-center space-x-1.5 text-xs text-slate-600 hover:text-emerald-600 font-bold cursor-pointer disabled:opacity-40 disabled:pointer-events-none transition"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Token</span>
                        </button>
                      </div>

                    </div>
                  );
                })}
              </div>
              )}

              {/* Warning box */}
              <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4.5 rounded-2xl text-xs flex items-start space-x-3 max-w-3xl">
                <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="space-y-1 font-sans">
                  <p className="font-black uppercase tracking-wide">INFORMASI MODE TOKEN OTOMATIS 15 MENIT:</p>
                  <p className="leading-relaxed font-semibold">
                    Jika mode <strong>Auto 15 Menit</strong> dipilih, server secara otomatis menghasilkan token baru setiap 15 menit (disertai toleransi 15 detik saat pergantian waktu). Pengawas dapat memantau token aktif langsung dari halaman ini tanpa perlu menyetel Cron Job di hosting.
                  </p>
                </div>
              </div>
            </div>
          )}

        </div>

      </div>

      {/* --- CLASS DIALOG / FORM MODAL AREA --- */}
      {isClassFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
          <form onSubmit={handleSaveClass} className="bg-white rounded-2xl shadow-xl border w-full max-w-md overflow-hidden text-gray-700 animate-in fade-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h3 className="font-extrabold text-sm text-gray-900">
                {editingClassId ? 'Edit Data Tingkatan Kelas' : 'Tambah Tingkatan Kelas Baru'}
              </h3>
              <button 
                type="button" 
                onClick={() => setIsClassFormOpen(false)} 
                className="text-gray-400 hover:text-gray-600 rounded-full p-1 hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Label Tampilan Kelas</label>
                <input
                  type="text"
                  value={classForm.name}
                  onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                  placeholder="Contoh: KELAS X, KELAS XI IPS"
                  className="w-full px-3 py-2 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Tingkatan Kode Sistem</label>
                <select
                  value={classForm.code}
                  onChange={(e) => setClassForm({ ...classForm, code: e.target.value as ClassLevel })}
                  className="w-full px-3 py-2 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="X">Kelas X</option>
                  <option value="XI">Kelas XI</option>
                  <option value="XII">Kelas XII</option>
                </select>
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t flex justify-end gap-2.5">
              <button 
                type="button" 
                onClick={() => setIsClassFormOpen(false)} 
                className="px-3 py-2 border rounded-lg text-xs font-bold hover:bg-gray-100 text-gray-600"
              >
                Batal
              </button>
              <button 
                type="submit" 
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- MAJOR DIALOG / FORM MODAL AREA --- */}
      {isMajorFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
          <form onSubmit={handleSaveMajor} className="bg-white rounded-2xl shadow-xl border w-full max-w-md overflow-hidden text-gray-700 animate-in fade-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h3 className="font-extrabold text-sm text-gray-900">
                {editingMajorId ? 'Edit Kompetensi Keahlian' : 'Tambah Kompetensi Keahlian'}
              </h3>
              <button 
                type="button" 
                onClick={() => setIsMajorFormOpen(false)} 
                className="text-gray-400 hover:text-gray-600 rounded-full p-1 hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-[10px] font-extrabold text-gray-400 uppercase tracking-widest mb-1.5">ID JURUSAN UNIK (ID)</label>
                <input
                  type="text"
                  value={majorForm.id}
                  onChange={(e) => setMajorForm({ ...majorForm, id: e.target.value.toUpperCase().trim() })}
                  placeholder="Contoh: AK, DKV, TBSM"
                  disabled={!!editingMajorId}
                  className="w-full px-3 py-2 border bg-gray-50 rounded-lg text-xs font-mono font-bold tracking-widest outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-70"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Kode Singkatan Kompetensi</label>
                <input
                  type="text"
                  value={majorForm.code}
                  onChange={(e) => setMajorForm({ ...majorForm, code: e.target.value.toUpperCase().trim() })}
                  placeholder="Misal: AK, DKV"
                  className="w-full px-3 py-2 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Nama Lengkap Jurusan</label>
                <textarea
                  value={majorForm.name}
                  onChange={(e) => setMajorForm({ ...majorForm, name: e.target.value })}
                  placeholder="Contoh: DESAIN KOMUNIKASI VISUAL"
                  rows={2}
                  className="w-full px-3 py-2 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t flex justify-end gap-2.5">
              <button 
                type="button" 
                onClick={() => setIsMajorFormOpen(false)} 
                className="px-3 py-2 border rounded-lg text-xs font-bold hover:bg-gray-100 text-gray-600"
              >
                Batal
              </button>
              <button 
                type="submit" 
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- EXAM DIALOG / SCHEDULER FORM MODAL --- */}
      {isExamFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans overflow-y-auto">
          <form onSubmit={handleSaveExam} className="bg-white rounded-2xl shadow-xl border w-full max-w-2xl my-8 overflow-hidden text-gray-700 animate-in fade-in duration-200">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h3 className="font-extrabold text-sm text-gray-900">
                {editingExamId ? 'Edit Jadwal ASAT Aktif' : 'Tambah Jadwal Ujian Baru (Schedule)'}
              </h3>
              <button 
                type="button" 
                onClick={() => setIsExamFormOpen(false)} 
                className="text-gray-400 hover:text-gray-600 rounded-full p-1 hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider">Nama Mata Pelajaran</label>
                {templates.length === 0 ? (
                  <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-xl flex items-start space-x-2.5">
                    <ShieldAlert className="w-4.5 h-4.5 flex-shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <p className="font-bold">Bank Soal Masih Kosong</p>
                      <p className="text-[11px] text-amber-700 font-medium mt-0.5">Mata pelajaran harus dibuat terlebih dahulu di menu <strong className="font-extrabold">Bank Soal</strong> sebelum Anda dapat menjadwalkan/membuat ujian baru.</p>
                    </div>
                  </div>
                ) : (
                  <select
                    value={templates.some(t => t.subject === examForm.subject) ? templates.find(t => t.subject === examForm.subject)?.id : (examForm.subject ? "custom-legacy" : "")}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "custom-legacy") return;
                      const selectedTmpl = templates.find(t => t.id === val);
                      if (selectedTmpl) {
                        const targetCls = selectedTmpl.targetClasses && selectedTmpl.targetClasses.length > 0
                          ? selectedTmpl.targetClasses
                          : [classes[0]?.code || 'X'];
                        const targetMjr = selectedTmpl.targetMajors && selectedTmpl.targetMajors.length > 0
                          ? selectedTmpl.targetMajors
                          : majors.map(m => m.id);

                        setExamForm({
                          ...examForm,
                          subject: selectedTmpl.subject,
                          durationMinutes: selectedTmpl.durationMinutes,
                          redirectUrl: selectedTmpl.redirectUrl,
                          targetClasses: targetCls,
                          targetMajors: targetMjr,
                          classLevel: targetCls[0] || 'X',
                          majorId: targetMjr[0] || (majors[0]?.id || '')
                        });
                      } else {
                        setExamForm({
                          ...examForm,
                          subject: '',
                          durationMinutes: 90,
                          redirectUrl: '',
                          targetClasses: [],
                          targetMajors: []
                        });
                      }
                    }}
                    className="w-full px-3 py-2.5 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                    required
                  >
                    <option value="">-- Pilih Mata Pelajaran Dari Bank Soal --</option>
                    {examForm.subject && !templates.some(t => t.subject === examForm.subject) && (
                      <option value="custom-legacy" disabled className="text-amber-600 font-bold bg-amber-50">
                        {examForm.subject} (Tidak Terdaftar di Bank Soal)
                      </option>
                    )}
                    {[...templates].sort((a, b) => a.subject.localeCompare(b.subject, 'id', { sensitivity: 'base' })).map(t => (
                      <option key={t.id} value={t.id}>
                        {t.subject} ({t.durationMinutes} Menit)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                <div>
                  <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Durasi Pengerjaan (Menit)</label>
                  <input
                    type="number"
                    value={examForm.durationMinutes}
                    onChange={(e) => setExamForm({ ...examForm, durationMinutes: Number(e.target.value) })}
                    placeholder="Misal: 90"
                    min="1"
                    className="w-full px-3 py-2 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Tanggal Pelaksanaan</label>
                  <input
                    type="date"
                    value={examForm.date}
                    onChange={(e) => setExamForm({ ...examForm, date: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

              </div>

              {/* Multi Select Target Classes */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider">Target Enrolment Kelas</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {classes.map(cls => {
                    const activeClasses = examForm.targetClasses || [];
                    const isSelected = activeClasses.includes(cls.code);
                    return (
                      <label
                        key={cls.id}
                        className={`flex items-center space-x-2.5 px-3.5 py-2.5 border rounded-lg text-xs font-extrabold transition cursor-pointer select-none ${
                          isSelected 
                            ? 'bg-emerald-50/60 border-emerald-500 text-emerald-950' 
                            : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-750'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectClass(cls.code)}
                          className="rounded text-emerald-600 border-gray-300 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                        />
                        <span>{cls.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Multi Select Target Majors */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider">Target Enrolment Jurusan / Kompetensi Keahlian</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {majors.map(m => {
                    const activeMajors = examForm.targetMajors || [];
                    const isSelected = activeMajors.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className={`flex items-center space-x-2.5 px-3.5 py-2.5 border rounded-lg text-xs font-extrabold transition cursor-pointer select-none ${
                          isSelected 
                            ? 'bg-emerald-50/60 border-emerald-500 text-emerald-950' 
                            : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-750'
                        }`}
                        title={`${m.code} - ${m.name}`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectMajor(m.id)}
                          className="rounded text-emerald-600 border-gray-300 focus:ring-emerald-500 w-4 h-4 cursor-pointer flex-shrink-0"
                        />
                        <span className="truncate">{m.code} - {m.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Multi Select Target Sessions */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider">Target Sesi Ujian</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {getSessionsList().map(ses => {
                    const activeSessions = examForm.sessions || [];
                    const isSelected = activeSessions.includes(ses.id);
                    return (
                      <label
                        key={ses.id}
                        className={`flex items-center space-x-2.5 px-3.5 py-2.5 border rounded-lg text-xs font-extrabold transition cursor-pointer select-none ${
                          isSelected 
                            ? 'bg-emerald-50/60 border-emerald-500 text-emerald-950' 
                            : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-750'
                        }`}
                        id={`session-checkbox-label-${ses.id}`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectSession(ses.id)}
                          className="rounded text-emerald-600 border-gray-300 focus:ring-emerald-500 w-4 h-4 cursor-pointer flex-shrink-0"
                          id={`session-checkbox-input-${ses.id}`}
                        />
                        <div className="flex flex-col truncate">
                          <span className="truncate">{ses.name}</span>
                          {ses.time && <span className="text-[10px] font-semibold text-gray-400">{ses.time}</span>}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider">Link Redirect Lembar Google Form</label>
                <div className="relative">
                  <input
                    type="url"
                    value={examForm.redirectUrl}
                    onChange={(e) => setExamForm({ ...examForm, redirectUrl: e.target.value })}
                    placeholder="https://docs.google.com/forms/d/e/.../viewform"
                    className="w-full px-3 py-2 pr-8 border rounded-lg text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                  <ExternalLink className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-2.5" />
                </div>
              </div>

              <div className="pt-2">
                <label className="flex items-center space-x-2.5 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-gray-750 cursor-pointer hover:bg-slate-100/50 transition select-none">
                  <input
                    type="checkbox"
                    className="rounded text-emerald-600 border-gray-300 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                    checked={examForm.isActive}
                    onChange={(e) => setExamForm({ ...examForm, isActive: e.target.checked })}
                  />
                  <span>Ujian Berstatus Aktif (Dapat diakses oleh siswa)</span>
                </label>
              </div>

            </div>

            <div className="p-4 bg-gray-50 border-t flex justify-end gap-2.5">
              <button 
                type="button" 
                onClick={() => setIsExamFormOpen(false)} 
                className="px-3 py-2 border rounded-lg text-xs font-bold hover:bg-gray-100 text-gray-600"
              >
                Batal
              </button>
              <button 
                type="submit" 
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow"
              >
                Simpan Jadwal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- BANK TEMPLATE FORM MODAL AREA --- */}
      {isTemplateFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
          <form onSubmit={handleSaveTemplate} className="bg-white rounded-2xl shadow-xl border w-full max-w-lg overflow-hidden text-gray-700 animate-in fade-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h3 className="font-extrabold text-sm text-gray-900">
                {editingTemplateId ? 'Edit Master Template Naskah' : 'Tambah Master Template Baru'}
              </h3>
              <button 
                type="button" 
                onClick={() => setIsTemplateFormOpen(false)} 
                className="text-gray-400 hover:text-gray-600 rounded-full p-1 hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Nama Mata Pelajaran</label>
                <input
                  type="text"
                  value={templateForm.subject}
                  onChange={(e) => setTemplateForm({ ...templateForm, subject: e.target.value })}
                  placeholder="Contoh: US Bahasa Indonesia, Matematika Kejuruan"
                  className="w-full px-3 py-2 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Durasi Pengerjaan Bawaan (Menit)</label>
                <input
                  type="number"
                  value={templateForm.durationMinutes}
                  onChange={(e) => setTemplateForm({ ...templateForm, durationMinutes: Number(e.target.value) })}
                  placeholder="Misal: 90"
                  className="w-full px-3 py-2 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Template Link Google Form Utama</label>
                <input
                  type="text"
                  value={templateForm.redirectUrl || ''}
                  onChange={(e) => setTemplateForm({ ...templateForm, redirectUrl: e.target.value })}
                  placeholder="https://docs.google.com/forms/d/... (Boleh dikosongkan)"
                  className="w-full px-3 py-2 border rounded-lg text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Multi Select Target Classes */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider">Pilihan Kelas Target</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {classes.map(cls => {
                    const activeClasses = templateForm.targetClasses || [];
                    const isSelected = activeClasses.includes(cls.code);
                    return (
                      <label
                        key={cls.id}
                        className={`flex items-center space-x-2.5 px-3 py-2.5 border rounded-lg text-xs font-bold transition cursor-pointer select-none ${
                          isSelected 
                            ? 'bg-emerald-50/60 border-emerald-500 text-emerald-950' 
                            : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-750'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {
                            const current = templateForm.targetClasses || [];
                            const updated = current.includes(cls.code)
                              ? current.filter(c => c !== cls.code)
                              : [...current, cls.code];
                            setTemplateForm({ ...templateForm, targetClasses: updated });
                          }}
                          className="rounded text-emerald-600 border-gray-300 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                        />
                        <span>{cls.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Multi Select Target Majors */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider">Pilihan Jurusan Target / Kompetensi Keahlian</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {majors.map(m => {
                    const activeMajors = templateForm.targetMajors || [];
                    const isSelected = activeMajors.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className={`flex items-center space-x-2.5 px-3 py-2.5 border rounded-lg text-xs font-bold transition cursor-pointer select-none ${
                          isSelected 
                            ? 'bg-emerald-50/60 border-emerald-500 text-emerald-950' 
                            : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-750'
                        }`}
                        title={`${m.code} - ${m.name}`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {
                            const current = templateForm.targetMajors || [];
                            const updated = current.includes(m.id)
                              ? current.filter(id => id !== m.id)
                              : [...current, m.id];
                            setTemplateForm({ ...templateForm, targetMajors: updated });
                          }}
                          className="rounded text-emerald-600 border-gray-300 focus:ring-emerald-500 w-4 h-4 cursor-pointer flex-shrink-0"
                        />
                        <span className="truncate">{m.code} - {m.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t flex justify-end gap-2.5">
              <button 
                type="button" 
                onClick={() => setIsTemplateFormOpen(false)} 
                className="px-3 py-2 border rounded-lg text-xs font-bold hover:bg-gray-100 text-gray-600"
              >
                Batal
              </button>
              <button 
                type="submit" 
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow"
              >
                Simpan Template
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- CUSTOM SESSION DIALOG / FORM MODAL AREA --- */}
      {isSessionFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans">
          <form onSubmit={handleSaveSession} className="bg-white rounded-2xl shadow-xl border w-full max-w-md overflow-hidden text-gray-700 animate-in fade-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
                  <Key className="w-4 h-4" />
                </div>
                <h3 className="font-extrabold text-sm text-gray-900">
                  {editingSessionId !== null ? 'Edit Sesi Ujian & Token' : 'Tambah Sesi Ujian Baru'}
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setIsSessionFormOpen(false)} 
                className="text-gray-400 hover:text-gray-600 rounded-full p-1 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Nama Sesi Ujian</label>
                <input
                  type="text"
                  value={sessionForm.name}
                  onChange={(e) => setSessionForm({ ...sessionForm, name: e.target.value })}
                  placeholder="Contoh: Sesi 1 (Pagi), Sesi 5 (Susulan)"
                  className="w-full px-3 py-2.5 border rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Jam / Waktu Pelaksanaan</label>
                <input
                  type="text"
                  value={sessionForm.time}
                  onChange={(e) => setSessionForm({ ...sessionForm, time: e.target.value })}
                  placeholder="Contoh: 07.30 - 09.30 WIB"
                  className="w-full px-3 py-2.5 border rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Model Validasi Token Sesi</label>
                <div className="grid grid-cols-3 bg-slate-100 p-1 rounded-xl gap-1 border border-slate-200/50">
                  <button
                    type="button"
                    onClick={() => setSessionForm({ ...sessionForm, tokenMode: 'manual' })}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center space-x-1 cursor-pointer ${
                      sessionForm.tokenMode === 'manual'
                        ? 'bg-white text-emerald-800 shadow-sm border border-slate-200/30 font-black'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Lock className="w-3 h-3 text-emerald-600" />
                    <span>Token Tetap</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSessionForm({ ...sessionForm, tokenMode: 'auto5m' })}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center space-x-1 cursor-pointer ${
                      sessionForm.tokenMode === 'auto5m'
                        ? 'bg-white text-sky-800 shadow-sm border border-sky-200/60 font-black'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <RefreshCw className="w-3 h-3 text-sky-600" />
                    <span>Auto 15 Menit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSessionForm({ ...sessionForm, tokenMode: 'none' })}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center space-x-1 cursor-pointer ${
                      sessionForm.tokenMode === 'none'
                        ? 'bg-white text-amber-700 shadow-sm border border-slate-200/30 font-black'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <EyeOff className="w-3 h-3 text-amber-500" />
                    <span>Tanpa Token</span>
                  </button>
                </div>
              </div>

              {sessionForm.tokenMode === 'manual' && (
                <div>
                  <label className="block text-xs font-extrabold text-gray-600 uppercase tracking-wider mb-1.5">Kode Token Akses Sesi</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={sessionForm.tokenValue}
                      onChange={(e) => setSessionForm({ ...sessionForm, tokenValue: e.target.value.toUpperCase().trim() })}
                      placeholder="CONTOH: SESI1AK"
                      className="flex-1 px-3 py-2 border-2 rounded-xl text-center font-mono font-black tracking-widest text-xs uppercase focus:border-emerald-500 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const randomToken = Math.random().toString(36).substring(2, 8).toUpperCase();
                        setSessionForm({ ...sessionForm, tokenValue: randomToken });
                      }}
                      className="px-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer"
                      title="Acak Token"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {sessionForm.tokenMode === 'auto5m' && (
                <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-xl p-3 text-xs leading-relaxed">
                  Token sesi ini akan dibuat dan berganti otomatis setiap <strong>15 menit</strong> oleh sistem. Anda dapat melihat token aktif langsung di kartu sesi.
                </div>
              )}
            </div>

            <div className="p-4 bg-gray-50 border-t flex justify-end gap-2.5">
              <button 
                type="button" 
                onClick={() => setIsSessionFormOpen(false)} 
                className="px-3.5 py-2 border rounded-xl text-xs font-bold hover:bg-gray-100 text-gray-600 cursor-pointer"
              >
                Batal
              </button>
              <button 
                type="submit" 
                className="px-4.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold shadow cursor-pointer"
              >
                Simpan Sesi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- CUSTOM SCHEDULE SLOT DIALOG / FORM MODAL AREA --- */}
      {isScheduleFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs font-sans overflow-y-auto">
          <form onSubmit={handleSaveSchedule} className="bg-white rounded-2xl shadow-xl border w-full max-w-2xl overflow-hidden text-gray-700 animate-in fade-in zoom-in-95 duration-200 my-8">
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
                  <Calendar className="w-4 h-4" />
                </div>
                <h3 className="font-extrabold text-sm text-gray-900">
                  {editingScheduleId !== null ? 'Edit Slot Jadwal Ujian' : 'Tambah Slot Jadwal Ujian Baru'}
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setIsScheduleFormOpen(false)} 
                className="text-gray-400 hover:text-gray-600 rounded-full p-1 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Row 1: Day, Date, Time, No */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-gray-600 uppercase tracking-wider mb-1">Hari ke-</label>
                  <input
                    type="number"
                    min={1}
                    value={scheduleForm.no}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, no: parseInt(e.target.value, 10) || 1 })}
                    className="w-full px-3 py-2 border rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-gray-600 uppercase tracking-wider mb-1">Hari</label>
                  <select
                    value={scheduleForm.day}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, day: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  >
                    <option value="Senin">Senin</option>
                    <option value="Selasa">Selasa</option>
                    <option value="Rabu">Rabu</option>
                    <option value="Kamis">Kamis</option>
                    <option value="Jumat">Jumat</option>
                    <option value="Sabtu">Sabtu</option>
                    <option value="Minggu">Minggu</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-gray-600 uppercase tracking-wider mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={scheduleForm.date}
                    onChange={(e) => {
                      const newDate = e.target.value;
                      setScheduleForm(prev => ({
                        ...prev,
                        date: newDate
                      }));
                    }}
                    className="w-full px-3 py-2 border rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-gray-600 uppercase tracking-wider mb-1">Jam / Waktu</label>
                  <input
                    type="text"
                    value={scheduleForm.time}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, time: e.target.value })}
                    placeholder="Contoh: 07.30-09.00"
                    className="w-full px-3 py-2 border rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
              </div>

              {/* Class X Subjects Header & Inputs */}
              <div className="bg-emerald-50/30 border border-emerald-100 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-emerald-200/50 pb-2">
                  <div className="flex items-center space-x-2">
                    <span className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[10px] font-black uppercase">
                      KELAS X
                    </span>
                    <span className="text-xs font-extrabold text-emerald-950">Mata Pelajaran Per Jurusan</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const val = scheduleForm.subjects.X.AKL;
                      if (val) {
                        setScheduleForm(prev => ({
                          ...prev,
                          subjects: {
                            ...prev.subjects,
                            X: { AKL: val, TSM: val, DKV: val }
                          }
                        }));
                      }
                    }}
                    className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                  >
                    Samakan AKL ke TSM & DKV
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-extrabold text-slate-600 uppercase mb-1">X AKL</label>
                    <input
                      type="text"
                      value={scheduleForm.subjects.X.AKL || ''}
                      onChange={(e) => setScheduleForm({
                        ...scheduleForm,
                        subjects: {
                          ...scheduleForm.subjects,
                          X: { ...scheduleForm.subjects.X, AKL: e.target.value }
                        }
                      })}
                      placeholder="Isi mapel atau '-'..."
                      className="w-full px-3 py-1.5 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold text-slate-600 uppercase mb-1">X TSM</label>
                    <input
                      type="text"
                      value={scheduleForm.subjects.X.TSM || ''}
                      onChange={(e) => setScheduleForm({
                        ...scheduleForm,
                        subjects: {
                          ...scheduleForm.subjects,
                          X: { ...scheduleForm.subjects.X, TSM: e.target.value }
                        }
                      })}
                      placeholder="Isi mapel atau '-'..."
                      className="w-full px-3 py-1.5 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold text-slate-600 uppercase mb-1">X DKV</label>
                    <input
                      type="text"
                      value={scheduleForm.subjects.X.DKV || ''}
                      onChange={(e) => setScheduleForm({
                        ...scheduleForm,
                        subjects: {
                          ...scheduleForm.subjects,
                          X: { ...scheduleForm.subjects.X, DKV: e.target.value }
                        }
                      })}
                      placeholder="Isi mapel atau '-'..."
                      className="w-full px-3 py-1.5 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Class XI Subjects Header & Inputs */}
              <div className="bg-blue-50/30 border border-blue-100 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-blue-200/50 pb-2">
                  <div className="flex items-center space-x-2">
                    <span className="px-2 py-0.5 bg-blue-600 text-white rounded text-[10px] font-black uppercase">
                      KELAS XI
                    </span>
                    <span className="text-xs font-extrabold text-blue-950">Mata Pelajaran Per Jurusan</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const val = scheduleForm.subjects.XI.AKL;
                      if (val) {
                        setScheduleForm(prev => ({
                          ...prev,
                          subjects: {
                            ...prev.subjects,
                            XI: { AKL: val, MPLB: val, DKV: val }
                          }
                        }));
                      }
                    }}
                    className="text-[10px] font-bold text-blue-700 hover:text-blue-900 underline cursor-pointer"
                  >
                    Samakan AKL ke MPLB & DKV
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-extrabold text-slate-600 uppercase mb-1">XI AKL</label>
                    <input
                      type="text"
                      value={scheduleForm.subjects.XI.AKL || ''}
                      onChange={(e) => setScheduleForm({
                        ...scheduleForm,
                        subjects: {
                          ...scheduleForm.subjects,
                          XI: { ...scheduleForm.subjects.XI, AKL: e.target.value }
                        }
                      })}
                      placeholder="Isi mapel atau '-'..."
                      className="w-full px-3 py-1.5 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold text-slate-600 uppercase mb-1">XI MPLB</label>
                    <input
                      type="text"
                      value={scheduleForm.subjects.XI.MPLB || ''}
                      onChange={(e) => setScheduleForm({
                        ...scheduleForm,
                        subjects: {
                          ...scheduleForm.subjects,
                          XI: { ...scheduleForm.subjects.XI, MPLB: e.target.value }
                        }
                      })}
                      placeholder="Isi mapel atau '-'..."
                      className="w-full px-3 py-1.5 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold text-slate-600 uppercase mb-1">XI DKV</label>
                    <input
                      type="text"
                      value={scheduleForm.subjects.XI.DKV || ''}
                      onChange={(e) => setScheduleForm({
                        ...scheduleForm,
                        subjects: {
                          ...scheduleForm.subjects,
                          XI: { ...scheduleForm.subjects.XI, DKV: e.target.value }
                        }
                      })}
                      placeholder="Isi mapel atau '-'..."
                      className="w-full px-3 py-1.5 border rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t flex justify-between items-center">
              <button
                type="button"
                onClick={() => {
                  const firstVal = scheduleForm.subjects.X.AKL || scheduleForm.subjects.XI.AKL;
                  if (firstVal) {
                    setScheduleForm(prev => ({
                      ...prev,
                      subjects: {
                        X: { AKL: firstVal, TSM: firstVal, DKV: firstVal },
                        XI: { AKL: firstVal, MPLB: firstVal, DKV: firstVal }
                      }
                    }));
                  }
                }}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                Samakan ke Semua Tingkat & Jurusan
              </button>
              <div className="flex gap-2.5">
                <button 
                  type="button" 
                  onClick={() => setIsScheduleFormOpen(false)} 
                  className="px-3.5 py-2 border rounded-xl text-xs font-bold hover:bg-gray-100 text-gray-600 cursor-pointer"
                >
                  Batal
                </button>
                <button 
                  type="submit" 
                  className="px-4.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold shadow cursor-pointer"
                >
                  Simpan Slot Jadwal
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
