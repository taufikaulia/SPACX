
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { 
  DayOfWeek, 
  Course, 
  ScheduledClass, 
  Lecturer, 
  Category, 
  TOTAL_SLOTS, 
  SLOTS_PER_SKS,
  UnavailableTime,
  MINUTES_PER_SKS,
  START_HOUR,
  User,
  UserRole,
  AcademicSchedule,
  SLOT_DURATION_MINUTES
} from './types';
import { COURSES as INIT_COURSES, LECTURERS as INIT_LECTURERS, CATEGORIES as INIT_CATEGORIES, INIT_USERS } from './constants';
import { checkConflicts, calculateDayLayout, getSlotLabel, generateAutoSchedule } from './utils/scheduleUtils';
import { initSupabase, saveToCloud, loadFromCloud, disconnectSupabase } from './utils/supabaseClient';
import { setItem, getItem } from './utils/indexedDB'; 

import { ClassBlock } from './components/ClassBlock';
import { AIAdvisor } from './components/AIAdvisor';
import { DataManager } from './components/DataManager';
import { RecapModal } from './components/RecapModal';
import { LecturerPanel } from './components/LecturerPanel';
import { AutoScheduleConfig } from './components/AutoScheduleConfig';
import { CloudConfigModal } from './components/CloudConfigModal';
import { HelpModal } from './components/HelpModal'; 
import { UserManagementModal } from './components/UserManagementModal';
import { ScheduleManagerModal } from './components/ScheduleManagerModal';
import { GoogleSyncModal } from './components/GoogleSyncModal';

import { 
  Calendar, BookOpen, Users, AlertTriangle, CheckCircle, Database, GripVertical, Clock, 
  RefreshCw, Cloud, Loader2, Table, Pencil, Trash2, Undo2, Redo2, Filter, X, ZoomIn, 
  ZoomOut, RotateCcw, Sparkles, Download, Upload, Wifi, WifiOff, Search, AlertCircle, 
  ChevronDown, CheckSquare, Square, ChevronLeft, ChevronRight, Mail, LogOut, CircleHelp, 
  Lock, KeyRound, ArrowRight, Layers, HardDrive, Plus, FileText, Settings, Shield, ChevronRightSquare
} from 'lucide-react';

// Renamed to avoid conflict with User type
const UserIcon = Users;

interface PendingPlacement {
  courseId: string;
  day: DayOfWeek;
  slotIndex: number;
  maxSks: number;
}

interface ConflictDialogState {
  isOpen: boolean;
  message: string;
  onConfirm: () => void;
}

interface AppStateSnapshot {
  schedule: ScheduledClass[];
  courses: Course[];
  lecturers: Lecturer[];
  categories: Category[];
  users: User[];
}

// Helper for local storage (legacy/migration only now)
const loadFromLegacyStorage = <T,>(key: string): T | null => {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : null;
  } catch (e) {
    return null;
  }
};

const App: React.FC = () => {
  // --- AUTH STATE ---
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
      const saved = localStorage.getItem('spac_current_user');
      return saved ? JSON.parse(saved) : null;
  });
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [authError, setAuthError] = useState(false);

  // --- LOADING STATE ---
  const [isLoadingData, setIsLoadingData] = useState(true);

  // STATE DATA
  const [schedules, setSchedules] = useState<AcademicSchedule[]>([]);
  const [activeScheduleId, setActiveScheduleId] = useState<string>('');

  const [schedule, setSchedule] = useState<ScheduledClass[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [lecturers, setLecturers] = useState<Lecturer[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  // CLOUD STATE
  const [isCloudConfigOpen, setIsCloudConfigOpen] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<'disconnected' | 'connected' | 'syncing'>('disconnected');
  
  const [cloudConfig, setCloudConfig] = useState<{url: string, key: string} | null>(() => {
      const saved = loadFromLegacyStorage<{url:string, key:string}>('spac_supabase_config');
      return saved || null;
  });
  
  const [isCloudLoaded, setIsCloudLoaded] = useState(false);

  // UI STATE
  const [isHelpOpen, setIsHelpOpen] = useState(false); 
  const [isUserManagementOpen, setIsUserManagementOpen] = useState(false);
  const [isScheduleManagerOpen, setIsScheduleManagerOpen] = useState(false);
  
  // GOOGLE SYNC STATE
  const [isGoogleSyncOpen, setIsGoogleSyncOpen] = useState(false);
  const [semesterDates, setSemesterDates] = useState({ start: '', end: '' });

  const [history, setHistory] = useState<AppStateSnapshot[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const fileImportRef = useRef<HTMLInputElement>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // DROPDOWN STATE
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  // VIEW FILTERS STATE
  const [viewCategoryIds, setViewCategoryIds] = useState<string[]>([]);
  const [viewSemesters, setViewSemesters] = useState<number[]>([]);
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement>(null);

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDataManagerOpen, setIsDataManagerOpen] = useState(false);
  const [isRecapOpen, setIsRecapOpen] = useState(false);
  const [isAutoScheduleConfigOpen, setIsAutoScheduleConfigOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [lastSavedTime, setLastSavedTime] = useState<Date>(new Date());
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');
  const [courseSearchQuery, setCourseSearchQuery] = useState<string>('');
  
  const [editTarget, setEditTarget] = useState<{ id: string, tab: 'course' | 'lecturer' | 'category', scheduleId?: string } | null>(null);
  const [pendingPlacement, setPendingPlacement] = useState<PendingPlacement | null>(null);
  const [durationInput, setDurationInput] = useState<number>(0);
  const [selectedLecturerIds, setSelectedLecturerIds] = useState<string[]>([]);
  const [autoScheduleReport, setAutoScheduleReport] = useState<{ isOpen: boolean, report: string[] }>({ isOpen: false, report: [] });
  
  const [conflictDialog, setConflictDialog] = useState<ConflictDialogState>({
    isOpen: false, message: '', onConfirm: () => {}
  });

  // Calculate Lock Status
  const isScheduleLocked = useMemo(() => {
      const current = schedules.find(s => s.id === activeScheduleId);
      return current?.isLocked || false;
  }, [schedules, activeScheduleId]);

  // --- INITIAL DATA LOADING ---
  useEffect(() => {
      const initData = async () => {
          setIsLoadingData(true);
          try {
              // 1. Load Global Meta Data first (Users & List of Schedules)
              const [dbUsers, dbSchedulesMeta] = await Promise.all([
                  getItem<User[]>('spac_users'),
                  getItem<AcademicSchedule[]>('spac_schedules_meta')
              ]);

              if (dbUsers) setUsers(dbUsers);
              else setUsers(loadFromLegacyStorage<User[]>('spac_users') || INIT_USERS);

              // 2. Load Schedules Metadata
              let availableSchedules = dbSchedulesMeta || [];
              if (availableSchedules.length === 0) {
                  // Init first schedule if none exists
                  const defaultId = `SCH-${Date.now()}`;
                  availableSchedules = [{
                      id: defaultId,
                      name: 'Jadwal Utama',
                      createdAt: Date.now(),
                      updatedAt: Date.now(),
                      isLocked: false
                  }];
                  await setItem('spac_schedules_meta', availableSchedules);
              }
              setSchedules(availableSchedules);

              // 3. Determine Active Schedule
              const lastActiveId = localStorage.getItem('spac_active_schedule_id');
              let currentId = availableSchedules[0].id;
              if (lastActiveId && availableSchedules.some(s => s.id === lastActiveId)) {
                  currentId = lastActiveId;
              }
              setActiveScheduleId(currentId);

              // 4. Load Isolated Data (Schedule, Courses, Lecturers, Categories)
              // NOTE: We use keys suffixed with scheduleId. e.g. spac_courses_SCH-123
              const scheduleKey = `spac_schedule_${currentId}`;
              const coursesKey = `spac_courses_${currentId}`;
              const lecturersKey = `spac_lecturers_${currentId}`;
              const categoriesKey = `spac_categories_${currentId}`;

              const [sData, cData, lData, catData] = await Promise.all([
                  getItem<ScheduledClass[]>(scheduleKey),
                  getItem<Course[]>(coursesKey),
                  getItem<Lecturer[]>(lecturersKey),
                  getItem<Category[]>(categoriesKey)
              ]);

              // MIGRATION HELPER: 
              // If specific data is null (first run on new version), try loading from legacy global keys
              // and save them to specific keys to complete migration.
              const loadOrMigrate = async <T,>(data: T | null, globalKey: string, specificKey: string, fallback: T): Promise<T> => {
                  if (data) return data; // If specific data exists, use it.
                  
                  // Try legacy global DB
                  const globalDB = await getItem<T>(globalKey);
                  if (globalDB) {
                      await setItem(specificKey, globalDB); // Save to specific
                      return globalDB;
                  }
                  
                  // Try legacy localStorage
                  const localLegacy = loadFromLegacyStorage<T>(globalKey);
                  if (localLegacy) {
                      await setItem(specificKey, localLegacy); // Save to specific
                      return localLegacy;
                  }
                  
                  return fallback;
              };

              setSchedule(await loadOrMigrate(sData, 'spac_schedule', scheduleKey, []));
              setCourses(await loadOrMigrate(cData, 'spac_courses', coursesKey, INIT_COURSES));
              setLecturers(await loadOrMigrate(lData, 'spac_lecturers', lecturersKey, INIT_LECTURERS));
              setCategories(await loadOrMigrate(catData, 'spac_categories', categoriesKey, INIT_CATEGORIES));

          } catch (err) {
              console.error("Failed to load data from IndexedDB:", err);
              setCourses(INIT_COURSES);
          } finally {
              setIsLoadingData(false);
          }
      };
      initData();
  }, []);

  // INIT HISTORY
  useEffect(() => {
    if (!isLoadingData && historyIndex === -1) {
      const initialSnapshot: AppStateSnapshot = { schedule, courses, lecturers, categories, users };
      setHistory([initialSnapshot]);
      setHistoryIndex(0);
    }
  }, [isLoadingData]);

  // SYNC DATA WHEN ACTIVE SCHEDULE CHANGES OR CLOUD CONNECTS
  useEffect(() => {
      if (cloudConfig && activeScheduleId && cloudStatus === 'connected') {
          setCloudStatus('syncing');
          Promise.all([
              loadFromCloud('spac_schedules_meta'),
              loadFromCloud(`spac_schedule_${activeScheduleId}`),
              loadFromCloud(`spac_courses_${activeScheduleId}`),
              loadFromCloud(`spac_lecturers_${activeScheduleId}`),
              loadFromCloud(`spac_categories_${activeScheduleId}`),
              loadFromCloud('spac_users')
          ]).then(async ([resMeta, resSch, resCou, resLec, resCat, resUsr]) => {
              if (resMeta.data) setSchedules(resMeta.data);
              
              if (resSch.data) setSchedule(resSch.data);
              if (resCou.data) setCourses(resCou.data);
              if (resLec.data) setLecturers(resLec.data);
              if (resCat.data) setCategories(resCat.data);
              if (resUsr.data) setUsers(resUsr.data);
              
              setCloudStatus('connected');
          }).catch(err => {
              console.error("Cloud sync error:", err);
              setCloudStatus('connected');
          });
      }
  }, [activeScheduleId, cloudConfig]);

  // CLOSE MENUS ON OUTSIDE CLICK
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(event.target as Node)) {
        setIsFilterMenuOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const stats = useMemo(() => {
      const uniqueSubjects = new Set(courses.map(c => 
          `${c.code.trim().toUpperCase()}-${c.categoryId || 'uncategorized'}`
      )).size;
      return { uniqueSubjects, totalClasses: courses.length, totalLecturers: lecturers.length };
  }, [courses, lecturers]);

  const updateGlobalState = useCallback((updates: Partial<AppStateSnapshot>) => {
    // Guard against changes if locked
    if (isScheduleLocked) {
        // Allow updating users even if schedule is locked, as users are global
        if (!updates.users && Object.keys(updates).length > 0) {
            alert("Jadwal ini terkunci. Tidak dapat mengubah data.");
            return;
        }
    }

    const currentState: AppStateSnapshot = { schedule, courses, lecturers, categories, users };
    const newState: AppStateSnapshot = {
        schedule: updates.schedule ?? currentState.schedule,
        courses: updates.courses ?? currentState.courses,
        lecturers: updates.lecturers ?? currentState.lecturers,
        categories: updates.categories ?? currentState.categories,
        users: updates.users ?? currentState.users
    };

    if (updates.schedule) setSchedule(updates.schedule);
    if (updates.courses) setCourses(updates.courses);
    if (updates.lecturers) setLecturers(updates.lecturers);
    if (updates.categories) setCategories(updates.categories);
    if (updates.users) setUsers(updates.users);

    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newState);
    if (newHistory.length > 50) newHistory.shift();
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  }, [schedule, courses, lecturers, categories, users, history, historyIndex, isScheduleLocked]);

  const handleCloudConnect = async (url: string, key: string) => {
      const client = initSupabase(url, key);
      if (!client) return false;
      const { error } = await loadFromCloud('spac_test_connection');
      if (error && (error.code === '401' || error.message.includes('fetch') || error.message.includes('apikey'))) return false;

      // START SYNC DOWN (PULL) - Now pulling specific active schedule
      try {
          const [resMeta, resUsr] = await Promise.all([
              loadFromCloud('spac_schedules_meta'),
              loadFromCloud('spac_users')
          ]);

          if (resMeta.data) setSchedules(resMeta.data);
          if (resUsr.data) setUsers(resUsr.data);

          const targetId = activeScheduleId || (resMeta.data && resMeta.data[0]?.id);
          
          if (targetId) {
             const [resSch, resCou, resLec, resCat] = await Promise.all([
                 loadFromCloud(`spac_schedule_${targetId}`),
                 loadFromCloud(`spac_courses_${targetId}`),
                 loadFromCloud(`spac_lecturers_${targetId}`),
                 loadFromCloud(`spac_categories_${targetId}`)
             ]);
             
             if (resSch.data) setSchedule(resSch.data);
             if (resCou.data) setCourses(resCou.data);
             if (resLec.data) setLecturers(resLec.data);
             if (resCat.data) setCategories(resCat.data);
          }

          const cfg = { url, key };
          setCloudConfig(cfg);
          localStorage.setItem('spac_supabase_config', JSON.stringify(cfg));
          
          setCloudStatus('connected');
          setIsCloudLoaded(true);
          return true;
      } catch (e) {
          console.error("Error syncing during connect:", e);
          return false;
      }
  };

  const handleCloudDisconnect = () => {
      disconnectSupabase();
      setCloudConfig(null);
      setCloudStatus('disconnected');
      setIsCloudLoaded(false);
      localStorage.removeItem('spac_supabase_config');
  };

  // AUTOSAVE LOGIC (Modified for Multi-Schedule Isolation)
  useEffect(() => {
    if (!currentUser || isLoadingData || !activeScheduleId) return;
    setSaveStatus('saving');
    const timer = setTimeout(async () => {
      try {
          // 1. Save Global Data
          await Promise.all([
             setItem('spac_users', users),
             setItem('spac_schedules_meta', schedules)
          ]);

          // 2. Save Active Schedule Isolated Data
          // Each schedule has its own keys for courses, lecturers, categories
          await Promise.all([
             setItem(`spac_courses_${activeScheduleId}`, courses),
             setItem(`spac_lecturers_${activeScheduleId}`, lecturers),
             setItem(`spac_categories_${activeScheduleId}`, categories),
             setItem(`spac_schedule_${activeScheduleId}`, schedule)
          ]);

      } catch (e) { console.error(e); }
      
      // 3. Cloud Sync (if connected)
      if ((cloudStatus === 'connected' || cloudStatus === 'syncing') && isCloudLoaded) {
          await Promise.all([
             saveToCloud('spac_users', users),
             saveToCloud('spac_schedules_meta', schedules),
             saveToCloud(`spac_courses_${activeScheduleId}`, courses),
             saveToCloud(`spac_lecturers_${activeScheduleId}`, lecturers),
             saveToCloud(`spac_categories_${activeScheduleId}`, categories),
             saveToCloud(`spac_schedule_${activeScheduleId}`, schedule)
          ]);
      }
      setSaveStatus('saved');
      setLastSavedTime(new Date());
    }, 2000);
    return () => clearTimeout(timer);
  }, [schedule, courses, lecturers, categories, users, schedules, activeScheduleId, cloudStatus, isCloudLoaded, currentUser, isLoadingData]);

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const foundUser = users.find(u => u.username === loginForm.username && u.password === loginForm.password);
    
    if (foundUser) {
      setCurrentUser(foundUser);
      localStorage.setItem('spac_current_user', JSON.stringify(foundUser));
      setAuthError(false);
    } else {
      setAuthError(true);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('spac_current_user');
    setLoginForm({ username: '', password: '' });
  };

  const undo = () => {
    if (historyIndex > 0) {
      const prev = history[historyIndex - 1];
      setHistoryIndex(historyIndex - 1);
      setSchedule(prev.schedule);
      setCourses(prev.courses);
      setLecturers(prev.lecturers);
      setCategories(prev.categories);
      setUsers(prev.users);
    }
  };

  const redo = () => {
    if (historyIndex < history.length - 1) {
      const next = history[historyIndex + 1];
      setHistoryIndex(historyIndex + 1);
      setSchedule(next.schedule);
      setCourses(next.courses);
      setLecturers(next.lecturers);
      setCategories(next.categories);
      setUsers(next.users);
    }
  };

  // --- SCHEDULE MANAGEMENT HANDLERS ---
  const handleSwitchSchedule = async (id: string) => {
      setIsLoadingData(true);
      try {
          // 1. Save current active schedule FULL DATA
          if (activeScheduleId) {
             await Promise.all([
                 setItem(`spac_schedule_${activeScheduleId}`, schedule),
                 setItem(`spac_courses_${activeScheduleId}`, courses),
                 setItem(`spac_lecturers_${activeScheduleId}`, lecturers),
                 setItem(`spac_categories_${activeScheduleId}`, categories),
             ]);
          }

          // 2. Load new schedule data from ITS OWN KEYS
          const [newSch, newCou, newLec, newCat] = await Promise.all([
              getItem<ScheduledClass[]>(`spac_schedule_${id}`),
              getItem<Course[]>(`spac_courses_${id}`),
              getItem<Lecturer[]>(`spac_lecturers_${id}`),
              getItem<Category[]>(`spac_categories_${id}`)
          ]);
          
          // 3. Update State
          setActiveScheduleId(id);
          
          setSchedule(newSch || []);
          // Fallback to empty if not found. DO NOT use INIT_COURSES to avoid data bleeding.
          // This ensures that if the schedule is empty, it stays empty until data is added/imported.
          setCourses(newCou || []); 
          setLecturers(newLec || []);
          setCategories(newCat || []);
          
          localStorage.setItem('spac_active_schedule_id', id);
          setIsScheduleManagerOpen(false);

          // 4. Update History
          const newSnapshot: AppStateSnapshot = { 
              schedule: newSch || [], 
              courses: newCou || [], 
              lecturers: newLec || [], 
              categories: newCat || [], 
              users 
          };
          setHistory([newSnapshot]);
          setHistoryIndex(0);

      } catch (e) {
          console.error("Failed switching schedule:", e);
      } finally {
          setIsLoadingData(false);
      }
  };

  const handleCreateSchedule = async (name: string) => {
      const newId = `SCH-${Date.now()}`;
      const newMeta: AcademicSchedule = {
          id: newId,
          name: name,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          isLocked: false
      };
      
      // Save current state first
      if (activeScheduleId) {
         await Promise.all([
             setItem(`spac_courses_${activeScheduleId}`, courses),
             setItem(`spac_lecturers_${activeScheduleId}`, lecturers),
             setItem(`spac_categories_${activeScheduleId}`, categories),
             setItem(`spac_schedule_${activeScheduleId}`, schedule)
         ]);
      }

      // CLONE STRATEGY: 
      // Copy Courses, Lecturers, Categories from CURRENT schedule to NEW schedule keys.
      // But RESET Schedule (timetable) to empty.
      // This allows starting a new semester with the existing master data, but separate from the old one.
      await Promise.all([
          setItem(`spac_courses_${newId}`, courses),
          setItem(`spac_lecturers_${newId}`, lecturers),
          setItem(`spac_categories_${newId}`, categories),
          setItem(`spac_schedule_${newId}`, []) // Empty timetable
      ]);
      
      const newSchedules = [...schedules, newMeta];
      setSchedules(newSchedules);
      
      // Save meta
      await setItem('spac_schedules_meta', newSchedules);
      
      // Switch to new schedule
      await handleSwitchSchedule(newId);
  };

  const handleDeleteSchedule = async (id: string) => {
      if (schedules.length <= 1) {
          alert("Minimal harus ada satu jadwal tersimpan.");
          return;
      }
      if (!window.confirm("Yakin ingin menghapus jadwal ini? Data yang dihapus tidak bisa dikembalikan.")) return;

      const newSchedules = schedules.filter(s => s.id !== id);
      setSchedules(newSchedules);
      await setItem('spac_schedules_meta', newSchedules);
      
      // Also delete the specific data keys to clean up
      // Note: IndexedDB 'delete' is not wrapped in utils yet, but for now we just remove reference.
      // ideally we would do: db.delete(`spac_courses_${id}`) etc.
      
      // If deleted active schedule, switch to first available
      if (id === activeScheduleId) {
          await handleSwitchSchedule(newSchedules[0].id);
      }
  };

  const handleUpdateSchedule = async (id: string, newName: string) => {
      const newSchedules = schedules.map(s => 
          s.id === id ? { ...s, name: newName, updatedAt: Date.now() } : s
      );
      setSchedules(newSchedules);
      await setItem('spac_schedules_meta', newSchedules);
  };

  const handleDuplicateSchedule = async (sourceId: string) => {
      const sourceMeta = schedules.find(s => s.id === sourceId);
      if (!sourceMeta) return;

      // REMOVED CONFIRMATION DIALOG to ensure immediate response
      // if (!window.confirm(`Duplikat jadwal "${sourceMeta.name}"?`)) return;

      try {
          const newId = `SCH-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
          const newName = `Copy of ${sourceMeta.name}`;

          let sourceScheduleData: ScheduledClass[] = [];
          let sourceCourses: Course[] = [];
          let sourceLecturers: Lecturer[] = [];
          let sourceCategories: Category[] = [];

          // If duplicating the currently active schedule, use state to ensure latest unsaved changes are captured
          if (sourceId === activeScheduleId) {
              sourceScheduleData = [...schedule];
              sourceCourses = [...courses];
              sourceLecturers = [...lecturers];
              sourceCategories = [...categories];
              
              // Also save current state to DB to be safe/consistent
               await Promise.all([
                   setItem(`spac_schedule_${activeScheduleId}`, schedule),
                   setItem(`spac_courses_${activeScheduleId}`, courses),
                   setItem(`spac_lecturers_${activeScheduleId}`, lecturers),
                   setItem(`spac_categories_${activeScheduleId}`, categories),
               ]);
          } else {
              // Load from DB
              const [s, c, l, cat] = await Promise.all([
                  getItem<ScheduledClass[]>(`spac_schedule_${sourceId}`),
                  getItem<Course[]>(`spac_courses_${sourceId}`),
                  getItem<Lecturer[]>(`spac_lecturers_${sourceId}`),
                  getItem<Category[]>(`spac_categories_${sourceId}`)
              ]);
              sourceScheduleData = s || [];
              sourceCourses = c || [];
              sourceLecturers = l || [];
              sourceCategories = cat || [];
          }

          // Save to new ID
          await Promise.all([
              setItem(`spac_schedule_${newId}`, sourceScheduleData),
              setItem(`spac_courses_${newId}`, sourceCourses),
              setItem(`spac_lecturers_${newId}`, sourceLecturers),
              setItem(`spac_categories_${newId}`, sourceCategories)
          ]);

          // Update Meta
          const newMeta: AcademicSchedule = {
              id: newId,
              name: newName,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              isLocked: false // New copy is unlocked by default
          };

          const updatedSchedules = [...schedules, newMeta];
          setSchedules(updatedSchedules);
          await setItem('spac_schedules_meta', updatedSchedules);

      } catch (e) {
          console.error("Duplicate failed", e);
          alert("Gagal menduplikat jadwal.");
      }
  };

  const handleToggleLockSchedule = async (id: string) => {
      // PERMISSION CHECK
      if (currentUser?.role !== 'admin') {
          alert("Hanya Superadmin yang bisa mengunci/membuka jadwal.");
          return;
      }

      const updatedSchedules = schedules.map(s => {
          if (s.id === id) {
              return { ...s, isLocked: !s.isLocked, updatedAt: Date.now() };
          }
          return s;
      });
      setSchedules(updatedSchedules);
      await setItem('spac_schedules_meta', updatedSchedules);
  };

  // --- GOOGLE SYNC HANDLER ---
  const handleGoogleSync = (credentials?: { clientId: string; apiKey: string }) => {
      // LOGIC MOCKUP / SIMULATION FOR NOW
      // In a real app, this would use gapi.client.calendar to create events
      
      const { start, end } = semesterDates;
      const startDate = new Date(start);
      const endDate = new Date(end);
      
      // Calculate recurrences and event payloads
      const eventsToCreate = schedule.map(s => {
          const course = courses.find(c => c.id === s.courseId);
          if (!course) return null;
          
          // Map DayOfWeek to Date
          const dayIndex = Object.values(DayOfWeek).indexOf(s.day) + 1; // Mon=1, ... Fri=5
          const firstEventDate = new Date(startDate);
          
          // Adjust to first occurrence of that day
          const startDay = startDate.getDay(); // 0=Sun, 1=Mon...
          // Logic to find next occurance of dayIndex from startDate
          let diff = dayIndex - startDay;
          if (diff < 0) diff += 7;
          firstEventDate.setDate(startDate.getDate() + diff);
          
          // Set Time
          const startHour = START_HOUR + Math.floor((s.startSlot * SLOT_DURATION_MINUTES) / 60);
          const startMin = (s.startSlot * SLOT_DURATION_MINUTES) % 60;
          firstEventDate.setHours(startHour, startMin, 0);
          
          const durationMins = s.durationSks * 50; // Approx
          const endEventDate = new Date(firstEventDate.getTime() + durationMins * 60000);
          
          const emails = course.lecturers.map(cl => {
              const l = lecturers.find(lx => lx.id === cl.lecturerId);
              return l?.email;
          }).filter(Boolean);

          return {
              summary: `${course.name} (${course.code})`,
              start: firstEventDate,
              end: endEventDate,
              recurrence: `RRULE:FREQ=WEEKLY;UNTIL=${endDate.toISOString().replace(/[-:]/g, '').split('T')[0]}T235959Z`,
              attendees: emails
          };
      }).filter(Boolean);

      if (credentials) {
          alert(`[REAL API MODE]\nBerhasil inisialisasi Client ID: ${credentials.clientId}\n\nAkan membuat ${eventsToCreate.length} event berulang di kalender.\nUndangan dikirim ke email dosen terkait.\n(Implementasi penuh API Google Calendar membutuhkan library GAPI yang aktif)`);
      } else {
          // Simulation Message
          alert(`[SIMULASI SUKSES]\n\nBerhasil menjadwalkan ${eventsToCreate.length} mata kuliah dari ${start} s/d ${end}.\n\nInvitation telah dikirim ke email dosen (Simulasi).`);
      }
      setIsGoogleSyncOpen(false);
  };

  // --- SCHEDULING ---
  const handleDragStart = (e: React.DragEvent, scheduleId: string, courseId: string) => {
    // PREVENT DRAG IF LOCKED
    if (isScheduleLocked) {
        e.preventDefault();
        return;
    }
    e.dataTransfer.setData('scheduleId', scheduleId);
    e.dataTransfer.setData('courseId', courseId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (isScheduleLocked) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, day: DayOfWeek, slotIndex: number) => {
    e.preventDefault();
    if (isScheduleLocked) {
        alert("Jadwal Terkunci. Tidak bisa mengubah posisi.");
        return;
    }

    const courseId = e.dataTransfer.getData('courseId');
    const sourceScheduleId = e.dataTransfer.getData('scheduleId');

    if (!courseId) return;

    const course = courses.find(c => c.id === courseId);
    if (!course) return;

    // Check conflicts
    let existingDuration = course.sks || 2;
    if (sourceScheduleId && sourceScheduleId !== 'undefined') {
        const existing = schedule.find(s => s.id === sourceScheduleId);
        if (existing) existingDuration = existing.durationSks;
    }

    const newClass: ScheduledClass = {
      id: (sourceScheduleId && sourceScheduleId !== 'undefined') ? sourceScheduleId : `sched-${Date.now()}-${Math.random()}`,
      courseId,
      day,
      startSlot: slotIndex,
      durationSks: existingDuration
    };

    const otherSchedule = (sourceScheduleId && sourceScheduleId !== 'undefined') 
        ? schedule.filter(s => s.id !== sourceScheduleId) 
        : schedule;

    const validation = checkConflicts(newClass, otherSchedule, courses, lecturers, categories);
    
    if (!validation.isValid) {
      if (validation.type === 'error') {
        alert(validation.message);
        return;
      } else if (validation.type === 'warning') {
        if (!window.confirm(validation.message)) return;
      }
    }

    const newSchedule = [...otherSchedule, newClass];
    updateGlobalState({ schedule: newSchedule });
  };

  const handleUnsyncSchedule = (scheduleId: string) => {
       if (isScheduleLocked) {
           alert("Jadwal Terkunci.");
           return;
       }
       updateGlobalState({ schedule: schedule.filter(s => s.id !== scheduleId) });
  };

  const handleSidebarDrop = (e: React.DragEvent) => { 
      e.preventDefault(); 
      if (isScheduleLocked) return;

      const scheduleId = e.dataTransfer.getData("scheduleId"); 
      if (scheduleId && scheduleId !== 'undefined') {
          handleUnsyncSchedule(scheduleId);
      }
  };

  const handleAutoScheduleRun = (blockedTimes: UnavailableTime[]) => {
      if (isScheduleLocked) {
          alert("Jadwal Terkunci.");
          return;
      }
      const result = generateAutoSchedule(schedule, courses, lecturers, categories, blockedTimes);
      updateGlobalState({ schedule: result.schedule });
      setAutoScheduleReport({ isOpen: true, report: result.report });
      setIsAutoScheduleConfigOpen(false);
  };

  const handleManualSchedule = (courseId: string, day: DayOfWeek, slot: number, targetScheduleId?: string) => {
      if (isScheduleLocked) {
          alert("Jadwal Terkunci.");
          return;
      }
      const course = courses.find(c => c.id === courseId);
      if (!course) return;

      const newClass: ScheduledClass = {
          id: targetScheduleId || `manual-${Date.now()}`,
          courseId,
          day,
          startSlot: slot,
          durationSks: course.sks
      };

      const otherSchedule = targetScheduleId ? schedule.filter(s => s.id !== targetScheduleId) : schedule;
      updateGlobalState({ schedule: [...otherSchedule, newClass] });
      setIsDataManagerOpen(false);
  };

  const handleResetData = () => {
      if (isScheduleLocked) {
          alert("Jadwal Terkunci.");
          return;
      }
      if(window.confirm("Reset data untuk jadwal AKTIF ini ke default? Data jadwal lain tidak akan terhapus.")) {
          // Reset data only for current schedule
          updateGlobalState({ courses: INIT_COURSES, lecturers: INIT_LECTURERS, categories: INIT_CATEGORIES });
          // Reset current schedule
          setSchedule([]);
      }
  };

  // VIEW HELPERS
  const toggleViewCategory = (catId: string) => {
      setViewCategoryIds(prev => prev.includes(catId) ? prev.filter(id => id !== catId) : [...prev, catId]);
  };
  const toggleViewSemester = (sem: number) => {
      setViewSemesters(prev => prev.includes(sem) ? prev.filter(s => s !== sem) : [...prev, sem]);
  };
  const resetViewFilters = () => {
      setViewCategoryIds([]);
      setViewSemesters([]);
      setIsFilterMenuOpen(false);
  };

  // FILTER LOGIC
  const unscheduledCourses = useMemo(() => {
    return courses.filter(c => !schedule.some(s => s.courseId === c.id));
  }, [schedule, courses]);

  const sidebarData = useMemo(() => {
      // 1. Filter Search
      const searched = unscheduledCourses.filter(c => 
          c.name.toLowerCase().includes(courseSearchQuery.toLowerCase()) || 
          c.code.toLowerCase().includes(courseSearchQuery.toLowerCase())
      );
      
      // 2. Filter Category
      if (activeCategoryFilter !== 'all') {
          return [{
              categoryName: categories.find(c => c.id === activeCategoryFilter)?.name || 'Kategori Terpilih',
              courses: searched.filter(c => c.categoryId === activeCategoryFilter)
          }];
      } else {
          // Group by category
          const groups: { categoryName: string, courses: Course[] }[] = [];
          categories.forEach(cat => {
              const catCourses = searched.filter(c => c.categoryId === cat.id);
              if (catCourses.length > 0) groups.push({ categoryName: cat.name, courses: catCourses });
          });
          const noCat = searched.filter(c => !c.categoryId || !categories.some(cat => cat.id === c.categoryId));
          if (noCat.length > 0) groups.push({ categoryName: 'Tanpa Kategori', courses: noCat });
          return groups;
      }
  }, [unscheduledCourses, courseSearchQuery, activeCategoryFilter, categories]);

  const gridColumns = useMemo(() => Object.values(DayOfWeek).map(d => ({ id: d, name: d })), []);
  const columnWidths = useMemo(() => {
    const widths: Record<string, number> = {};
    const BASE_WIDTH = 180; 
    gridColumns.forEach(col => {
         let dayClasses = schedule.filter(s => s.day === col.id);
         if (selectedLecturerIds.length > 0) {
             dayClasses = dayClasses.filter(s => {
                 const c = courses.find(course => course.id === s.courseId);
                 return c && c.lecturers.some(l => selectedLecturerIds.includes(l.lecturerId));
             });
         }
         if (viewCategoryIds.length > 0) {
             dayClasses = dayClasses.filter(s => {
                 const c = courses.find(course => course.id === s.courseId);
                 return c && c.categoryId && viewCategoryIds.includes(c.categoryId);
             });
         }
         if (viewSemesters.length > 0) {
             dayClasses = dayClasses.filter(s => {
                 const c = courses.find(course => course.id === s.courseId);
                 return c && viewSemesters.includes(c.semester);
             });
         }

         const { maxCols } = calculateDayLayout(dayClasses, courses);
         widths[col.id] = Math.max(1, Number(maxCols) || 1) * BASE_WIDTH;
    });
    return widths;
  }, [schedule, courses, gridColumns, selectedLecturerIds, viewCategoryIds, viewSemesters]);

  const activeScheduleName = useMemo(() => {
      return schedules.find(s => s.id === activeScheduleId)?.name || "Jadwal";
  }, [schedules, activeScheduleId]);

  if (!currentUser) {
      return (
          <div className="flex h-screen w-full items-center justify-center bg-slate-100 p-4">
              <div className="w-full max-w-md bg-white rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-300 border border-slate-200">
                  <div className="bg-indigo-600 p-8 text-center">
                      <div className="inline-flex items-center justify-center w-16 h-16 bg-white/20 backdrop-blur-sm rounded-full mb-4">
                          <Lock size={32} className="text-white" />
                      </div>
                      <h1 className="text-2xl font-bold text-white mb-1">SPAC Login</h1>
                      <p className="text-indigo-100 text-sm">Silakan masuk dengan akun Anda</p>
                  </div>
                  <div className="p-8">
                      <form onSubmit={handleAuthSubmit} className="space-y-4">
                          <div>
                              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Username</label>
                              <div className="relative">
                                  <UserIcon className="absolute left-3 top-2.5 text-slate-400" size={18} />
                                  <input 
                                      type="text" 
                                      className="w-full pl-10 pr-4 py-2 border rounded-lg outline-none focus:ring-2 border-slate-300 focus:border-indigo-500 focus:ring-indigo-100"
                                      value={loginForm.username}
                                      onChange={(e) => { setLoginForm({...loginForm, username: e.target.value}); setAuthError(false); }}
                                      autoFocus
                                  />
                              </div>
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Password</label>
                              <div className="relative">
                                  <KeyRound className="absolute left-3 top-2.5 text-slate-400" size={18} />
                                  <input 
                                      type="password" 
                                      className="w-full pl-10 pr-4 py-2 border rounded-lg outline-none focus:ring-2 border-slate-300 focus:border-indigo-500 focus:ring-indigo-100"
                                      value={loginForm.password}
                                      onChange={(e) => { setLoginForm({...loginForm, password: e.target.value}); setAuthError(false); }}
                                  />
                              </div>
                          </div>
                          {authError && <p className="text-xs text-rose-500 mt-2 font-medium">Username atau Password salah.</p>}
                          
                          <button type="submit" className="w-full bg-indigo-600 text-white font-bold py-2.5 rounded-lg hover:bg-indigo-700 transition-colors mt-2">Masuk Aplikasi</button>
                      </form>
                      <div className="mt-4 text-center">
                           <p className="text-xs text-slate-400">Default Admin: admin / 123</p>
                      </div>
                  </div>
              </div>
          </div>
      );
  }

  if (isLoadingData) {
      return (
          <div className="flex h-screen w-full items-center justify-center bg-slate-50 flex-col gap-4">
              <Loader2 size={48} className="text-indigo-600 animate-spin" />
              <p className="text-sm font-bold text-slate-500">Memuat database...</p>
          </div>
      )
  }

  return (
    <div className="flex h-screen bg-slate-100 flex-col font-sans text-slate-900">
      
      {/* HEADER */}
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between shadow-sm z-30 relative">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 p-2 rounded-lg text-white"><Calendar size={20} /></div>
            <div>
              <h1 className="text-xl font-bold text-slate-800 tracking-tight">SPAC</h1>
              <p className="text-xs text-slate-500 font-medium">Sistem Penjadwalan Akademik</p>
            </div>
          </div>

          <div className="w-px h-8 bg-slate-200 mx-2"></div>

          {/* SCHEDULE SELECTOR BUTTON */}
          <button 
             onClick={() => setIsScheduleManagerOpen(true)}
             className="flex items-center gap-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 px-3 py-1.5 rounded-lg transition-all group"
          >
             <div className="flex flex-col items-start leading-none">
                 <div className="flex items-center gap-1">
                    <span className="text-[10px] uppercase font-bold text-indigo-400">Jadwal Aktif</span>
                    {isScheduleLocked && <Lock size={10} className="text-rose-500" />}
                 </div>
                 <span className="font-bold text-sm truncate max-w-[150px]">{activeScheduleName}</span>
             </div>
             <ChevronDown size={14} className="text-indigo-400 group-hover:text-indigo-600" />
          </button>

          <div className="hidden md:flex items-center gap-4 pl-6 border-l border-slate-200">
              <div className="flex items-center gap-2 text-slate-600">
                  <div className="bg-blue-50 p-1.5 rounded text-blue-600"><BookOpen size={14} /></div>
                  <div className="flex flex-col leading-none"><span className="text-[10px] font-bold text-slate-400 uppercase">Matkul</span><span className="text-sm font-bold">{stats.uniqueSubjects}</span></div>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                  <div className="bg-orange-50 p-1.5 rounded text-orange-600"><Layers size={14} /></div>
                  <div className="flex flex-col leading-none"><span className="text-[10px] font-bold text-slate-400 uppercase">Kelas</span><span className="text-sm font-bold">{stats.totalClasses}</span></div>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                  <div className="bg-emerald-50 p-1.5 rounded text-emerald-600"><Users size={14} /></div>
                  <div className="flex flex-col leading-none"><span className="text-[10px] font-bold text-slate-400 uppercase">Dosen</span><span className="text-sm font-bold">{stats.totalLecturers}</span></div>
              </div>
          </div>
        </div>
        
        <div className="flex gap-3 items-center">
            {/* Filter Dropdown */}
            <div className="relative" ref={filterMenuRef}>
                <button
                    onClick={() => setIsFilterMenuOpen(!isFilterMenuOpen)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        (viewCategoryIds.length > 0 || viewSemesters.length > 0) ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-slate-600 border-slate-300'
                    }`}
                >
                    <Filter size={14} /> Filter
                    {(viewCategoryIds.length > 0 || viewSemesters.length > 0) && (<span className="bg-indigo-600 text-white text-[9px] px-1.5 rounded-full">{viewCategoryIds.length + viewSemesters.length}</span>)}
                </button>
                {isFilterMenuOpen && (
                    <div className="absolute top-full right-0 mt-2 w-64 bg-white rounded-lg shadow-xl border border-slate-200 z-50 animate-in fade-in zoom-in-95 duration-200 p-2">
                         <div className="mb-2"><h4 className="text-[10px] font-bold text-slate-400 uppercase">Semester</h4><div className="grid grid-cols-4 gap-1">{[1,2,3,4,5,6,7,8].map(s => (<button key={s} onClick={() => toggleViewSemester(s)} className={`text-xs py-1 rounded border ${viewSemesters.includes(s) ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600'}`}>{s}</button>))}</div></div>
                         <div className="mb-2"><h4 className="text-[10px] font-bold text-slate-400 uppercase">Kategori</h4><div className="space-y-1">{categories.map(c => (<div key={c.id} onClick={() => toggleViewCategory(c.id)} className={`flex items-center gap-2 px-2 py-1 rounded cursor-pointer text-xs ${viewCategoryIds.includes(c.id) ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-slate-50'}`}>{viewCategoryIds.includes(c.id) ? <CheckSquare size={12}/> : <Square size={12}/>}{c.name}</div>))}</div></div>
                         <button onClick={resetViewFilters} className="w-full text-xs text-rose-600 border border-rose-200 rounded py-1 hover:bg-rose-50">Reset</button>
                    </div>
                )}
            </div>

            <div className="w-px h-6 bg-slate-200"></div>

            <div className="flex gap-1">
                 <button onClick={undo} disabled={historyIndex <= 0 || isScheduleLocked} className="p-2 text-slate-600 hover:bg-slate-100 rounded disabled:opacity-30"><Undo2 size={18} /></button>
                 <button onClick={redo} disabled={historyIndex >= history.length - 1 || isScheduleLocked} className="p-2 text-slate-600 hover:bg-slate-100 rounded disabled:opacity-30"><Redo2 size={18} /></button>
            </div>

            <div className="w-px h-6 bg-slate-200"></div>
            
            <button onClick={() => setIsAutoScheduleConfigOpen(true)} disabled={isScheduleLocked} className="flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"><Sparkles size={14} className="text-amber-500" /> Auto</button>
            <button onClick={() => setIsRecapOpen(true)} className="flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"><Table size={14} /> Rekap</button>
            <button onClick={() => { setEditTarget(null); setIsDataManagerOpen(true); }} className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"><Database size={14} /> Kelola Data</button>
            
            <div className="w-px h-6 bg-slate-200"></div>

            <div className="flex items-center gap-2">
                {saveStatus === 'saving' ? (
                   <div className="flex items-center gap-1.5 text-xs text-indigo-500 font-medium"><Loader2 size={14} className="animate-spin" /></div>
                ) : (
                    <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-medium" title={`Disimpan: ${lastSavedTime.toLocaleTimeString()}`}>
                        {cloudStatus === 'connected' ? <Cloud size={14} /> : <HardDrive size={14} />}
                    </div>
                )}
            </div>

            {/* USER PROFILE DROPDOWN */}
            <div className="relative" ref={profileMenuRef}>
                <button 
                    onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                    className="flex items-center gap-2 hover:bg-slate-50 p-1.5 rounded-lg transition-colors border border-transparent hover:border-slate-200 outline-none"
                >
                    <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-700 font-bold text-xs shadow-sm border border-indigo-200">
                        {currentUser.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="text-xs text-right hidden sm:block">
                        <div className="font-bold text-slate-700">{currentUser.name}</div>
                        <div className="text-slate-500 text-[10px] capitalize">{currentUser.role === 'admin' ? 'Administrator' : 'User'}</div>
                    </div>
                    <ChevronDown size={14} className="text-slate-400" />
                </button>

                {isProfileMenuOpen && (
                    <div className="absolute top-full right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 z-50 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
                        <div className="p-3 border-b border-slate-100 bg-slate-50">
                            <p className="text-xs font-bold text-slate-800">{currentUser.name}</p>
                            <p className="text-[10px] text-slate-500">@{currentUser.username}</p>
                        </div>
                        
                        <div className="p-1.5 space-y-0.5">
                            <button 
                                onClick={() => { setIsCloudConfigOpen(true); setIsProfileMenuOpen(false); }}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg transition-colors"
                            >
                                {cloudStatus === 'connected' ? <Wifi size={14} className="text-emerald-500"/> : <WifiOff size={14} className="text-slate-400"/>}
                                Konfigurasi Cloud
                            </button>

                            {currentUser.role === 'admin' && (
                                <>
                                    <button 
                                        onClick={() => { 
                                            setIsUserManagementOpen(true); 
                                            setIsProfileMenuOpen(false); 
                                        }}
                                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg transition-colors"
                                    >
                                        <Shield size={14} />
                                        Manajemen User
                                    </button>
                                    
                                    <button 
                                        onClick={() => { 
                                            setIsGoogleSyncOpen(true);
                                            setIsProfileMenuOpen(false); 
                                        }}
                                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg transition-colors"
                                    >
                                        <Calendar size={14} />
                                        Sinkronisasi Google Calendar
                                    </button>
                                </>
                            )}

                            <button 
                                onClick={() => { setIsHelpOpen(true); setIsProfileMenuOpen(false); }}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg transition-colors"
                            >
                                <CircleHelp size={14} />
                                Pusat Bantuan
                            </button>
                        </div>

                        <div className="h-px bg-slate-100 mx-1.5 my-0.5"></div>

                        <div className="p-1.5 space-y-0.5">
                            {currentUser.role === 'admin' && (
                                <button 
                                    onClick={() => { handleResetData(); setIsProfileMenuOpen(false); }}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                >
                                    <RefreshCw size={14} />
                                    Reset Data
                                </button>
                            )}
                            
                            <button 
                                onClick={handleLogout}
                                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                            >
                                <LogOut size={14} />
                                Keluar
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* SIDEBAR */}
        <aside 
            className={`${isSidebarOpen ? 'w-80' : 'w-10'} transition-all duration-300 bg-white border-r border-slate-200 flex flex-col z-20 shadow-md shrink-0 relative`} 
            onDrop={handleSidebarDrop}
            onDragOver={(e) => { e.preventDefault(); }}
        >
          {isSidebarOpen ? (
            <>
                <div className="p-4 border-b border-slate-100 bg-slate-50 space-y-3">
                    <div className="flex items-center justify-between">
                         <h2 className="font-semibold text-slate-700 flex items-center gap-2"><BookOpen size={18} />Antrian Jadwal</h2>
                         <button onClick={() => setIsSidebarOpen(false)} className="text-slate-400 hover:text-slate-700"><ChevronLeft size={18} /></button>
                    </div>
                    
                    <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400"><Search size={14} /></div>
                        <input type="text" placeholder="Cari Mata Kuliah..." value={courseSearchQuery} onChange={(e) => setCourseSearchQuery(e.target.value)} className="block w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                    </div>

                    <select value={activeCategoryFilter} onChange={(e) => setActiveCategoryFilter(e.target.value)} className="block w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
                        <option value="all">Semua Kategori</option>
                        {categories.map(cat => (<option key={cat.id} value={cat.id}>{cat.name}</option>))}
                    </select>
                </div>
                
                <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
                    {sidebarData.length === 0 || sidebarData.every(g => g.courses.length === 0) ? (
                        <div className="text-center py-10 text-slate-400"><p>{courseSearchQuery ? "Tidak ditemukan." : "Semua jadwal telah lengkap."}</p></div>
                    ) : (
                        sidebarData.map((group, groupIdx) => (
                            <div key={groupIdx}>
                                <div className="flex items-center gap-2 mb-2">
                                    <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{group.categoryName}</h3>
                                    <div className="h-px flex-1 bg-slate-100"></div>
                                    <span className="text-[10px] bg-slate-100 text-slate-400 px-1.5 rounded-full">{group.courses.length}</span>
                                </div>
                                <div className="space-y-2">
                                    {group.courses.map(course => {
                                        const cat = categories.find(c => c.id === course.categoryId);
                                        const colorClass = cat ? cat.color : course.color;
                                        return (
                                        <div 
                                            key={course.id} 
                                            draggable={!isScheduleLocked} 
                                            onDragStart={(e) => handleDragStart(e, 'undefined', course.id)} 
                                            onClick={() => setSelectedCourseId(selectedCourseId === course.id ? null : course.id)}
                                            className={`relative group rounded-lg border transition-all duration-200 cursor-grab active:cursor-grabbing overflow-hidden ${selectedCourseId === course.id ? 'ring-2 ring-indigo-500 shadow-md' : 'hover:shadow-md'} ${colorClass} ${isScheduleLocked ? 'opacity-70 cursor-not-allowed' : ''}`}
                                        >
                                            <div className="flex items-stretch min-h-[52px]">
                                                <div className="w-5 flex items-center justify-center border-r border-black/5 bg-black/[0.02] text-slate-300"><GripVertical size={14} /></div>
                                                <div className="flex-1 px-3 py-2.5 min-w-0 flex flex-col gap-1">
                                                    <div className="flex justify-between items-center"><span className="text-[11px] font-semibold text-slate-500">{course.code}</span><div className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-600">{course.sks} SKS</div></div>
                                                    <h3 className="font-bold text-sm text-slate-800 leading-tight">{course.name}</h3>
                                                    <div className="flex items-center justify-between gap-2 pt-2 mt-1 border-t border-black/5"><span className="text-[10px] font-medium text-slate-500">Sem {course.semester}</span>
                                                    {course.lecturers.length > 0 ? (
                                                        <div className="flex items-center justify-end gap-1 text-[10px] text-slate-600"><Users size={10} /><span className="truncate">{course.lecturers.length} Dosen</span></div>
                                                    ) : (<span className="text-[10px] text-rose-500 italic flex items-center justify-end gap-1"><AlertCircle size={10} /> Kosong</span>)}
                                                    </div>
                                                </div>
                                                <button onClick={(e) => { e.stopPropagation(); setEditTarget({ id: course.id, tab: 'course' }); setIsDataManagerOpen(true); }} className="absolute top-1 right-1 p-1 text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-all opacity-0 group-hover:opacity-100"><Pencil size={12} /></button>
                                            </div>
                                        </div>
                                    )})}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </>
          ) : (
             <div className="h-full flex flex-col items-center pt-4 cursor-pointer hover:bg-slate-50" onClick={() => setIsSidebarOpen(true)}><button className="text-slate-400 p-1 rounded hover:bg-slate-200 mb-4"><ChevronRight size={18} /></button></div>
          )}
        </aside>

        {/* MAIN */}
        <main className="flex-1 flex flex-col relative overflow-hidden bg-white">
            {errorMsg && (<div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-rose-600 text-white px-4 py-2 rounded-lg shadow-lg flex items-center gap-2 animate-bounce pointer-events-none"><AlertTriangle size={18} /><span className="text-sm font-medium">{errorMsg}</span></div>)}
            
            <div className="absolute bottom-6 left-6 z-50 flex flex-col gap-2 bg-white/90 backdrop-blur shadow-lg border border-slate-200 p-2 rounded-xl">
                 <button onClick={() => setZoomLevel(z => Math.min(z + 0.1, 1.5))} className="p-2 bg-indigo-50 text-indigo-700 rounded-lg hover:bg-indigo-100" title="Zoom In"><ZoomIn size={20} /></button>
                 <button onClick={() => setZoomLevel(1)} className="py-1 px-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded">{Math.round(zoomLevel * 100)}%</button>
                 <button onClick={() => setZoomLevel(z => Math.max(z - 0.1, 0.5))} className="p-2 bg-slate-50 text-slate-600 rounded-lg hover:bg-slate-100" title="Zoom Out"><ZoomOut size={20} /></button>
            </div>

            <div className="flex-1 overflow-auto relative custom-scrollbar">
                <div style={{ zoom: zoomLevel } as any} className="min-w-full w-fit">
                    {/* Header Grid */}
                    <div className="flex border-b border-slate-200 h-14 sticky top-0 bg-white z-40 min-w-max shadow-sm">
                        <div className="w-16 shrink-0 bg-slate-50 border-r border-slate-200 flex items-center justify-center text-xs font-bold text-slate-500 sticky left-0 z-50 shadow-[1px_0_0_0_rgba(226,232,240,1)]">WAKTU</div>
                        {gridColumns.map((col, idx) => (
                             <div key={col.id} className={`border-r border-slate-200 py-2 relative ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`} style={{ minWidth: `${columnWidths[col.id]}px`, flex: '1 0 auto' }}>
                                 <div className="sticky left-16 z-30 w-fit px-2 h-full flex items-center"><div className={`px-6 py-1.5 rounded-full font-bold text-sm uppercase shadow-sm border ${idx % 2 === 0 ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-white text-indigo-700 border-indigo-200'}`}>{col.name}</div></div>
                             </div>
                        ))}
                    </div>
                    {/* Body Grid */}
                    <div className="flex relative min-w-max" style={{ height: TOTAL_SLOTS * 20 }}>
                        <div className="w-16 shrink-0 border-r border-slate-200 bg-white sticky left-0 z-30 shadow-[1px_0_0_0_rgba(226,232,240,1)]">
                            {Array.from({ length: TOTAL_SLOTS }).map((_, i) => (i % 6 === 0 ? <div key={i} className="absolute w-full text-right pr-2 text-[10px] text-slate-400 -mt-2 font-medium" style={{ top: i * 20 }}>{getSlotLabel(i)}</div> : null))}
                        </div>
                        {gridColumns.map((col, idx) => {
                            let dayClasses = schedule.filter(s => s.day === col.id);
                            if (selectedLecturerIds.length > 0) dayClasses = dayClasses.filter(s => { const c = courses.find(course => course.id === s.courseId); return c && c.lecturers.some(l => selectedLecturerIds.includes(l.lecturerId)); });
                            if (viewCategoryIds.length > 0) dayClasses = dayClasses.filter(s => { const c = courses.find(course => course.id === s.courseId); return c && c.categoryId && viewCategoryIds.includes(c.categoryId); });
                            if (viewSemesters.length > 0) dayClasses = dayClasses.filter(s => { const c = courses.find(course => course.id === s.courseId); return c && viewSemesters.includes(c.semester); });

                            const { layout: dayLayout } = calculateDayLayout(dayClasses, courses);
                            
                            return (
                                <div key={col.id} className={`border-r border-slate-100 relative group ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`} style={{ minWidth: `${columnWidths[col.id]}px`, flex: '1 0 auto' }} onDragOver={handleDragOver} onDrop={(e) => handleDrop(e, col.id as DayOfWeek, Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / 20 / zoomLevel))}>
                                    {Array.from({ length: TOTAL_SLOTS }).map((_, i) => (<div key={i} onClick={(e) => { e.stopPropagation(); if (selectedCourseId) handleDrop({ dataTransfer: { getData: (k: string) => k === 'courseId' ? selectedCourseId : '' } } as any, col.id as DayOfWeek, i); }} className={`absolute w-full border-b border-slate-50 ${i % 6 === 0 ? 'border-slate-200' : ''} ${selectedCourseId ? 'hover:bg-indigo-50 cursor-pointer' : ''}`} style={{ height: 20, top: i * 20 }} />))}
                                    {dayClasses.map(s => {
                                            const course = courses.find(c => c.id === s.courseId); if (!course) return null;
                                            const durationSlots = s.durationSks * SLOTS_PER_SKS; const position = dayLayout[s.id] || { left: '0%', width: '100%' };
                                            return (<ClassBlock key={s.id} schedule={s} course={course} lecturers={lecturers} categories={categories} onClick={() => { setEditTarget({ id: course.id, tab: 'course', scheduleId: s.id }); setIsDataManagerOpen(true); }} onDelete={() => { if(window.confirm('Batalkan jadwal ini?')) handleUnsyncSchedule(s.id); }} onDragStart={handleDragStart} isLocked={isScheduleLocked} style={{ top: s.startSlot * 20, height: durationSlots * 20, left: position.left, width: position.width }} />);
                                    })}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
            
            <AIAdvisor schedule={schedule} courses={courses} lecturers={lecturers} />
        </main>

        <LecturerPanel lecturers={lecturers} schedule={schedule} courses={courses} selectedLecturerIds={selectedLecturerIds} onToggleSelection={(id) => setSelectedLecturerIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])} />
      </div>

      {/* MODALS */}
      <DataManager 
        isOpen={isDataManagerOpen} 
        onClose={() => setIsDataManagerOpen(false)} 
        courses={courses} 
        lecturers={lecturers} 
        categories={categories} 
        schedule={schedule}
        onAddCourse={(c) => updateGlobalState({ courses: [...courses, ...(Array.isArray(c)?c:[c])] })} 
        onUpdateCourse={(c) => updateGlobalState({ courses: courses.map(cx => cx.id === c.id ? c : cx) })} 
        onDeleteCourse={(id) => updateGlobalState({ courses: courses.filter(c => c.id !== id), schedule: schedule.filter(s => s.courseId !== id) })} 
        onAddLecturer={(l) => updateGlobalState({ lecturers: [...lecturers, ...(Array.isArray(l)?l:[l])] })} 
        onUpdateLecturer={(l) => updateGlobalState({ lecturers: lecturers.map(lx => lx.id === l.id ? l : lx) })} 
        onDeleteLecturer={(id) => updateGlobalState({ lecturers: lecturers.filter(l => l.id !== id) })} 
        onAddCategory={(c) => updateGlobalState({ categories: [...categories, c] })} 
        onUpdateCategory={(c) => updateGlobalState({ categories: categories.map(cx => cx.id === c.id ? c : cx) })} 
        onDeleteCategory={(id) => updateGlobalState({ categories: categories.filter(c => c.id !== id) })} 
        editTarget={editTarget} 
        onManualSchedule={handleManualSchedule} 
        onUnsyncSchedule={handleUnsyncSchedule}
        isReadOnly={isScheduleLocked}
      />
      
      <UserManagementModal 
        isOpen={isUserManagementOpen}
        onClose={() => setIsUserManagementOpen(false)}
        users={users}
        onAddUser={(u) => updateGlobalState({ users: [...users, u] })} 
        onUpdateUser={(u) => updateGlobalState({ users: users.map(ux => ux.id === u.id ? u : ux) })}
        onDeleteUser={(id) => updateGlobalState({ users: users.filter(u => u.id !== id) })}
      />
      
      <ScheduleManagerModal 
        isOpen={isScheduleManagerOpen}
        onClose={() => setIsScheduleManagerOpen(false)}
        schedules={schedules}
        activeScheduleId={activeScheduleId}
        onSwitch={handleSwitchSchedule}
        onCreate={handleCreateSchedule}
        onUpdate={handleUpdateSchedule}
        onDelete={handleDeleteSchedule}
        onDuplicate={handleDuplicateSchedule}
        onToggleLock={handleToggleLockSchedule}
        userRole={currentUser.role}
      />

      <GoogleSyncModal 
        isOpen={isGoogleSyncOpen}
        onClose={() => setIsGoogleSyncOpen(false)}
        startDate={semesterDates.start}
        endDate={semesterDates.end}
        onDateChange={(s, e) => setSemesterDates({ start: s, end: e })}
        onSync={handleGoogleSync}
        schedule={schedule}
        lecturers={lecturers}
      />

      <RecapModal isOpen={isRecapOpen} onClose={() => setIsRecapOpen(false)} lecturers={lecturers} courses={courses} schedule={schedule} categories={categories} />
      <AutoScheduleConfig isOpen={isAutoScheduleConfigOpen} onClose={() => setIsAutoScheduleConfigOpen(false)} onRun={handleAutoScheduleRun} />
      <CloudConfigModal 
        isOpen={isCloudConfigOpen} 
        onClose={() => setIsCloudConfigOpen(false)} 
        onConnect={handleCloudConnect} 
        onDisconnect={handleCloudDisconnect} 
        currentConfig={cloudConfig}
      />
      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />

    </div>
  );
};

export default App;
