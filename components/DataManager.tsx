
import React, { useState, useEffect, useRef } from 'react';
import { X, Plus, User, BookOpen, Pencil, Trash2, Save, Ban, MinusCircle, Copy, AlertCircle, Tag, Check, Layers, AlertTriangle, Clock, CalendarOff, Briefcase, Upload, FileText, Search, ChevronDown, Mail, Shield, Lock } from 'lucide-react';
import { Course, Lecturer, CourseLecturer, Category, ScheduledClass, DayOfWeek, TOTAL_SLOTS, UnavailableTime, SLOTS_PER_SKS } from '../types';
import { checkConflicts, getSlotLabel } from '../utils/scheduleUtils';
import { COLOR_PALETTE } from '../constants';
import * as XLSX from 'xlsx';

interface DataManagerProps {
  isOpen: boolean;
  onClose: () => void;
  courses: Course[];
  lecturers: Lecturer[];
  categories: Category[]; 
  schedule: ScheduledClass[];
  
  onAddCourse: (c: Course | Course[]) => void;
  onUpdateCourse: (c: Course) => void;
  onDeleteCourse: (id: string) => void;
  onAddLecturer: (l: Lecturer | Lecturer[]) => void; 
  onUpdateLecturer: (l: Lecturer) => void;
  onDeleteLecturer: (id: string) => void;
  onAddCategory: (c: Category) => void; 
  onUpdateCategory: (c: Category) => void; 
  onDeleteCategory: (id: string) => void;
  
  editTarget?: { id: string, tab: 'course' | 'lecturer' | 'category', scheduleId?: string } | null;
  onManualSchedule: (courseId: string, day: DayOfWeek, slot: number, targetScheduleId?: string) => void;
  onUnsyncSchedule: (scheduleId: string) => void;
  isReadOnly?: boolean;
}

const INPUT_CLASS = "mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-500";
const LABEL_CLASS = "block text-xs font-medium text-slate-700";

const SearchableLecturerSelect = ({ 
    lecturers, 
    value, 
    onChange,
    disabled
}: { 
    lecturers: Lecturer[], 
    value: string, 
    onChange: (id: string) => void,
    disabled?: boolean
}) => {
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const filtered = lecturers.filter(l => l.name.toLowerCase().includes(search.toLowerCase()));
    const selected = lecturers.find(l => l.id === value);

    if (disabled) {
        return (
            <div className="w-full border rounded-md px-3 py-2 text-sm bg-slate-100 text-slate-500 border-slate-300">
                {selected ? selected.name : '-- Pilih Dosen --'}
            </div>
        );
    }

    return (
        <div className="relative" ref={wrapperRef}>
            <div 
                className={`w-full border rounded-md px-3 py-2 text-sm flex items-center justify-between cursor-pointer ${open ? 'border-indigo-500 ring-1 ring-indigo-500' : 'border-slate-300'}`}
                onClick={() => setOpen(!open)}
            >
                <span className={selected ? 'text-slate-900' : 'text-slate-400'}>
                    {selected ? selected.name : '-- Pilih Dosen --'}
                </span>
                <ChevronDown size={14} className="text-slate-400"/>
            </div>
            {open && (
                <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg max-h-60 overflow-y-auto">
                    <div className="p-2 border-b border-slate-100 sticky top-0 bg-white">
                        <input 
                            autoFocus
                            className="w-full text-xs p-1 border border-slate-200 rounded outline-none focus:border-indigo-500"
                            placeholder="Cari nama..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    {filtered.map(l => (
                        <div 
                            key={l.id} 
                            className={`px-3 py-2 text-sm hover:bg-indigo-50 cursor-pointer ${value === l.id ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-slate-700'}`}
                            onClick={() => { onChange(l.id); setOpen(false); setSearch(''); }}
                        >
                            {l.name}
                        </div>
                    ))}
                    {filtered.length === 0 && <div className="px-3 py-2 text-xs text-slate-400 text-center">Tidak ditemukan</div>}
                </div>
            )}
        </div>
    )
};

export const DataManager: React.FC<DataManagerProps> = ({
  isOpen, onClose, courses, lecturers, categories, schedule,
  onAddCourse, onUpdateCourse, onDeleteCourse,
  onAddLecturer, onUpdateLecturer, onDeleteLecturer,
  onAddCategory, onUpdateCategory, onDeleteCategory,
  editTarget,
  onManualSchedule,
  onUnsyncSchedule,
  isReadOnly = false
}) => {
  const [activeTab, setActiveTab] = useState<'course' | 'lecturer' | 'category'>('course');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  
  const [courseSearchQuery, setCourseSearchQuery] = useState('');
  const [lecturerSearchQuery, setLecturerSearchQuery] = useState('');

  // Course Form
  const [courseForm, setCourseForm] = useState({
    code: '', name: '', sks: 2, lecturers: [] as CourseLecturer[], semester: 1, categoryId: '',
    day: '' as DayOfWeek | '', 
    startSlot: -1 as number
  });
  const [numClasses, setNumClasses] = useState<number>(1);

  // Lecturer Form
  const [lecturerForm, setLecturerForm] = useState({
      name: '', email: '', maxSks: 12, unavailableTimes: [] as UnavailableTime[],
      expertiseIds: [] as string[], description: '', scheme: ''
  });

  // Category Form
  const [categoryForm, setCategoryForm] = useState({ name: '', color: COLOR_PALETTE[0].class });

  const [conflictState, setConflictState] = useState<{
      isOpen: boolean; message: string; pendingCourseData?: Course;
      pendingScheduleData?: { day: DayOfWeek, slot: number };
      pendingSksConfirm?: boolean; pendingCopies?: Course[]; 
  }>({ isOpen: false, message: '' });

  const timeOptions = Array.from({ length: TOTAL_SLOTS }).map((_, i) => {
      if (i % 3 === 0 || i === TOTAL_SLOTS - 1) return { value: i, label: getSlotLabel(i) };
      return null;
  }).filter(Boolean);

  const filteredCourses = courses.filter(c => 
     c.name.toLowerCase().includes(courseSearchQuery.toLowerCase()) || 
     c.code.toLowerCase().includes(courseSearchQuery.toLowerCase())
  );

  const filteredLecturers = lecturers.filter(l => 
     l.name.toLowerCase().includes(lecturerSearchQuery.toLowerCase())
  );

  const uniqueSubjects = new Set(courses.map(c => `${c.code.trim().toUpperCase()}-${c.categoryId || 'uncategorized'}`)).size;
  const totalClasses = courses.length;
  const totalLecturers = lecturers.length;

  useEffect(() => {
    if (isOpen && editTarget) {
        if (['course', 'lecturer', 'category'].includes(editTarget.tab)) {
            setActiveTab(editTarget.tab as any);
             if (editTarget.tab === 'course') {
                const course = courses.find(c => c.id === editTarget.id);
                if (course) {
                    let existingSchedule = editTarget.scheduleId ? schedule.find(s => s.id === editTarget.scheduleId) : schedule.find(s => s.courseId === course.id);
                    setCourseForm({
                        code: course.code, name: course.name, sks: course.sks, lecturers: course.lecturers, semester: course.semester,
                        categoryId: course.categoryId || '', day: existingSchedule ? existingSchedule.day : '', startSlot: existingSchedule ? existingSchedule.startSlot : -1 
                    });
                    setEditingId(course.id);
                    setEditingScheduleId(editTarget.scheduleId || null);
                    setNumClasses(1);
                }
            } else if (editTarget.tab === 'lecturer') {
                const lecturer = lecturers.find(l => l.id === editTarget.id);
                if (lecturer) {
                    setLecturerForm({ 
                        name: lecturer.name, email: lecturer.email || '', maxSks: lecturer.maxSks,
                        unavailableTimes: lecturer.unavailableTimes || [], expertiseIds: lecturer.expertiseIds || [], description: lecturer.description || '', scheme: lecturer.scheme || ''
                    });
                    setEditingId(lecturer.id);
                }
            } else if (editTarget.tab === 'category') {
                const category = categories.find(c => c.id === editTarget.id);
                if (category) {
                    setCategoryForm({ name: category.name, color: category.color });
                    setEditingId(category.id);
                }
            }
        }
    }
  }, [isOpen, editTarget, courses, lecturers, categories, schedule]);

  if (!isOpen) return null;

  const resetForms = () => {
    setCourseForm({ code: '', name: '', sks: 2, lecturers: [], semester: 1, categoryId: '', day: '', startSlot: -1 });
    setNumClasses(1);
    setLecturerForm({ name: '', email: '', maxSks: 12, unavailableTimes: [], expertiseIds: [], description: '', scheme: '' });
    setCategoryForm({ name: '', color: COLOR_PALETTE[0].class });
    setEditingId(null);
    setEditingScheduleId(null);
    setConflictState({ isOpen: false, message: '' });
  };

  const handleTabChange = (tab: 'course' | 'lecturer' | 'category') => {
    setActiveTab(tab);
    resetForms();
    setCourseSearchQuery('');
    setLecturerSearchQuery('');
  };

  // --- HANDLERS ---
  const handleCourseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!courseForm.code || !courseForm.name) return;

    if (editingId) {
       const updated: Course = {
           id: editingId, code: courseForm.code, name: courseForm.name, sks: Number(courseForm.sks),
           semester: Number(courseForm.semester), categoryId: courseForm.categoryId, lecturers: courseForm.lecturers,
           color: courses.find(c => c.id === editingId)?.color || COLOR_PALETTE[0].class
       };
       onUpdateCourse(updated);
       
       if (courseForm.day && courseForm.startSlot >= 0 && editingScheduleId) {
           onManualSchedule(updated.id, courseForm.day as DayOfWeek, courseForm.startSlot, editingScheduleId);
       }
    } else {
       const newCourses: Course[] = [];
       for(let i=0; i<numClasses; i++) {
           newCourses.push({
               id: `C-${Date.now()}-${i}`,
               code: numClasses > 1 ? `${courseForm.code}-${String.fromCharCode(65+i)}` : courseForm.code,
               name: courseForm.name, sks: Number(courseForm.sks), semester: Number(courseForm.semester),
               categoryId: courseForm.categoryId, lecturers: courseForm.lecturers,
               color: COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)].class
           });
       }
       onAddCourse(newCourses);
    }
    resetForms();
  };

  const handleLecturerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!lecturerForm.name) return;
    const data: Lecturer = {
        id: editingId || `L-${Date.now()}`,
        name: lecturerForm.name,
        email: lecturerForm.email,
        maxSks: Number(lecturerForm.maxSks),
        unavailableTimes: lecturerForm.unavailableTimes,
        expertiseIds: lecturerForm.expertiseIds,
        description: lecturerForm.description,
        scheme: lecturerForm.scheme
    };
    if (editingId) onUpdateLecturer(data); else onAddLecturer(data);
    resetForms();
  };

  const handleCategorySubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (isReadOnly) return;
      if (!categoryForm.name) return;
      if (editingId) {
          onUpdateCategory({ id: editingId, name: categoryForm.name, color: categoryForm.color });
      } else {
          onAddCategory({ id: `CAT-${Date.now()}`, name: categoryForm.name, color: categoryForm.color });
      }
      resetForms();
  };

  // Helper Inputs
  const addLecturerToCourse = () => {
    if (isReadOnly) return;
    setCourseForm({...courseForm, lecturers: [...courseForm.lecturers, { lecturerId: '', sksLoad: 0 }]});
  };
  const updateCourseLecturer = (idx: number, field: keyof CourseLecturer, value: any) => {
    if (isReadOnly) return;
    const updated = [...courseForm.lecturers];
    updated[idx] = { ...updated[idx], [field]: value };
    setCourseForm({...courseForm, lecturers: updated});
  };
  const removeCourseLecturer = (idx: number) => {
    if (isReadOnly) return;
    setCourseForm({...courseForm, lecturers: courseForm.lecturers.filter((_, i) => i !== idx)});
  };
  const addUnavailableTime = () => {
      if (isReadOnly) return;
      setLecturerForm({...lecturerForm, unavailableTimes: [...lecturerForm.unavailableTimes, { day: DayOfWeek.SENIN, startSlot: 0, endSlot: 10 }]});
  };
  const updateUnavailableTime = (idx: number, field: keyof UnavailableTime, value: any) => {
      if (isReadOnly) return;
      const updated = [...lecturerForm.unavailableTimes];
      updated[idx] = { ...updated[idx], [field]: value };
      setLecturerForm({...lecturerForm, unavailableTimes: updated});
  };
  const removeUnavailableTime = (idx: number) => {
      if (isReadOnly) return;
      setLecturerForm({...lecturerForm, unavailableTimes: lecturerForm.unavailableTimes.filter((_, i) => i !== idx)});
  };

  const handleEditInternal = (id: string, tab: 'course' | 'lecturer' | 'category') => {
     if (tab === 'course') {
        const course = courses.find(c => c.id === id);
        if (course) {
             const existing = schedule.find(s => s.courseId === course.id);
             setCourseForm({
                 code: course.code, name: course.name, sks: course.sks, lecturers: course.lecturers, semester: course.semester, categoryId: course.categoryId || '',
                 day: existing ? existing.day : '', startSlot: existing ? existing.startSlot : -1
             });
             setEditingId(course.id);
             setEditingScheduleId(null);
             setNumClasses(1);
        }
     } else if (tab === 'lecturer') {
         const l = lecturers.find(x => x.id === id);
         if (l) {
            setLecturerForm({
                name: l.name, email: l.email || '', maxSks: l.maxSks, unavailableTimes: l.unavailableTimes || [],
                expertiseIds: l.expertiseIds || [], description: l.description || '', scheme: l.scheme || ''
            });
            setEditingId(l.id);
         }
     } else if (tab === 'category') {
         const c = categories.find(x => x.id === id);
         if (c) {
             setCategoryForm({ name: c.name, color: c.color });
             setEditingId(c.id);
         }
     }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-6xl bg-white rounded-xl shadow-2xl overflow-hidden flex flex-col h-[90vh] relative">
        
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
          <div>
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  Manajemen Data
                  {isReadOnly && <span className="text-rose-600 bg-rose-50 px-2 py-0.5 rounded text-xs border border-rose-200 flex items-center gap-1"><Lock size={12}/> TERKUNCI</span>}
              </h2>
              <div className="flex gap-3 mt-1 text-xs text-slate-500">
                  <span className="flex items-center gap-1.5 bg-white border border-slate-200 px-2 py-0.5 rounded shadow-sm"><BookOpen size={12} className="text-indigo-500" /> <strong>{uniqueSubjects}</strong> Mata Kuliah</span>
                  <span className="flex items-center gap-1.5 bg-white border border-slate-200 px-2 py-0.5 rounded shadow-sm"><Layers size={12} className="text-orange-500" /> <strong>{totalClasses}</strong> Kelas</span>
                  <span className="flex items-center gap-1.5 bg-white border border-slate-200 px-2 py-0.5 rounded shadow-sm"><User size={12} className="text-emerald-500" /> <strong>{totalLecturers}</strong> Dosen</span>
              </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors"><X size={20} /></button>
        </div>

        <div className="flex border-b border-slate-200 shrink-0 bg-white">
          <button onClick={() => handleTabChange('course')} className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 transition-colors ${activeTab === 'course' ? 'border-indigo-600 text-indigo-600 bg-indigo-50/50' : 'border-transparent text-slate-500 hover:text-slate-700'}`}><BookOpen size={16} /> Mata Kuliah</button>
          <button onClick={() => handleTabChange('lecturer')} className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 transition-colors ${activeTab === 'lecturer' ? 'border-indigo-600 text-indigo-600 bg-indigo-50/50' : 'border-transparent text-slate-500 hover:text-slate-700'}`}><User size={16} /> Dosen</button>
          <button onClick={() => handleTabChange('category')} className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 transition-colors ${activeTab === 'category' ? 'border-indigo-600 text-indigo-600 bg-indigo-50/50' : 'border-transparent text-slate-500 hover:text-slate-700'}`}><Tag size={16} /> Kategori</button>
        </div>

        <div className="flex-1 overflow-hidden relative bg-slate-50 min-h-0">
          
          {activeTab === 'course' && (
             <div className="flex h-full min-h-0">
               {/* Fixed Form Section (Left) */}
               <div className="w-[400px] shrink-0 border-r border-slate-200 bg-slate-50 overflow-y-auto custom-scrollbar z-10 p-6 h-full">
                  {!editingId && !isReadOnly && (
                      <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 flex items-center justify-between mb-4">
                          <div className="flex items-center gap-2 text-indigo-800 text-sm"><Upload size={18} /><span className="font-semibold">Import Excel</span></div>
                          <div><input type="file" className="hidden" /><button className="text-xs bg-white text-indigo-600 border border-indigo-300 px-3 py-1.5 rounded hover:bg-indigo-50 font-medium">Pilih File</button></div>
                      </div>
                  )}
                   {isReadOnly && (
                       <div className="bg-rose-50 border border-rose-200 p-3 rounded-lg text-xs text-rose-700 mb-4 flex items-center gap-2">
                           <Lock size={14}/> Jadwal ini dikunci. Mode hanya baca.
                       </div>
                   )}
                   <form onSubmit={handleCourseSubmit} className="bg-white p-4 rounded-lg border border-slate-200 space-y-4 shadow-sm">
                     <h3 className="font-semibold text-slate-700 text-sm flex items-center gap-2">{editingId ? <Pencil size={16}/> : <Plus size={16}/>} {editingId ? 'Edit Mata Kuliah' : 'Tambah Mata Kuliah'}</h3>
                      <div className="grid grid-cols-2 gap-4">
                        <div><label className={LABEL_CLASS}>Kode MK</label><input type="text" value={courseForm.code} onChange={e => setCourseForm({...courseForm, code: e.target.value})} className={INPUT_CLASS} required placeholder="IF-101" disabled={isReadOnly}/></div>
                        <div><label className={LABEL_CLASS}>Nama MK</label><input type="text" value={courseForm.name} onChange={e => setCourseForm({...courseForm, name: e.target.value})} className={INPUT_CLASS} required placeholder="Algoritma" disabled={isReadOnly}/></div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div><label className={LABEL_CLASS}>SKS</label><input type="number" value={courseForm.sks} onChange={e => setCourseForm({...courseForm, sks: Number(e.target.value)})} className={INPUT_CLASS} min={1} required disabled={isReadOnly}/></div>
                        <div><label className={LABEL_CLASS}>Semester</label><input type="number" value={courseForm.semester} onChange={e => setCourseForm({...courseForm, semester: Number(e.target.value)})} className={INPUT_CLASS} min={1} required disabled={isReadOnly}/></div>
                      </div>
                      <div><label className={LABEL_CLASS}>Kategori/Prodi</label><select value={courseForm.categoryId} onChange={e => setCourseForm({...courseForm, categoryId: e.target.value})} className={INPUT_CLASS} disabled={isReadOnly}><option value="">-- Pilih Kategori --</option>{categories.map(c => (<option key={c.id} value={c.id}>{c.name}</option>))}</select></div>
                      
                      {/* Lecturer Assignment */}
                      <div>
                          <div className="flex justify-between items-center mb-1"><label className={LABEL_CLASS}>Dosen Pengampu</label>{!isReadOnly && <button type="button" onClick={addLecturerToCourse} className="text-xs text-indigo-600 hover:underline">+ Tambah Dosen</button>}</div>
                          <div className="space-y-2">
                              {courseForm.lecturers.map((cl, idx) => (
                                  <div key={idx} className="flex gap-2 items-center">
                                      <div className="flex-1"><SearchableLecturerSelect lecturers={lecturers} value={cl.lecturerId} onChange={(id) => updateCourseLecturer(idx, 'lecturerId', id)} disabled={isReadOnly} /></div>
                                      <input type="number" value={cl.sksLoad} onChange={(e) => updateCourseLecturer(idx, 'sksLoad', Number(e.target.value))} className="w-16 text-sm border rounded px-2 py-2 disabled:bg-slate-100" placeholder="SKS" disabled={isReadOnly} />
                                      {!isReadOnly && <button type="button" onClick={() => removeCourseLecturer(idx)} className="text-rose-500 hover:text-rose-700"><Trash2 size={16}/></button>}
                                  </div>
                              ))}
                          </div>
                      </div>

                      {!editingId && !isReadOnly && (<div><label className={LABEL_CLASS}>Jml Kelas Paralel</label><input type="number" value={numClasses} onChange={e => setNumClasses(Number(e.target.value))} className={INPUT_CLASS} min={1} max={10} /><p className="text-[10px] text-slate-500 mt-1">Otomatis buat duplikat: -A, -B...</p></div>)}

                      <div className="flex gap-2 mt-4">
                       {editingId && (<button type="button" onClick={resetForms} className="flex-1 bg-white border border-slate-300 text-slate-700 py-2 rounded-lg font-medium">Batal</button>)}
                       {!isReadOnly && <button type="submit" className={`flex-1 text-white py-2 rounded-lg font-medium ${editingId ? 'bg-emerald-600' : 'bg-indigo-600'}`}>{editingId ? 'Simpan' : 'Tambah'}</button>}
                    </div>
                   </form>
               </div>

               {/* Scrollable List Section (Right) */}
               <div className="flex-1 p-6 overflow-y-auto custom-scrollbar bg-white h-full">
                   <div className="sticky top-0 bg-white z-10 pb-4">
                      <div className="relative"><div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400"><Search size={16} /></div><input type="text" placeholder="Cari Mata Kuliah..." value={courseSearchQuery} onChange={(e) => setCourseSearchQuery(e.target.value)} className="block w-full rounded-md border border-slate-300 pl-10 pr-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500" /></div>
                   </div>
                   <div className="grid grid-cols-1 gap-3">
                      {filteredCourses.map(c => (
                          <div key={c.id} className="bg-white border border-slate-200 rounded-lg p-3 flex justify-between items-center hover:shadow-sm transition-shadow group">
                              <div>
                                  <div className="font-bold text-slate-800 text-sm">{c.code} - {c.name}</div>
                                  <div className="text-xs text-slate-500 mt-0.5">{c.sks} SKS • Sem {c.semester} • {categories.find(cat => cat.id === c.categoryId)?.name || 'Tanpa Kategori'}</div>
                              </div>
                              <div className="flex gap-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                  <button onClick={() => { handleEditInternal(c.id, 'course'); }} className="text-indigo-600 hover:bg-indigo-50 p-2 rounded-lg transition-colors" title="Lihat/Edit"><Pencil size={16}/></button>
                                  {!isReadOnly && <button onClick={() => onDeleteCourse(c.id)} className="text-rose-600 hover:bg-rose-50 p-2 rounded-lg transition-colors" title="Hapus"><Trash2 size={16}/></button>}
                              </div>
                          </div>
                      ))}
                      {filteredCourses.length === 0 && <div className="text-center text-slate-500 text-sm py-10 bg-slate-50 rounded-lg border border-dashed border-slate-200">Tidak ada data ditemukan.</div>}
                   </div>
               </div>
             </div>
          )}
          
          {activeTab === 'lecturer' && (
             <div className="flex h-full min-h-0">
                {/* Fixed Form Section (Left) */}
                <div className="w-[400px] shrink-0 border-r border-slate-200 bg-slate-50 overflow-y-auto custom-scrollbar z-10 p-6 h-full">
                    <form onSubmit={handleLecturerSubmit} className="bg-white p-4 rounded-lg border border-slate-200 space-y-4 shadow-sm">
                        <h3 className="font-semibold text-slate-700 text-sm flex items-center gap-2">{editingId ? <Pencil size={16}/> : <Plus size={16}/>} {editingId ? 'Edit Dosen' : 'Tambah Dosen'}</h3>
                        <div><label className={LABEL_CLASS}>Nama Lengkap & Gelar</label><input type="text" value={lecturerForm.name} onChange={e => setLecturerForm({...lecturerForm, name: e.target.value})} className={INPUT_CLASS} required disabled={isReadOnly} /></div>
                        <div><label className={LABEL_CLASS}>Email (Notifikasi)</label><input type="email" value={lecturerForm.email} onChange={e => setLecturerForm({...lecturerForm, email: e.target.value})} className={INPUT_CLASS} disabled={isReadOnly}/></div>
                        <div><label className={LABEL_CLASS}>Batas Maksimal SKS</label><input type="number" value={lecturerForm.maxSks} onChange={e => setLecturerForm({...lecturerForm, maxSks: Number(e.target.value)})} className={INPUT_CLASS} disabled={isReadOnly}/></div>
                        
                        <div>
                            <div className="flex justify-between items-center mb-1"><label className={LABEL_CLASS}>Waktu Unavailable</label>{!isReadOnly && <button type="button" onClick={addUnavailableTime} className="text-xs text-rose-600 hover:underline font-medium">+ Blokir Waktu</button>}</div>
                            <div className="space-y-2">
                                {lecturerForm.unavailableTimes.map((ut, idx) => (
                                    <div key={idx} className="flex gap-2 items-center bg-slate-50 p-2 border border-slate-200 rounded text-xs">
                                        <select value={ut.day} onChange={(e) => updateUnavailableTime(idx, 'day', e.target.value)} className="border-slate-300 rounded p-1 disabled:bg-slate-100" disabled={isReadOnly}><option value="">Hari</option>{Object.values(DayOfWeek).map(d => <option key={d} value={d}>{d}</option>)}</select>
                                        <input type="number" className="w-10 border-slate-300 rounded p-1 text-center disabled:bg-slate-100" value={ut.startSlot} onChange={(e) => updateUnavailableTime(idx, 'startSlot', Number(e.target.value))} placeholder="0" disabled={isReadOnly} />
                                        <span>-</span>
                                        <input type="number" className="w-10 border-slate-300 rounded p-1 text-center disabled:bg-slate-100" value={ut.endSlot} onChange={(e) => updateUnavailableTime(idx, 'endSlot', Number(e.target.value))} placeholder="10" disabled={isReadOnly} />
                                        {!isReadOnly && <button type="button" onClick={() => removeUnavailableTime(idx)} className="text-rose-500 hover:text-rose-700 ml-auto"><Trash2 size={14}/></button>}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="flex gap-2 mt-4">
                            {editingId && (<button type="button" onClick={resetForms} className="flex-1 bg-white border border-slate-300 text-slate-700 py-2 rounded-lg font-medium">Batal</button>)}
                            {!isReadOnly && <button type="submit" className={`flex-1 text-white py-2 rounded-lg font-medium ${editingId ? 'bg-emerald-600' : 'bg-indigo-600'}`}>{editingId ? 'Simpan' : 'Tambah'}</button>}
                        </div>
                    </form>
                </div>

                {/* Scrollable List Section (Right) */}
                <div className="flex-1 p-6 overflow-y-auto custom-scrollbar bg-white h-full">
                    <div className="sticky top-0 bg-white z-10 pb-4">
                         <div className="relative"><div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400"><Search size={16} /></div><input type="text" placeholder="Cari Dosen..." value={lecturerSearchQuery} onChange={(e) => setLecturerSearchQuery(e.target.value)} className="block w-full rounded-md border border-slate-300 pl-10 pr-3 py-2 text-sm focus:border-indigo-500 focus:ring-indigo-500" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {filteredLecturers.map(l => (
                            <div key={l.id} className="bg-white border border-slate-200 rounded-lg p-3 flex justify-between items-start hover:shadow-sm transition-shadow group">
                                <div>
                                    <div className="font-bold text-slate-800 text-sm">{l.name}</div>
                                    <div className="text-xs text-slate-500 mt-1 flex flex-col gap-0.5">
                                        <span>Email: {l.email || '-'}</span>
                                        <span>Max Load: {l.maxSks} SKS</span>
                                        <span className={l.unavailableTimes && l.unavailableTimes.length > 0 ? 'text-rose-600 font-medium' : ''}>
                                            {l.unavailableTimes && l.unavailableTimes.length > 0 ? `${l.unavailableTimes.length} Waktu Diblokir` : 'Selalu Bersedia'}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                    <button onClick={() => { handleEditInternal(l.id, 'lecturer'); }} className="text-indigo-600 hover:bg-indigo-50 p-1.5 rounded-lg" title="Edit"><Pencil size={16}/></button>
                                    {!isReadOnly && <button onClick={() => onDeleteLecturer(l.id)} className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg" title="Hapus"><Trash2 size={16}/></button>}
                                </div>
                            </div>
                        ))}
                    </div>
                 </div>
             </div>
          )}

          {activeTab === 'category' && (
             <div className="flex h-full min-h-0">
                {/* Fixed Form Section (Left) */}
                <div className="w-[400px] shrink-0 border-r border-slate-200 bg-slate-50 overflow-y-auto custom-scrollbar z-10 p-6 h-full">
                    <form onSubmit={handleCategorySubmit} className="bg-white p-4 rounded-lg border border-slate-200 space-y-4 shadow-sm">
                         <h3 className="font-semibold text-slate-700 text-sm flex items-center gap-2">{editingId ? <Pencil size={16}/> : <Plus size={16}/>} {editingId ? 'Edit Kategori' : 'Tambah Kategori'}</h3>
                         <div><label className={LABEL_CLASS}>Nama Kategori / Prodi</label><input type="text" value={categoryForm.name} onChange={e => setCategoryForm({...categoryForm, name: e.target.value})} className={INPUT_CLASS} required disabled={isReadOnly}/></div>
                         <div><label className={LABEL_CLASS}>Warna Label</label><div className="grid grid-cols-5 gap-2 mt-2">{COLOR_PALETTE.map((c, i) => (<div key={i} onClick={() => !isReadOnly && setCategoryForm({...categoryForm, color: c.class})} className={`h-8 rounded-md cursor-pointer border-2 shadow-sm transition-transform ${c.class} ${categoryForm.color === c.class ? 'border-slate-600 scale-105' : 'border-transparent'} ${isReadOnly ? 'cursor-not-allowed opacity-70' : 'hover:scale-105'}`}></div>))}</div></div>
                         <div className="flex gap-2 mt-4">{editingId && (<button type="button" onClick={resetForms} className="flex-1 bg-white border border-slate-300 text-slate-700 py-2 rounded-lg font-medium">Batal</button>)}{!isReadOnly && <button type="submit" className={`flex-1 text-white py-2 rounded-lg font-medium ${editingId ? 'bg-emerald-600' : 'bg-indigo-600'}`}>{editingId ? 'Simpan' : 'Tambah'}</button>}</div>
                    </form>
                </div>
                
                {/* Scrollable List Section (Right) */}
                <div className="flex-1 p-6 overflow-y-auto custom-scrollbar bg-white h-full">
                    <div className="space-y-3">
                        {categories.map(c => (
                            <div key={c.id} className={`border rounded-lg p-3 flex justify-between items-center ${c.color} transition-all hover:shadow-sm`}>
                                <div className="font-bold text-slate-800 text-sm pl-2">{c.name}</div>
                                <div className="flex gap-2">
                                    <button onClick={() => { handleEditInternal(c.id, 'category'); }} className="text-slate-600 hover:text-indigo-600 hover:bg-white/50 p-2 rounded-lg transition-colors"><Pencil size={16}/></button>
                                    {!isReadOnly && <button onClick={() => onDeleteCategory(c.id)} className="text-slate-600 hover:text-rose-600 hover:bg-white/50 p-2 rounded-lg transition-colors"><Trash2 size={16}/></button>}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
             </div>
          )}

        </div>
      </div>
    </div>
  );
};
