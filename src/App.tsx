import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  GraduationCap, FileText, ArrowRight, ArrowLeft, Clock, CheckCircle2, 
  HelpCircle, AlertTriangle, Play, Check, RefreshCw, Sparkles, BookOpen, 
  Search, Keyboard, AlertCircle, Copy, Shield, Database,
  Calendar, Home
} from 'lucide-react';
import { ClassLevel, Major, Exam, Settings, ClassLevelInfo, BankTemplate, TokenMode } from './types';
import { loadState, saveState, getTodayString, formatIndonesianDate, DEFAULT_SESSIONS, clearLocalStorageAll, INITIAL_CLASSES, INITIAL_MAJORS, DEFAULT_SETTINGS } from './data';
import { ASAT_OFFICIAL_SCHEDULE, ASATScheduleItem } from './scheduleData';
import {
  DatabaseSyncStatus,
  checkMySqlConnection,
  loadAllMySqlData,
  saveMySqlClasses,
  saveMySqlMajors,
  saveMySqlExams,
  saveMySqlTemplates,
  saveMySqlSettings,
  saveMySqlSettingsDetailed,
  saveMySqlSessions,
  deleteMySqlSession,
  saveMySqlSessionTokens,
  saveMySqlSchedules,
  saveMySqlChecklists,
  pushAllLocalToMySql,
  clearAllMySqlData,
  verifyMySqlToken
} from './mysqlClient';
import { resolveSessionTokenMode, verifyLocalAutoToken } from './tokenUtils';
import Header from './components/Header';
import Footer from './components/Footer';
import AdminPanel from './components/AdminPanel';
import SchoolLogo from './components/SchoolLogo';

export default function App() {
  const [classes, setClasses] = useState<ClassLevelInfo[]>([]);
  const [templates, setTemplates] = useState<BankTemplate[]>([]);
  const [majors, setMajors] = useState<Major[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [schedules, setSchedules] = useState<ASATScheduleItem[]>(() => {
    try {
      const saved = localStorage.getItem('asat_official_schedules');
      return saved ? JSON.parse(saved) : ASAT_OFFICIAL_SCHEDULE;
    } catch (e) {
      return ASAT_OFFICIAL_SCHEDULE;
    }
  });
  const [settings, setSettings] = useState<Settings>({
    schoolName: '',
    academicYear: '',
    isSystemOnline: true
  });

  const [sessionTokens, setSessionTokens] = useState<Record<number, string>>(() => {
    try {
      const saved = localStorage.getItem('cbt_session_tokens_v2');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error(e);
    }
    return {
      1: 'SESI1SMK',
      2: 'SESI2SMK',
      3: 'SESI3SMK',
      4: 'SESI4SMK'
    };
  });

  const [sessionTokensRequired, setSessionTokensRequired] = useState<Record<number, boolean>>(() => {
    try {
      const saved = localStorage.getItem('cbt_session_tokens_required');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error(e);
    }
    return {
      1: true,
      2: true,
      3: true,
      4: true
    };
  });

  const [sessionTokenModes, setSessionTokenModes] = useState<Record<number, TokenMode>>(() => {
    try {
      const saved = localStorage.getItem('cbt_session_token_modes');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error(e);
    }
    return {
      1: 'manual',
      2: 'manual',
      3: 'manual',
      4: 'manual'
    };
  });

  const [selectedSession, setSelectedSession] = useState<number>(1);

  useEffect(() => {
    try {
      localStorage.setItem('cbt_session_tokens_v2', JSON.stringify(sessionTokens));
    } catch (e) {
      console.error(e);
    }
  }, [sessionTokens]);

  useEffect(() => {
    try {
      localStorage.setItem('cbt_session_tokens_required', JSON.stringify(sessionTokensRequired));
    } catch (e) {
      console.error(e);
    }
  }, [sessionTokensRequired]);

  useEffect(() => {
    try {
      localStorage.setItem('cbt_session_token_modes', JSON.stringify(sessionTokenModes));
    } catch (e) {
      console.error(e);
    }
  }, [sessionTokenModes]);

  // MySQL Sync States
  const [dbStatus, setDbStatus] = useState<DatabaseSyncStatus>({
    connected: false,
    message: 'Memeriksa koneksi MySQL...',
    isTablesConfigured: false,
    isSettingsSynced: false
  });
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [copiedSql, setCopiedSql] = useState<boolean>(false);

  const [checkedSchedules, setCheckedSchedules] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('asat_checked_schedules');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });

  // Flow State
  const [currentStep, setCurrentStep] = useState<0 | 1 | 2>(() => {
    try {
      const saved = localStorage.getItem('cbt_current_step');
      return saved ? (parseInt(saved, 10) as 0 | 1 | 2) : 0;
    } catch {
      return 0;
    }
  });
  const [selectedClass, setSelectedClass] = useState<ClassLevel>(() => {
    try {
      const saved = localStorage.getItem('cbt_selected_class');
      return (saved as ClassLevel) || 'X';
    } catch {
      return 'X';
    }
  });
  const [selectedMajor, setSelectedMajor] = useState<Major | null>(() => {
    try {
      const saved = localStorage.getItem('cbt_selected_major');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [selectedExam, setSelectedExam] = useState<Exam | null>(() => {
    try {
      const saved = localStorage.getItem('cbt_selected_exam');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Authentication & Panel toggles
  const [isAdminMode, setIsAdminMode] = useState<boolean>(false);
  const isAdminModeRef = useRef<boolean>(false);
  const isSavingSettingsRef = useRef<boolean>(false);
  const [showPortalGuruInfo, setShowPortalGuruInfo] = useState<boolean>(false);

  useEffect(() => {
    isAdminModeRef.current = isAdminMode;
  }, [isAdminMode]);

  // Active Exam View State (menampilkan Google Form dengan top bar dan tombol merah "Kembali Ke Menu Utama")
  const [activeExamView, setActiveExamView] = useState<Exam | null>(() => {
    try {
      const saved = localStorage.getItem('cbt_active_exam');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [iframeKey, setIframeKey] = useState<number>(0);
  const [showExitModal, setShowExitModal] = useState<boolean>(false);
  const [showTabSwitchWarning, setShowTabSwitchWarning] = useState<boolean>(false);
  const [tabSwitchCount, setTabSwitchCount] = useState<number>(0);
  const lastTabWarningTimeRef = useRef<number>(0);
  const [remainingExamSeconds, setRemainingExamSeconds] = useState<number>(0);
  const [showTimeUpModal, setShowTimeUpModal] = useState<boolean>(false);
  const timeUpNotifiedRef = useRef<boolean>(false);

  // Token Modal interaction
  const [isTokenModalOpen, setIsTokenModalOpen] = useState<boolean>(false);
  const [tokenInput, setTokenInput] = useState<string>('');
  const [tokenError, setTokenError] = useState<string>('');
  const [isVerifyingToken, setIsVerifyingToken] = useState<boolean>(false);

  // Load and Sync state with MySQL (via api.php on Hostinger/cPanel)
  const synchronizeWithDatabase = async (forcePushLocal = false) => {
    setIsSyncing(true);
    try {
      const localState = loadState();

      // 1. Check MySQL connection via ./api.php?action=ping
      const status = await checkMySqlConnection();
      setDbStatus(status);

      if (status.connected && status.isTablesConfigured) {
        if (forcePushLocal) {
          // Push local storage to MySQL
          await pushAllLocalToMySql({
            classes: localState.classes,
            majors: localState.majors,
            exams: localState.exams,
            templates: localState.templates,
            settings: {
              ...localState.settings,
              sessionTokens,
              sessionTokensRequired,
              sessionTokenModes
            },
            sessions: localState.settings.customSessions || [],
            sessionTokens,
            sessionTokensRequired,
            sessionTokenModes,
            checkedSchedules,
            schedules
          });
          setDbStatus(await checkMySqlConnection());
          alert('Migrasi data lokal ke database MySQL berhasil dilakukan!');
        } else {
          // Load all collections from MySQL in one request
          const dbData = await loadAllMySqlData();

          if (dbData) {
            let syncedClasses = (dbData.classes !== null && dbData.classes !== undefined) ? dbData.classes : localState.classes;
            let syncedMajors = (dbData.majors !== null && dbData.majors !== undefined) ? dbData.majors : localState.majors;
            let syncedExams = (dbData.exams !== null && dbData.exams !== undefined) ? dbData.exams : (localState.exams || []);
            let rawTemplates = (dbData.templates !== null && dbData.templates !== undefined) ? dbData.templates : (localState.templates || []);
            let syncedTemplates = Array.isArray(rawTemplates)
              ? rawTemplates.map(t => ({
                  ...t,
                  redirectUrl: (t.redirectUrl && t.redirectUrl.includes('1FAIpQLSfzN7v5j0Y6qI1l-x79V0eW0z89aXq9zN0hE5Z00I-DUMMY')) ? '' : (t.redirectUrl || '')
                }))
              : [];
            let syncedSettings = dbData.settings || localState.settings;
            if (dbData.sessions !== null) {
              syncedSettings = {
                ...syncedSettings,
                customSessions: dbData.sessions
              };
            }

            setClasses(syncedClasses);
            setMajors(syncedMajors);
            setExams(syncedExams);
            setTemplates(syncedTemplates);
            setSettings(syncedSettings);

            if (dbData.templates && JSON.stringify(syncedTemplates) !== JSON.stringify(dbData.templates)) {
              saveMySqlTemplates(syncedTemplates).catch(console.error);
            }

            if (dbData.sessionTokens) {
              const loadedTokens = dbData.sessionTokens.sessionTokens || {};
              const loadedRequired = dbData.sessionTokens.sessionTokensRequired || {};
              const loadedModes = dbData.sessionTokens.sessionTokenModes || {};
              setSessionTokens(loadedTokens);
              setSessionTokensRequired(loadedRequired);
              if (Object.keys(loadedModes).length > 0) {
                setSessionTokenModes(loadedModes);
              }
              try {
                localStorage.setItem('cbt_session_tokens_v2', JSON.stringify(loadedTokens));
                localStorage.setItem('cbt_session_tokens_required', JSON.stringify(loadedRequired));
                if (Object.keys(loadedModes).length > 0) {
                  localStorage.setItem('cbt_session_token_modes', JSON.stringify(loadedModes));
                }
              } catch (e) {
                console.error(e);
              }
            } else if (dbData.settings) {
              const loadedTokens = dbData.settings.sessionTokens || {};
              const loadedRequired = dbData.settings.sessionTokensRequired || {};
              setSessionTokens(loadedTokens);
              setSessionTokensRequired(loadedRequired);
              try {
                localStorage.setItem('cbt_session_tokens_v2', JSON.stringify(loadedTokens));
                localStorage.setItem('cbt_session_tokens_required', JSON.stringify(loadedRequired));
              } catch (e) {
                console.error(e);
              }
            }

            if (dbData.schedules && dbData.schedules.length > 0) {
              setSchedules(dbData.schedules);
              try {
                localStorage.setItem('asat_official_schedules', JSON.stringify(dbData.schedules));
              } catch (e) {
                console.error(e);
              }
            }

            if (dbData.checklists) {
              setCheckedSchedules(dbData.checklists);
              try {
                localStorage.setItem('asat_checked_schedules', JSON.stringify(dbData.checklists));
              } catch (e) {
                console.error(e);
              }
            }

            saveState({
              classes: syncedClasses,
              majors: syncedMajors,
              exams: syncedExams,
              templates: syncedTemplates,
              settings: syncedSettings
            });

            // Initialize empty tables in MySQL with local defaults if needed
            if (!dbData.settings) {
              await saveMySqlSettings({
                ...localState.settings,
                sessionTokens,
                sessionTokensRequired,
                sessionTokenModes
              });
              await saveMySqlSessionTokens(sessionTokens, sessionTokensRequired, sessionTokenModes);
            }
            if (!dbData.classes || dbData.classes.length === 0) {
              await saveMySqlClasses(localState.classes);
            }
            if (!dbData.majors || dbData.majors.length === 0) {
              await saveMySqlMajors(localState.majors);
            }
            if (!dbData.schedules || dbData.schedules.length === 0) {
              await saveMySqlSchedules(schedules);
            }
          }
        }
      } else {
        // Fallback directly to local storage when PHP/MySQL is not available
        setClasses(localState.classes);
        setMajors(localState.majors);
        setExams(localState.exams);
        setTemplates(localState.templates);
        setSettings(localState.settings);
      }
    } catch (e) {
      console.error('Error synchronizing with MySQL:', e);
    } finally {
      setIsSyncing(false);
    }
  };

  // Run on mount & poll MySQL periodically when active
  useEffect(() => {
    const localState = loadState();
    setClasses(localState.classes);
    setMajors(localState.majors);
    setExams(localState.exams);
    setTemplates(localState.templates);
    setSettings(localState.settings);

    synchronizeWithDatabase();

    // Polling ringan tiap 20 detik untuk sinkronisasi status Online/Offline, jadwal, dan token di sisi siswa
    // Dijeda otomatis saat Panel Admin terbuka atau sedang menyimpan pengaturan agar input tidak tertimpa
    const pollInterval = window.setInterval(async () => {
      if (isAdminModeRef.current || isSavingSettingsRef.current) return;

      const dbData = await loadAllMySqlData();
      if (!dbData || isAdminModeRef.current || isSavingSettingsRef.current) return;

      if (dbData.settings) {
        const mergedSettings = dbData.sessions !== null
          ? { ...dbData.settings, customSessions: dbData.sessions }
          : dbData.settings;
        setSettings(mergedSettings);
        saveState({ settings: mergedSettings });
      }
      if (dbData.sessionTokens) {
        setSessionTokens(dbData.sessionTokens.sessionTokens || {});
        setSessionTokensRequired(dbData.sessionTokens.sessionTokensRequired || {});
        if (dbData.sessionTokens.sessionTokenModes && Object.keys(dbData.sessionTokens.sessionTokenModes).length > 0) {
          setSessionTokenModes(dbData.sessionTokens.sessionTokenModes);
        }
      }
      if (dbData.exams !== null) {
        setExams(dbData.exams);
        saveState({ exams: dbData.exams });
      }
      if (dbData.schedules && dbData.schedules.length > 0) {
        setSchedules(dbData.schedules);
      }
      if (dbData.checklists) {
        setCheckedSchedules(dbData.checklists);
      }
    }, 20000);

    return () => {
      window.clearInterval(pollInterval);
    };
  }, []);

  // Ensure legacy proctoring / kiosk data is cleared
  useEffect(() => {
    try {
      localStorage.removeItem('cbt_active_exam');
      localStorage.removeItem('cbt_cheating_attempts');
      localStorage.removeItem('cbt_fullscreen_bypassed');
    } catch (e) {
      console.error('Error clearing legacy proctoring state', e);
    }
  }, []);

  // Sync state to local storage when changed to persist student cbt session on refresh
  useEffect(() => {
    try {
      localStorage.setItem('cbt_current_step', String(currentStep));
    } catch (e) {
      console.error(e);
    }
  }, [currentStep]);

  useEffect(() => {
    try {
      localStorage.setItem('cbt_selected_class', selectedClass);
    } catch (e) {
      console.error(e);
    }
  }, [selectedClass]);

  useEffect(() => {
    try {
      if (selectedMajor) {
        localStorage.setItem('cbt_selected_major', JSON.stringify(selectedMajor));
      } else {
        localStorage.removeItem('cbt_selected_major');
      }
    } catch (e) {
      console.error(e);
    }
  }, [selectedMajor]);

  useEffect(() => {
    try {
      if (selectedExam) {
        localStorage.setItem('cbt_selected_exam', JSON.stringify(selectedExam));
      } else {
        localStorage.removeItem('cbt_selected_exam');
      }
    } catch (e) {
      console.error(e);
    }
  }, [selectedExam]);

  useEffect(() => {
    try {
      if (activeExamView) {
        localStorage.setItem('cbt_active_exam', JSON.stringify(activeExamView));
      } else {
        localStorage.removeItem('cbt_active_exam');
      }
    } catch (e) {
      console.error(e);
    }
  }, [activeExamView]);

  // Deteksi otomatis pindah tab / keluar aplikasi saat siswa mengerjakan ujian (hanya peringatan, tanpa batas pelanggaran)
  useEffect(() => {
    if (!activeExamView) {
      setShowTabSwitchWarning(false);
      setTabSwitchCount(0);
      return;
    }

    const triggerWarning = () => {
      const now = Date.now();
      if (now - lastTabWarningTimeRef.current < 1000) return;
      lastTabWarningTimeRef.current = now;
      setTabSwitchCount(prev => prev + 1);
      setShowTabSwitchWarning(true);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerWarning();
      }
    };

    const handleWindowBlur = () => {
      window.setTimeout(() => {
        const activeEl = document.activeElement;
        // Abaikan jika fokus hanya berpindah ke dalam iframe Google Form ujian
        if (activeEl && (activeEl.id === 'google-form-exam-frame' || activeEl.tagName === 'IFRAME')) {
          return;
        }
        if (document.hidden) return;
        triggerWarning();
      }, 100);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [activeExamView]);

  // Timer hitung mundur otomatis selama siswa mengerjakan ujian
  useEffect(() => {
    if (!activeExamView) {
      setRemainingExamSeconds(0);
      setShowTimeUpModal(false);
      timeUpNotifiedRef.current = false;
      try {
        localStorage.removeItem('cbt_exam_end_time');
      } catch (e) {
        console.error(e);
      }
      return;
    }

    const durationSec = Math.max(1, Number(activeExamView.durationMinutes) || 90) * 60;
    let endTime = Date.now() + durationSec * 1000;

    try {
      const savedTimerRaw = localStorage.getItem('cbt_exam_end_time');
      if (savedTimerRaw) {
        const parsed = JSON.parse(savedTimerRaw);
        if (parsed && parsed.examId === activeExamView.id && typeof parsed.endTime === 'number') {
          endTime = parsed.endTime;
        } else {
          localStorage.setItem('cbt_exam_end_time', JSON.stringify({ examId: activeExamView.id, endTime }));
        }
      } else {
        localStorage.setItem('cbt_exam_end_time', JSON.stringify({ examId: activeExamView.id, endTime }));
      }
    } catch (e) {
      console.error(e);
    }

    const updateTimer = () => {
      const left = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
      setRemainingExamSeconds(left);
      if (left <= 0 && !timeUpNotifiedRef.current) {
        timeUpNotifiedRef.current = true;
        setShowTimeUpModal(true);
      }
    };

    updateTimer();
    const interval = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(interval);
  }, [activeExamView]);


  // Sync state to local storage when changed and push to MySQL
  const handleUpdateExams = async (updatedExams: Exam[]) => {
    setExams(updatedExams);
    saveState({ exams: updatedExams });
    if (dbStatus.connected && dbStatus.isTablesConfigured) {
      await saveMySqlExams(updatedExams);
    }
  };

  const handleUpdateMajors = async (updatedMajors: Major[]) => {
    setMajors(updatedMajors);
    saveState({ majors: updatedMajors });
    if (dbStatus.connected && dbStatus.isTablesConfigured) {
      await saveMySqlMajors(updatedMajors);
    }
  };

  const handleUpdateClasses = async (updatedClasses: ClassLevelInfo[]) => {
    setClasses(updatedClasses);
    saveState({ classes: updatedClasses });
    if (dbStatus.connected && dbStatus.isTablesConfigured) {
      await saveMySqlClasses(updatedClasses);
    }
  };

  const handleUpdateTemplates = async (updatedTemplates: BankTemplate[]) => {
    setTemplates(updatedTemplates);
    saveState({ templates: updatedTemplates });
    if (dbStatus.connected) {
      await saveMySqlTemplates(updatedTemplates);
    }
  };

  const handleUpdateSchedules = async (updatedSchedules: ASATScheduleItem[]) => {
    setSchedules(updatedSchedules);
    try {
      localStorage.setItem('asat_official_schedules', JSON.stringify(updatedSchedules));
    } catch (e) {
      console.error(e);
    }
    if (dbStatus.connected) {
      await saveMySqlSchedules(updatedSchedules);
    }
  };

  const handleUpdateSettings = async (
    updatedSettings: Settings
  ): Promise<{ ok: boolean; savedToDb: boolean; error?: string }> => {
    isSavingSettingsRef.current = true;
    try {
      const nextTokens = updatedSettings.sessionTokens !== undefined ? updatedSettings.sessionTokens : sessionTokens;
      const nextRequired = updatedSettings.sessionTokensRequired !== undefined ? updatedSettings.sessionTokensRequired : sessionTokensRequired;
      const nextModes = updatedSettings.sessionTokenModes !== undefined ? updatedSettings.sessionTokenModes : sessionTokenModes;
      const nextCustomSessions = Array.isArray(updatedSettings.customSessions)
        ? updatedSettings.customSessions
        : (Array.isArray(settings.customSessions) ? settings.customSessions : DEFAULT_SESSIONS);

      const mergedSettings: Settings = {
        ...updatedSettings,
        customSessions: nextCustomSessions,
        sessionTokens: nextTokens,
        sessionTokensRequired: nextRequired,
        sessionTokenModes: nextModes,
      };

      setSettings(mergedSettings);

      if (updatedSettings.sessionTokens !== undefined) {
        setSessionTokens(updatedSettings.sessionTokens);
        try {
          localStorage.setItem('cbt_session_tokens_v2', JSON.stringify(updatedSettings.sessionTokens));
        } catch (e) {
          console.error(e);
        }
      }
      if (updatedSettings.sessionTokensRequired !== undefined) {
        setSessionTokensRequired(updatedSettings.sessionTokensRequired);
        try {
          localStorage.setItem('cbt_session_tokens_required', JSON.stringify(updatedSettings.sessionTokensRequired));
        } catch (e) {
          console.error(e);
        }
      }
      if (updatedSettings.sessionTokenModes !== undefined) {
        setSessionTokenModes(updatedSettings.sessionTokenModes);
        try {
          localStorage.setItem('cbt_session_token_modes', JSON.stringify(updatedSettings.sessionTokenModes));
        } catch (e) {
          console.error(e);
        }
      }
      saveState({ settings: mergedSettings });

      const dbSaveRes = await saveMySqlSettingsDetailed(mergedSettings);
      if (dbSaveRes.ok) {
        await saveMySqlSessionTokens(nextTokens, nextRequired, nextModes);
        if (!dbStatus.connected) {
          setDbStatus(prev => ({
            ...prev,
            connected: true,
            isTablesConfigured: true,
            isSettingsSynced: true,
            message: prev.databaseName
              ? `Koneksi ke database MySQL (${prev.databaseName}) aktif & siap digunakan`
              : 'Koneksi ke database MySQL aktif & siap digunakan'
          }));
        }
        return { ok: true, savedToDb: true };
      }

      if (dbSaveRes.offline && !dbStatus.connected) {
        return { ok: true, savedToDb: false };
      }

      return {
        ok: false,
        savedToDb: false,
        error: dbSaveRes.message || 'Gagal menyimpan pengaturan sistem ke database MySQL.'
      };
    } finally {
      isSavingSettingsRef.current = false;
    }
  };

  const handleDeleteSession = async (sessionId: number) => {
    const list = settings.customSessions && Array.isArray(settings.customSessions) ? settings.customSessions : [];
    const remainingSessions = list.filter(s => s.id !== sessionId);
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

    setExams(updatedExams);
    setSessionTokens(newTokens);
    setSessionTokensRequired(newRequired);
    setSessionTokenModes(newModes);
    const updatedSettings = {
      ...settings,
      customSessions: remainingSessions,
      sessionTokens: newTokens,
      sessionTokensRequired: newRequired,
      sessionTokenModes: newModes
    };
    setSettings(updatedSettings);
    saveState({ exams: updatedExams, settings: updatedSettings });
    try {
      localStorage.setItem('cbt_session_tokens_v2', JSON.stringify(newTokens));
      localStorage.setItem('cbt_session_tokens_required', JSON.stringify(newRequired));
      localStorage.setItem('cbt_session_token_modes', JSON.stringify(newModes));
    } catch (e) {
      console.error(e);
    }

    if (dbStatus.connected) {
      await deleteMySqlSession(sessionId, remainingSessions, newTokens, newRequired, updatedExams, newModes);
    }
  };

  const handleUpdateSessionTokens = async (updatedTokens: Record<number, string>) => {
    setSessionTokens(updatedTokens);
    try {
      localStorage.setItem('cbt_session_tokens_v2', JSON.stringify(updatedTokens));
    } catch (e) {
      console.error(e);
    }
    const updatedSettings = {
      ...settings,
      sessionTokens: updatedTokens
    };
    setSettings(updatedSettings);
    saveState({ settings: updatedSettings });
    if (dbStatus.connected) {
      await saveMySqlSessionTokens(updatedTokens, sessionTokensRequired, sessionTokenModes);
      await saveMySqlSettings(updatedSettings);
    }
  };

  const handleUpdateSessionTokensRequired = async (updatedRequired: Record<number, boolean>) => {
    setSessionTokensRequired(updatedRequired);
    const syncedModes: Record<number, TokenMode> = { ...sessionTokenModes };
    Object.entries(updatedRequired).forEach(([k, req]) => {
      const id = Number(k);
      syncedModes[id] = req ? (syncedModes[id] === 'auto5m' ? 'auto5m' : 'manual') : 'none';
    });
    setSessionTokenModes(syncedModes);
    try {
      localStorage.setItem('cbt_session_tokens_required', JSON.stringify(updatedRequired));
      localStorage.setItem('cbt_session_token_modes', JSON.stringify(syncedModes));
    } catch (e) {
      console.error(e);
    }
    const updatedSettings = {
      ...settings,
      sessionTokensRequired: updatedRequired,
      sessionTokenModes: syncedModes
    };
    setSettings(updatedSettings);
    saveState({ settings: updatedSettings });
    if (dbStatus.connected) {
      await saveMySqlSessionTokens(sessionTokens, updatedRequired, syncedModes);
      await saveMySqlSettings(updatedSettings);
    }
  };

  const handleUpdateSessionTokenModes = async (updatedModes: Record<number, TokenMode>) => {
    setSessionTokenModes(updatedModes);
    const syncedRequired: Record<number, boolean> = { ...sessionTokensRequired };
    Object.entries(updatedModes).forEach(([k, mode]) => {
      syncedRequired[Number(k)] = mode !== 'none';
    });
    setSessionTokensRequired(syncedRequired);
    try {
      localStorage.setItem('cbt_session_token_modes', JSON.stringify(updatedModes));
      localStorage.setItem('cbt_session_tokens_required', JSON.stringify(syncedRequired));
    } catch (e) {
      console.error(e);
    }
    const updatedSettings = {
      ...settings,
      sessionTokenModes: updatedModes,
      sessionTokensRequired: syncedRequired
    };
    setSettings(updatedSettings);
    saveState({ settings: updatedSettings });
    if (dbStatus.connected) {
      await saveMySqlSessionTokens(sessionTokens, syncedRequired, updatedModes);
      await saveMySqlSettings(updatedSettings);
    }
  };

  const handleToggleScheduleCheck = async (level: string, major: string, subject: string) => {
    const key = `${level}-${major}-${subject}`;
    setCheckedSchedules(prev => {
      const updated = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('asat_checked_schedules', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      if (dbStatus.connected) {
        saveMySqlChecklists(updated).catch(err => {
          console.warn('Silent checklist persistence failed in database:', err);
        });
      }
      return updated;
    });
  };

  const handleClearAllData = async () => {
    setIsSyncing(true);
    try {
      // 1. Clear MySQL if connected
      if (dbStatus.connected) {
        await clearAllMySqlData();
      }

      // 2. Clear local storage
      clearLocalStorageAll();

      // 3. Clear local React state
      setExams([]);
      setTemplates([]);
      setClasses(INITIAL_CLASSES);
      setMajors(INITIAL_MAJORS);
      setSettings(DEFAULT_SETTINGS);
      setSessionTokens({ 1: 'SESI1SMK', 2: 'SESI2SMK', 3: 'SESI3SMK', 4: 'SESI4SMK' });
      setSessionTokensRequired({ 1: true, 2: true, 3: true, 4: true });
      setSessionTokenModes({ 1: 'manual', 2: 'manual', 3: 'manual', 4: 'manual' });
      setCheckedSchedules({});
      setSchedules([]);
      setCurrentStep(0);
      setSelectedExam(null);
      setActiveExamView(null);
      setShowExitModal(false);

      // Save pristine state
      saveState({
        classes: INITIAL_CLASSES,
        majors: INITIAL_MAJORS,
        exams: [],
        templates: [],
        settings: DEFAULT_SETTINGS
      });

      alert('Berhasil! Seluruh data ujian, bank soal, sesi, dan jadwal telah dikosongkan secara permanen dari aplikasi dan cloud.');
    } catch (err: any) {
      console.error('Error clearing data:', err);
      alert('Gagal mengosongkan sebagian data: ' + (err.message || 'Error tidak diketahui'));
    } finally {
      setIsSyncing(false);
    }
  };

  // Counting helpers for active exams
  const getActiveExamCountForClass = (level: ClassLevel): number => {
    const today = getTodayString();
    return exams.filter(e => 
      e.isActive && 
      e.date === today && 
      (e.classLevel === level || e.targetClasses?.includes(level))
    ).length;
  };

  const getActiveExamCountForClassAndMajor = (level: ClassLevel, majorId: string): number => {
    const today = getTodayString();
    return exams.filter(e => 
      e.isActive && 
      e.date === today && 
      (e.classLevel === level || e.targetClasses?.includes(level)) && 
      (e.majorId === majorId || e.targetMajors?.includes(majorId))
    ).length;
  };

  // Nav Handlers
  const handleSelectClass = (level: ClassLevel) => {
    setSelectedClass(level);
    setCurrentStep(1);
    setSelectedMajor(null);
    setSelectedExam(null);
  };

  const handleSelectMajor = (major: Major) => {
    setSelectedMajor(major);
    setCurrentStep(2);
    setSelectedExam(null);
  };

  const handleBackToStep0 = () => {
    setCurrentStep(0);
    setSelectedMajor(null);
  };

  const handleBackToStep1 = () => {
    setCurrentStep(1);
    setSelectedExam(null);
  };

  const formatExamTimer = (totalSeconds: number) => {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(safe / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    const secs = safe % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Reset Student Portal
  const handleResetPortal = () => {
    setActiveExamView(null);
    setShowExitModal(false);
    setShowTabSwitchWarning(false);
    setTabSwitchCount(0);
    setShowTimeUpModal(false);
    timeUpNotifiedRef.current = false;
    setCurrentStep(0);
    setSelectedMajor(null);
    setSelectedExam(null);
    setIsAdminMode(false);
    setIsTokenModalOpen(false);
    setTokenInput('');
    setTokenError('');
    try {
      localStorage.removeItem('cbt_active_exam');
      localStorage.removeItem('cbt_exam_end_time');
      localStorage.removeItem('cbt_selected_exam');
      localStorage.removeItem('cbt_selected_major');
      localStorage.setItem('cbt_current_step', '0');
    } catch (e) {
      console.error(e);
    }
  };

  const handleReloadIframe = () => {
    setIframeKey(prev => prev + 1);
  };

  const handleExitExamToHome = () => {
    setShowExitModal(false);
    handleResetPortal();
  };

  const ensureValidUrl = (url?: string) => {
    if (!url) return '';
    const trimmed = url.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    return `https://${trimmed}`;
  };

  // Exam Initialization - Membuka lembar Google Form dengan bilah atas (top bar) ujian dan tombol merah "Kembali Ke Menu Utama"
  const handleStartExamFlow = (exam: Exam) => {
    setSelectedExam(exam);
    const initialSession = exam.sessions && exam.sessions.length > 0 ? exam.sessions[0] : 1;
    setSelectedSession(initialSession);
    setTokenInput('');
    setTokenError('');

    // Cek apakah semua sesi pada ujian ini bebas token atau butuh token
    const examSessions = exam.sessions && exam.sessions.length > 0 ? exam.sessions : [1];
    const initialMode = resolveSessionTokenMode(initialSession, sessionTokenModes, sessionTokensRequired);
    const hasOnlyOneNoTokenSession = examSessions.length <= 1 && initialMode === 'none';

    if (hasOnlyOneNoTokenSession) {
      try {
        localStorage.removeItem('cbt_exam_end_time');
      } catch (e) {
        console.error(e);
      }
      setActiveExamView(exam);
      return;
    }

    // Jika membutuhkan token (manual atau otomatis 5 menit) atau ada pilihan multi-sesi, buka modal konfirmasi
    setIsTokenModalOpen(true);
  };

  // Token Verification & Direct Exam View Open
  const handleVerifyToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam || isVerifyingToken) return;

    const mode = resolveSessionTokenMode(selectedSession, sessionTokenModes, sessionTokensRequired);

    if (mode === 'none') {
      try {
        localStorage.removeItem('cbt_exam_end_time');
      } catch (e) {
        console.error(e);
      }
      setIsTokenModalOpen(false);
      setActiveExamView(selectedExam);
      setTokenInput('');
      setTokenError('');
      return;
    }

    const cleanedInput = tokenInput.toUpperCase().trim();
    if (!cleanedInput) {
      setTokenError(`Masukkan token Sesi ${selectedSession} terlebih dahulu.`);
      return;
    }

    setIsVerifyingToken(true);
    setTokenError('');
    try {
      let isValid = false;

      if (dbStatus.connected && dbStatus.isTablesConfigured) {
        const serverCheck = await verifyMySqlToken(selectedSession, cleanedInput);
        if (serverCheck !== null) {
          isValid = serverCheck.valid;
        } else if (mode === 'auto5m') {
          isValid = verifyLocalAutoToken(selectedSession, cleanedInput);
        } else {
          const correctToken = (sessionTokens[selectedSession] || '').toUpperCase().trim();
          isValid = Boolean(correctToken && cleanedInput === correctToken);
        }
      } else if (mode === 'auto5m') {
        isValid = verifyLocalAutoToken(selectedSession, cleanedInput);
      } else {
        const correctToken = (sessionTokens[selectedSession] || '').toUpperCase().trim();
        isValid = Boolean(correctToken && cleanedInput === correctToken);
      }

      if (isValid) {
        try {
          localStorage.removeItem('cbt_exam_end_time');
        } catch (e) {
          console.error(e);
        }
        setIsTokenModalOpen(false);
        setActiveExamView(selectedExam);
        setTokenInput('');
        setTokenError('');
      } else {
        setTokenError(
          mode === 'auto5m'
            ? `Token otomatis Sesi ${selectedSession} tidak cocok atau sudah kedaluwarsa (berubah tiap 15 menit). Tanyakan token terbaru ke pengawas.`
            : `Token Sesi ${selectedSession} yang Anda masukkan salah. Silakan tanyakan ke pengawas.`
        );
      }
    } finally {
      setIsVerifyingToken(false);
    }
  };

  // Jika sedang membuka ujian, tampilkan lembar ujian dengan bilah atas (top bar) dan tombol merah "Kembali Ke Menu Utama"
  // Tanpa mode pengawasan (anti-contek, fullscreen lock, dan deteksi blur dihilangkan)
  if (activeExamView) {
    return (
      <div className="fixed inset-0 h-dvh w-full z-50 flex flex-col bg-slate-900 text-white select-none">
        {/* Bilah Atas (Top Bar) Ujian */}
        <header className="min-h-[56px] sm:h-16 py-2 sm:py-0 bg-slate-900 border-b border-slate-800 px-2.5 sm:px-6 flex items-center justify-between gap-2 flex-shrink-0 z-20 shadow-lg">
          {/* Sisi Kiri: Logo Sekolah, Judul Mata Pelajaran, Kelas, Jurusan, Sesi */}
          <div className="flex items-center space-x-2.5 sm:space-x-4 min-w-0 flex-1">
            <div className="w-8 h-8 sm:w-[42px] sm:h-[42px] flex-shrink-0">
              <SchoolLogo logoUrl={settings.logoUrl} size="100%" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center space-x-1.5 sm:space-x-2">
                <h1 className="text-xs sm:text-base font-extrabold text-white truncate">
                  {activeExamView.subject}
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex-shrink-0">
                  Sesi {selectedSession}
                </span>
              </div>
              <div className="flex items-center space-x-1.5 sm:space-x-2 text-[10px] sm:text-xs text-slate-400 mt-0.5 min-w-0">
                <span className="font-semibold text-emerald-400 flex-shrink-0">KELAS {selectedClass}</span>
                <span className="flex-shrink-0">•</span>
                <span className="truncate">
                  {selectedMajor?.name || activeExamView.majorCode}
                </span>
                <span className="hidden md:inline flex-shrink-0">•</span>
                <span className="hidden md:inline font-mono flex-shrink-0">{activeExamView.durationMinutes} Menit</span>
              </div>
            </div>
          </div>

          {/* Sisi Kanan: Timer Ujian, Refresh, dan Tombol Merah "Kembali Ke Menu Utama" */}
          <div className="flex items-center space-x-1.5 sm:space-x-3 flex-shrink-0">

            {/* Timer Hitung Mundur Ujian */}
            <div
              id="exam-countdown-timer"
              className={`px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg border font-mono font-extrabold text-[11px] sm:text-sm flex items-center space-x-1 sm:space-x-1.5 transition-colors ${
                remainingExamSeconds === 0
                  ? 'bg-red-950/90 border-red-500/70 text-red-300'
                  : remainingExamSeconds <= 300
                  ? 'bg-amber-950/90 border-amber-500/70 text-amber-300 animate-pulse'
                  : 'bg-slate-800 border-slate-700 text-emerald-400'
              }`}
              title="Sisa Waktu Pengerjaan Ujian"
            >
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
              <span>{remainingExamSeconds === 0 ? '00:00:00' : formatExamTimer(remainingExamSeconds)}</span>
            </div>

            {/* Tombol Muat Ulang Form */}
            <button
              onClick={handleReloadIframe}
              className="p-2 sm:px-3 sm:py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold border border-slate-700 transition flex items-center space-x-1 cursor-pointer"
              title="Muat Ulang Formulir"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Refresh</span>
            </button>

            {/* TOMBOL MERAH: KEMBALI KE MENU UTAMA (Sesuai Permintaan) */}
            <button
              id="btn-kembali-menu-utama"
              onClick={() => setShowExitModal(true)}
              className="bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-bold text-[11px] sm:text-sm px-2.5 sm:px-4 py-1.5 sm:py-2.5 rounded-lg shadow-md shadow-red-600/30 flex items-center space-x-1.5 sm:space-x-2 transition cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
              <span className="hidden sm:inline">Kembali Ke Menu Utama</span>
              <span className="sm:hidden">Keluar</span>
            </button>
          </div>
        </header>

        {/* Konten Lembar Ujian Google Form - Tanpa Mode Pengawasan */}
        <div className="flex-1 min-h-0 w-full bg-slate-100 relative overflow-hidden">
          <iframe
            key={iframeKey}
            id="google-form-exam-frame"
            src={ensureValidUrl(activeExamView.redirectUrl)}
            title={activeExamView.subject}
            className="w-full h-full border-0 bg-white"
            allow="camera; microphone; geolocation"
          />
        </div>

        {/* Modal Konfirmasi Kembali Ke Menu Utama */}
        {showExitModal && (
          <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white text-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-150 space-y-4">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                <Home className="w-6 h-6" />
              </div>
              <div className="text-center space-y-1.5">
                <h3 className="text-lg font-extrabold text-slate-900">Kembali Ke Menu Utama?</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Pastikan Anda telah menekan tombol <strong className="text-slate-800">Kirim (Submit)</strong> pada lembar Google Form sebelum kembali ke menu utama portal ujian.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExitModal(false)}
                  className="py-2.5 px-4 rounded-xl border border-gray-300 text-gray-700 font-bold text-xs hover:bg-gray-100 transition cursor-pointer"
                >
                  Lanjut Mengerjakan
                </button>
                <button
                  type="button"
                  onClick={handleExitExamToHome}
                  className="py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-bold text-xs shadow-md shadow-red-600/20 transition cursor-pointer"
                >
                  Ya, Kembali ke Menu Utama
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Peringatan Pindah Tab / Aplikasi (Otomatis Aktif Tanpa Batas Pelanggaran) */}
        {showTabSwitchWarning && !showExitModal && (
          <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white text-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl border-2 border-amber-300 space-y-4">
              <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <div className="text-center space-y-2">
                <span className="inline-block px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-extrabold uppercase tracking-wider">
                  Peringatan Pengawasan Ujian
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Terdeteksi Pindah Tab / Keluar Halaman!
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Anda terdeteksi meninggalkan halaman ujian atau membuka tab/aplikasi lain. Harap tetap fokus pada lembar ujian dan tidak membuka halaman lain selama ujian berlangsung.
                </p>
                {tabSwitchCount > 0 && (
                  <p className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg py-1.5 px-3 inline-block">
                    Peringatan ke-{tabSwitchCount} terdeteksi pada sesi ini
                  </p>
                )}
              </div>
              <div className="pt-2">
                <button
                  id="btn-tutup-peringatan-tab"
                  type="button"
                  onClick={() => setShowTabSwitchWarning(false)}
                  className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-bold text-xs sm:text-sm shadow-md shadow-amber-600/20 transition cursor-pointer"
                >
                  Saya Mengerti, Lanjut Mengerjakan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Peringatan Waktu Ujian Habis */}
        {showTimeUpModal && !showExitModal && (
          <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <div className="bg-white text-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl border-2 border-red-300 space-y-4">
              <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                <Clock className="w-7 h-7" />
              </div>
              <div className="text-center space-y-2">
                <h3 className="text-lg font-extrabold text-slate-900">Waktu Ujian Telah Habis!</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Durasi waktu pengerjaan (<strong className="text-slate-900">{activeExamView.durationMinutes} Menit</strong>) telah berakhir. Segera tekan tombol <strong className="text-red-600">Kirim (Submit)</strong> pada lembar Google Form Anda sebelum keluar.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTimeUpModal(false)}
                  className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition cursor-pointer"
                >
                  Tutup &amp; Kirim Jawaban
                </button>
                <button
                  type="button"
                  onClick={handleExitExamToHome}
                  className="py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition cursor-pointer"
                >
                  Kembali Ke Menu Utama
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col font-sans transition-colors duration-300">
      
      {/* Dynamic Header */}
      <Header 
        settings={settings}
        onAdminClick={() => setIsAdminMode(!isAdminMode)}
        isAdminMode={isAdminMode}
        onLogoClick={handleResetPortal}
      />

      {/* Main Content Arena */}
      <main className="flex-grow py-6 sm:py-10 lg:py-12 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
        



        {/* Portal Guru Modal (Secondary Info Block) */}
        <AnimatePresence>
          {showPortalGuruInfo && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-emerald-900 text-white rounded-xl p-6 mb-8 relative overflow-hidden shadow-lg"
            >
              <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none">
                <BookOpen className="w-64 h-64 -mr-16 -mb-16" />
              </div>
              <button 
                onClick={() => setShowPortalGuruInfo(false)}
                className="absolute top-4 right-4 text-emerald-300 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
              <h3 className="text-lg font-bold flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-emerald-400" />
                <span>Simulasi Portal Guru & Panitia Ujian {settings.examNameShort || 'CBT ASAT'}</span>
              </h3>
              <p className="text-xs text-emerald-200 mt-2 max-w-3xl leading-relaxed">
                Aplikasi ini dirancang sebagai simulasi mandiri sistem Computer Assisted Test (CAT) untuk {settings.schoolName || 'SMK Muhammadiyah Kalibawang'}. Guru dapat masuk ke <strong>Admin Panel</strong> (klik tombol di kanan atas) dengan password default <strong>"admin"</strong> untuk menambah, menghapus, atau mengubah naskah ujian, menghasilkan token keamanan acak atau menetapkan URL Google Form secara langsung.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {isAdminMode ? (
          /* ADMIN WORKSPACE SCREEN */
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 15 }}
            transition={{ duration: 0.3 }}
          >
            <AdminPanel 
              classes={classes}
              majors={majors}
              exams={exams}
              templates={templates}
              settings={settings}
              checkedSchedules={checkedSchedules}
              schedules={schedules}
              onToggleScheduleCheck={handleToggleScheduleCheck}
              onUpdateClasses={handleUpdateClasses}
              onUpdateExams={handleUpdateExams}
              onUpdateMajors={handleUpdateMajors}
              onUpdateTemplates={handleUpdateTemplates}
              onUpdateSettings={handleUpdateSettings}
              onUpdateSchedules={handleUpdateSchedules}
              onClose={() => setIsAdminMode(false)}
              dbStatus={dbStatus}
              isSyncing={isSyncing}
              onTriggerDbSync={() => synchronizeWithDatabase(false)}
              onForcePushToDb={() => synchronizeWithDatabase(true)}
              sessionTokens={sessionTokens}
              onUpdateSessionTokens={handleUpdateSessionTokens}
              sessionTokensRequired={sessionTokensRequired}
              onUpdateSessionTokensRequired={handleUpdateSessionTokensRequired}
              sessionTokenModes={sessionTokenModes}
              onUpdateSessionTokenModes={handleUpdateSessionTokenModes}
              onClearAllData={handleClearAllData}
              onDeleteSession={handleDeleteSession}
            />
          </motion.div>
        ) : settings.isSystemOnline === false ? (
          /* SYSTEM OFFLINE BANNER SCREEN */
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-2xl mx-auto my-12 bg-white rounded-2xl shadow-xl border border-rose-100 p-8 text-center"
          >
            <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-6">
              <AlertCircle className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Sistem Sedang Nonaktif</h2>
            <p className="text-gray-500 text-sm mt-3 leading-relaxed">
              Portal {settings.examNameShort || 'CBT ASAT'} {settings.schoolName || 'SMK MUHAMMADIYAH KALIBAWANG'} sedang dinonaktifkan sementara oleh Administrator / Panitia Ujian.
            </p>
            <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mt-6 text-xs text-rose-700 text-left flex items-start space-x-2.5">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>Harap tenang dan laporkan kepada pengawas ruangan atau proktor apabila Anda mengira ini merupakan kesalahan teknis. Jangan lupa untuk memeriksa koneksi internet lokal di meja Anda.</span>
            </div>
          </motion.div>
        ) : (
          /* STUDENT PORTAL FLOW HOUSING */
          <div>
            {/* FLOW STEPS ANIMATION */}
            <AnimatePresence mode="wait">
              
              {/* STEP 0: SELECT CLASS LEVEL */}
              {currentStep === 0 && (
                <motion.div
                  key="step-0"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.3 }}
                  className="space-y-8 sm:space-y-12"
                >
                  <div className="text-center max-w-2xl mx-auto space-y-4 sm:space-y-5">
                    <div className="flex justify-center mb-1 sm:mb-2">
                      <div className="w-20 h-20 sm:w-28 sm:h-28 mx-auto transform hover:scale-105 transition-all duration-300 drop-shadow-md">
                        <SchoolLogo size="100%" logoUrl={settings.logoUrl} />
                      </div>
                    </div>
                    <span className="bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-full px-3.5 sm:px-4 py-1 text-[11px] sm:text-xs font-bold uppercase tracking-widest leading-none inline-block">
                      * {settings.schoolName || 'SMK MUHAMMADIYAH KALIBAWANG'}
                    </span>
                    <h2 className="text-xl sm:text-4xl font-extrabold tracking-tight text-gray-950 font-sans leading-tight px-2">
                      SELAMAT DATANG DI <br />
                      <span className="text-emerald-600 font-black block mt-1.5 sm:mt-2">{settings.examNameLong || 'ASESMEN SUMATIF AKHIR TAHUN'}</span>
                    </h2>
                    <div className="inline-flex items-center space-x-2.5 bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-full px-4 py-1.5 text-xs font-bold shadow-xs mx-auto">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span>Hari Ini: {formatIndonesianDate(getTodayString())}</span>
                    </div>
                    <p className="text-xs sm:text-base text-gray-500 font-medium leading-relaxed px-2">
                      Silakan pilih tingkat kelas belajar Anda saat ini untuk mulai mengakses naskah lembar ujian.
                    </p>
                  </div>

                  {/* Dynamic Grid Class Cards */}
                  <div className="flex flex-col sm:flex-row flex-wrap justify-center gap-4 sm:gap-6 max-w-5xl mx-auto items-stretch">
                    {classes.map((cls) => {
                      const level = cls.code;
                      const count = getActiveExamCountForClass(level);
                      return (
                        <div
                          id={`class-card-${level}`}
                          key={cls.id}
                          onClick={() => handleSelectClass(level)}
                          className="group relative bg-white border border-gray-100 rounded-2xl p-5 sm:p-8 hover:shadow-xl hover:border-emerald-200 transition-all cursor-pointer overflow-hidden flex flex-col justify-between min-h-[160px] sm:min-h-[220px] w-full sm:w-[calc(50%-12px)] md:w-[300px]"
                        >
                          {/* Circle Background Accent */}
                          <div className="absolute right-0 top-0 -mr-6 -mt-6 w-24 h-24 rounded-full bg-slate-50 group-hover:bg-emerald-50 group-hover:scale-110 transition-all duration-300" />
                          
                          {/* Class Number Badge */}
                          <div className="bg-slate-50 group-hover:bg-emerald-50 text-slate-800 group-hover:text-emerald-700 w-14 h-14 sm:w-16 sm:h-16 rounded-xl flex items-center justify-center text-lg sm:text-xl font-bold tracking-tight shadow-inner z-10 transition">
                            {level}
                          </div>

                          <div className="mt-4 sm:mt-6 z-10">
                            <h3 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 group-hover:text-emerald-800 transition uppercase">
                              {cls.name}
                            </h3>
                            <p className="text-[11px] sm:text-xs font-bold text-gray-400 mt-1 uppercase tracking-wider">
                              MASUK LEMBAR UJIAN
                            </p>
                          </div>

                          {/* Footer Info Badge */}
                          <div className="flex items-center justify-between border-t border-gray-100 pt-4 sm:pt-5 mt-4 sm:mt-6 z-10">
                            <span className={`inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-full border ${
                              count > 0 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-100' 
                                : 'bg-slate-50 text-slate-400 border-slate-100'
                            }`}>
                              {count} Ujian Aktif
                            </span>
                            <div className="w-8 h-8 rounded-full bg-slate-50 group-hover:bg-emerald-600 text-slate-400 group-hover:text-white flex items-center justify-center transition-all duration-300 transform group-hover:translate-x-1">
                              <ArrowRight className="w-4 h-4" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* STEP 1: SELECT MAJOR (KOMPETENSI KEAHLIAN) */}
              {currentStep === 1 && (
                <motion.div
                  key="step-1"
                  initial={{ opacity: 0, x: 15 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -15 }}
                  transition={{ duration: 0.3 }}
                  className="space-y-6"
                >
                  <button
                    onClick={handleBackToStep0}
                    className="inline-flex items-center space-x-2 text-xs font-bold text-gray-500 hover:text-emerald-700 transition uppercase tracking-wider py-1 px-2.5 rounded-lg hover:bg-emerald-50 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Kembali ke Halaman Utama</span>
                  </button>

                  <div>
                    <h2 className="text-2xl font-bold text-slate-900">Pilih Kompetensi Keahlian</h2>
                    <p className="text-xs font-bold text-emerald-600 mt-1 tracking-wider">KELAS {selectedClass}</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {majors.map((major) => {
                      const count = getActiveExamCountForClassAndMajor(selectedClass, major.id);
                      return (
                        <div
                          id={`major-card-${major.code}`}
                          key={major.id}
                          onClick={() => handleSelectMajor(major)}
                          className="group flex items-center justify-between p-6 bg-white border border-gray-150 rounded-xl hover:shadow hover:border-emerald-200 transition cursor-pointer"
                        >
                          <div className="flex items-center space-x-4">
                            <div className="p-3 bg-slate-50 group-hover:bg-emerald-50 text-slate-600 group-hover:text-emerald-700 rounded-lg transition-colors">
                              <GraduationCap className="w-6 h-6" />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                {major.code}
                              </span>
                              <h3 className="text-sm font-bold text-gray-900 group-hover:text-emerald-800 transition max-w-[280px] sm:max-w-md">
                                {major.name}
                              </h3>
                            </div>
                          </div>

                          <div className="flex items-center space-x-3">
                            <span className="bg-slate-50 text-slate-500 group-hover:bg-emerald-50 group-hover:text-emerald-700 text-[10px] px-2.5 py-1 font-bold rounded border border-gray-100">
                              {count} Ujian
                            </span>
                            <div className="w-8 h-8 rounded-full bg-slate-50 group-hover:bg-emerald-50 text-slate-400 group-hover:text-emerald-600 flex items-center justify-center transition transform group-hover:translate-x-0.5">
                              <ArrowRight className="w-4 h-4" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* STEP 2: SELECT EXAMS (MATA PELAJARAN) */}
              {currentStep === 2 && selectedMajor && (
                <motion.div
                  key="step-2"
                  initial={{ opacity: 0, x: 15 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -15 }}
                  transition={{ duration: 0.3 }}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <button
                      onClick={handleBackToStep1}
                      className="inline-flex items-center space-x-2 text-xs font-bold text-gray-500 hover:text-emerald-700 transition uppercase tracking-wider py-1.5 px-2.5 rounded-lg hover:bg-emerald-50 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Kembali ke Jurusan</span>
                    </button>
                    <span className="text-gray-300 hidden sm:inline">|</span>
                    <button
                      onClick={handleResetPortal}
                      className="inline-flex items-center space-x-2 text-xs font-bold text-gray-500 hover:text-emerald-700 transition uppercase tracking-wider py-1.5 px-2.5 rounded-lg hover:bg-emerald-50 cursor-pointer"
                    >
                      <Home className="w-4 h-4" />
                      <span>Kembali ke Halaman Utama</span>
                    </button>
                  </div>

                  <div>
                    <h2 className="text-2xl font-bold text-slate-900">Pilih Mata Pelajaran</h2>
                    <p className="text-xs font-bold text-emerald-600 mt-1 tracking-wider uppercase">
                      KELAS {selectedClass} - {selectedMajor.name}
                    </p>
                  </div>

                  <div className="space-y-3">
                    {exams
                      .filter(e => 
                        e.isActive && 
                        e.date === getTodayString() && 
                        (e.classLevel === selectedClass || e.targetClasses?.includes(selectedClass)) && 
                        (e.majorId === selectedMajor.id || e.targetMajors?.includes(selectedMajor.id))
                      )
                      .sort((a, b) => {
                        const aSess = a.sessions && a.sessions.length > 0 ? Math.min(...a.sessions) : 99;
                        const bSess = b.sessions && b.sessions.length > 0 ? Math.min(...b.sessions) : 99;
                        if (aSess !== bSess) {
                          return aSess - bSess;
                        }
                        return a.subject.localeCompare(b.subject);
                      })
                      .map((exam) => {
                        const examSessions = exam.sessions && exam.sessions.length > 0 ? exam.sessions : [1];
                        const requiresAnyToken = examSessions.some(s => resolveSessionTokenMode(s, sessionTokenModes, sessionTokensRequired) !== 'none');

                        return (
                          <div
                            id={`exam-item-${exam.id}`}
                            key={exam.id}
                            className="bg-white border border-gray-150 rounded-xl p-4 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 hover:shadow transition"
                          >
                            <div className="flex items-start space-x-4">
                              <div className="p-3 bg-slate-50 text-slate-600 rounded-lg">
                                <FileText className="w-6 h-6" />
                              </div>
                              <div>
                                <h3 className="text-base font-bold text-slate-900">{exam.subject}</h3>
                                <div className="flex flex-wrap items-center gap-y-1.5 gap-x-3 mt-1.5 text-xs text-gray-500 font-medium">
                                  <span className="flex items-center space-x-1">
                                    <Clock className="w-3.5 h-3.5" />
                                    <span>{exam.durationMinutes} Menit</span>
                                  </span>
                                  <span>•</span>
                                  {requiresAnyToken ? (
                                    <span className="flex items-center space-x-1 text-amber-600 font-semibold">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-500" />
                                      <span>Perlu Token</span>
                                    </span>
                                  ) : (
                                    <span className="flex items-center space-x-1 text-emerald-600 font-semibold">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                                      <span>Tanpa Token</span>
                                    </span>
                                  )}
                                  {exam.sessions && exam.sessions.length > 0 && (
                                    <>
                                      <span>•</span>
                                      <span className="flex items-center space-x-1 bg-sky-50 text-sky-700 px-2 py-0.5 rounded font-bold text-[11px]">
                                        <Calendar className="w-3.5 h-3.5 text-sky-500" />
                                        <span>Sesi: {[...exam.sessions].sort((a, b) => a - b).join(', ')}</span>
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <button
                              id={`start-exam-btn-${exam.id}`}
                              onClick={() => handleStartExamFlow(exam)}
                              className="bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs tracking-wider uppercase px-5 py-3 rounded-lg transition-all flex items-center justify-center space-x-2 shadow-sm cursor-pointer"
                            >
                              <span>{requiresAnyToken ? 'Masuk Ujian (Token)' : 'Mulai Kerjakan Ujian'}</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}

                    {exams.filter(e => 
                      e.isActive && 
                      e.date === getTodayString() && 
                      (e.classLevel === selectedClass || e.targetClasses?.includes(selectedClass)) && 
                      (e.majorId === selectedMajor.id || e.targetMajors?.includes(selectedMajor.id))
                    ).length === 0 && (
                      <div className="bg-white border rounded-xl p-12 text-center">
                        <FileText className="w-12 h-12 mx-auto text-gray-300 mb-3" />
                        <p className="font-semibold text-sm text-gray-800">Tidak ada ujian aktif hari ini</p>
                        <p className="text-xs mt-1.5 text-gray-500">Mata pelajaran untuk tanggal: <span className="font-extrabold text-emerald-700">{formatIndonesianDate(getTodayString())}</span> belum dijadwalkan.</p>
                        <p className="text-xs text-gray-400 mt-1">Silakan pilih kelas atau jurusan lain, atau tanyakan pengawas Anda.</p>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

            </AnimatePresence>

            {/* TOKEN MODAL OVERLAY (styled perfectly like screenshot) */}
            <AnimatePresence>
              {isTokenModalOpen && selectedExam && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
                  
                  <motion.div
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    className="bg-white rounded-2xl shadow-2xl border border-gray-100 max-w-lg w-full max-h-[92dvh] overflow-y-auto text-gray-700 relative my-4 sm:my-8"
                  >
                    
                    {/* Main Token Confirmation Screen Form */}
                    <form onSubmit={handleVerifyToken} className="flex flex-col">
                      
                      {/* Header Row with Back Button */}
                      <div className="p-5 border-b border-gray-150 flex items-center relative">
                        <button
                          type="button"
                          onClick={() => setIsTokenModalOpen(false)}
                          className="p-1 rounded-full hover:bg-gray-100 absolute left-5 text-gray-400 hover:text-gray-600"
                          title="Kembali"
                        >
                          <ArrowLeft className="w-5 h-5" />
                        </button>
                        <div className="mx-auto text-center">
                          <h3 className="font-extrabold text-gray-900 text-base leading-none">Konfirmasi Token</h3>
                          <p className="text-[11px] text-gray-400 font-medium mt-1">Langkah terakhir sebelum memulai ujian</p>
                        </div>
                      </div>

                      {/* Exam details grid */}
                      <div className="p-6 bg-gray-50/50 space-y-3.5 border-b border-gray-100 text-xs">
                        <div className="flex justify-between items-center py-1">
                          <span className="text-gray-500 font-medium font-semibold uppercase">Kelas:</span>
                          <span className="text-gray-900 font-extrabold font-mono text-[13px]">KELAS {selectedClass}</span>
                        </div>

                        <div className="flex justify-between items-start py-1">
                          <span className="text-gray-500 font-medium font-semibold uppercase">Jurusan:</span>
                          <span className="text-gray-900 font-extrabold text-right max-w-[240px]">
                            {selectedMajor ? selectedMajor.name.toUpperCase() : ''}
                          </span>
                        </div>

                        <div className="flex justify-between items-start py-1">
                          <span className="text-gray-500 font-medium font-semibold uppercase">Mata Ujian:</span>
                          <span className="text-emerald-700 font-extrabold text-right max-w-[240px] text-[13px]">
                            {selectedExam.subject}
                          </span>
                        </div>

                        <div className="flex justify-between items-center py-1">
                          <span className="text-gray-500 font-medium font-semibold uppercase">Durasi:</span>
                          <span className="text-gray-900 font-extrabold font-mono text-[13px]">{selectedExam.durationMinutes} Menit</span>
                        </div>
                      </div>

                      {/* Token input field area */}
                      <div className="p-6 space-y-5">
                        {tokenError && (
                          <div className="flex bg-rose-50 border border-rose-200 text-rose-700 rounded-lg p-3 text-xs items-center space-x-2.5">
                            <AlertCircle className="w-5 h-5 flex-shrink-0" />
                            <span>{tokenError}</span>
                          </div>
                        )}

                        {/* Session Selection */}
                        <div className="space-y-2.5">
                          <label className="block text-[11px] font-bold text-gray-400 text-center uppercase tracking-widest leading-none">
                            PILIH SESI UJIAN ANDA
                          </label>
                          <div className="grid grid-cols-2 gap-2.5">
                            {(() => {
                              const activeSessionsList = settings.customSessions && settings.customSessions.length > 0 ? settings.customSessions : DEFAULT_SESSIONS;
                              const sessionNums = selectedExam.sessions && selectedExam.sessions.length > 0 
                                ? [...selectedExam.sessions].sort((a,b)=>a-b) 
                                : activeSessionsList.map(s => s.id);
                              return sessionNums.map((sesNumber) => {
                                const customSess = activeSessionsList.find(s => s.id === sesNumber);
                                const isCurrent = selectedSession === sesNumber;
                                return (
                                  <button
                                    key={sesNumber}
                                    type="button"
                                    onClick={() => {
                                      setSelectedSession(sesNumber);
                                      setTokenError('');
                                    }}
                                    className={`py-2.5 px-3 rounded-xl border-2 text-xs transition-all duration-200 cursor-pointer text-left flex flex-col justify-center ${
                                      isCurrent
                                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-md shadow-emerald-500/5'
                                        : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-600'
                                    }`}
                                  >
                                    <span className="font-extrabold uppercase">{customSess ? customSess.name : `SESI ${sesNumber}`}</span>
                                    {customSess?.time && (
                                      <span className={`text-[10px] font-semibold mt-0.5 ${isCurrent ? 'text-emerald-700' : 'text-gray-400'}`}>
                                        {customSess.time}
                                      </span>
                                    )}
                                  </button>
                                );
                              });
                            })()}
                          </div>
                        </div>

                        {(() => {
                          const currentMode = resolveSessionTokenMode(selectedSession, sessionTokenModes, sessionTokensRequired);
                          return (
                            <>
                              {currentMode !== 'none' && (
                                <div className="space-y-2">
                                  <label className="block text-[11px] font-bold text-gray-400 text-center uppercase tracking-widest leading-none">
                                    TOKEN AKSES UJIAN {currentMode === 'auto5m' ? '(OTOMATIS 15 MENIT)' : ''}
                                  </label>

                                  <input
                                    id="token-confirmation-input"
                                    type="text"
                                    inputMode="text"
                                    autoCapitalize="characters"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    value={tokenInput}
                                    onChange={(e) => {
                                      setTokenInput(e.target.value.toUpperCase());
                                      setTokenError('');
                                    }}
                                    placeholder="MASUKKAN TOKEN"
                                    className="w-full text-center py-3 sm:py-3.5 rounded-xl border-2 border-gray-200 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-amber-500/10 font-mono text-base sm:text-lg font-bold tracking-[0.25em] sm:tracking-[0.3em] placeholder:tracking-[0.1em] placeholder:text-gray-300 transform transition-all text-slate-800"
                                    required
                                    autoFocus
                                  />
                                </div>
                              )}

                              {currentMode === 'auto5m' ? (
                                <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3.5 rounded-xl text-xs flex items-start space-x-3">
                                  <Clock className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                                  <span className="leading-relaxed">
                                    Token <strong>Sesi {selectedSession}</strong> diperbarui otomatis setiap <strong>15 menit</strong>. Tanyakan token aktif saat ini kepada pengawas ruangan.
                                  </span>
                                </div>
                              ) : currentMode === 'manual' ? (
                                <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3.5 rounded-xl text-xs flex items-start space-x-3">
                                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                                  <span className="leading-relaxed">
                                    Tanyakan token kepada pengawas ruangan apabila Anda tidak memilikinya.
                                  </span>
                                </div>
                              ) : (
                                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3.5 rounded-xl text-xs flex items-start space-x-3">
                                  <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                                  <span className="leading-relaxed">
                                    Sesi ini tidak memerlukan token keamanan. Anda dapat langsung menekan tombol di bawah untuk masuk.
                                  </span>
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>

                      {/* Action Submit Button */}
                      <div className="p-6 pt-0">
                        <button
                          id="submit-token-btn"
                          type="submit"
                          disabled={isVerifyingToken}
                          className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition-all shadow-md shadow-emerald-600/15 flex items-center justify-center space-x-2 cursor-pointer"
                        >
                          <span>{isVerifyingToken ? 'Memverifikasi Token...' : 'Mulai Kerjakan Ujian'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>

                    </form>
                  </motion.div>
                  
                </div>
              )}
            </AnimatePresence>

          </div>
        )}

      </main>

      {/* Dynamic Footer */}
      <Footer 
        settings={settings}
        onPortalGuruClick={() => setShowPortalGuruInfo(!showPortalGuruInfo)}
      />

    </div>
  );
}
