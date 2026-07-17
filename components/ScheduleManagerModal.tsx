
import React, { useState } from 'react';
import { X, Calendar, Plus, Trash2, Check, ExternalLink, Clock, Pencil, Save, Copy, Lock, Unlock } from 'lucide-react';
import { AcademicSchedule, UserRole } from '../types';

interface ScheduleManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  schedules: AcademicSchedule[];
  activeScheduleId: string;
  onSwitch: (id: string) => void;
  onCreate: (name: string) => void;
  onUpdate: (id: string, newName: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onToggleLock: (id: string) => void;
  userRole: UserRole;
}

export const ScheduleManagerModal: React.FC<ScheduleManagerModalProps> = ({
  isOpen, onClose, schedules, activeScheduleId, onSwitch, onCreate, onUpdate, onDelete, onDuplicate, onToggleLock, userRole
}) => {
  const [newScheduleName, setNewScheduleName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  if (!isOpen) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newScheduleName.trim()) return;
    onCreate(newScheduleName);
    setNewScheduleName('');
  };

  const startEdit = (sch: AcademicSchedule) => {
      setEditingId(sch.id);
      setEditName(sch.name);
  };

  const cancelEdit = () => {
      setEditingId(null);
      setEditName('');
  };

  const saveEdit = (id: string) => {
      if (editName.trim()) {
          onUpdate(id, editName);
      }
      setEditingId(null);
      setEditName('');
  };

  const formatDate = (ts: number) => {
    return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-white rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
        
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
          <div className="flex items-center gap-3">
             <div className="bg-indigo-600 p-2 rounded-lg text-white">
                <Calendar size={20} />
             </div>
             <div>
                <h2 className="text-lg font-bold text-slate-800">Daftar Jadwal Akademik</h2>
                <p className="text-xs text-slate-500">Kelola jadwal semester ganjil/genap.</p>
             </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
            
            {/* Create New */}
            <form onSubmit={handleCreate} className="mb-6 flex gap-2">
                <input 
                    type="text" 
                    value={newScheduleName}
                    onChange={(e) => setNewScheduleName(e.target.value)}
                    placeholder="Nama Jadwal Baru (Cth: Ganjil 2026/2027)"
                    className="flex-1 text-sm border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 outline-none"
                    autoFocus={!editingId}
                />
                <button 
                    type="submit" 
                    disabled={!newScheduleName.trim()}
                    className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                    <Plus size={16} /> Buat
                </button>
            </form>

            <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Jadwal Tersimpan</h3>
                {schedules.map(sch => {
                    const isActive = sch.id === activeScheduleId;
                    const isEditing = editingId === sch.id;

                    if (isEditing) {
                        return (
                            <div key={sch.id} className="p-4 rounded-xl border border-indigo-300 bg-indigo-50 shadow-sm flex items-center gap-2">
                                <input 
                                    type="text" 
                                    value={editName} 
                                    onChange={(e) => setEditName(e.target.value)}
                                    className="flex-1 text-sm border border-indigo-300 rounded px-2 py-1 outline-none focus:ring-1 focus:ring-indigo-500"
                                    autoFocus
                                />
                                <button onClick={() => saveEdit(sch.id)} className="text-emerald-600 p-1.5 hover:bg-emerald-100 rounded" title="Simpan"><Save size={16}/></button>
                                <button onClick={cancelEdit} className="text-slate-500 p-1.5 hover:bg-slate-200 rounded" title="Batal"><X size={16}/></button>
                            </div>
                        )
                    }

                    return (
                        <div 
                            key={sch.id} 
                            onClick={() => !isActive && onSwitch(sch.id)}
                            className={`group relative p-4 rounded-xl border transition-all ${isActive ? 'bg-indigo-50 border-indigo-500 shadow-sm ring-1 ring-indigo-500' : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-md cursor-pointer'}`}
                        >
                            <div className="flex justify-between items-start">
                                <div>
                                    <h4 className={`font-bold text-sm flex items-center gap-2 ${isActive ? 'text-indigo-900' : 'text-slate-800'}`}>
                                        {sch.isLocked && <Lock size={12} className="text-rose-500" />}
                                        {sch.name}
                                    </h4>
                                    <div className="flex items-center gap-3 mt-1 text-[10px] text-slate-500">
                                        <span className="flex items-center gap-1"><Clock size={10}/> Dibuat: {formatDate(sch.createdAt)}</span>
                                    </div>
                                </div>
                                {isActive && (
                                    <span className="bg-indigo-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                                        <Check size={10} /> Aktif
                                    </span>
                                )}
                            </div>

                            <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2 z-50">
                                {!isActive && (
                                    <button 
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onSwitch(sch.id); }}
                                        className="text-indigo-600 bg-indigo-50 p-2 rounded-lg hover:bg-indigo-100 text-xs font-bold flex items-center gap-1"
                                    >
                                        <ExternalLink size={14} /> Buka
                                    </button>
                                )}
                                
                                {userRole === 'admin' && (
                                    <button 
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggleLock(sch.id); }}
                                        className={`p-2 rounded-lg border ${sch.isLocked ? 'bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}
                                        title={sch.isLocked ? "Buka Kunci Jadwal" : "Kunci Jadwal"}
                                    >
                                        {sch.isLocked ? <Lock size={14} /> : <Unlock size={14} />}
                                    </button>
                                )}

                                <button 
                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); startEdit(sch); }}
                                    className="text-slate-600 bg-slate-50 p-2 rounded-lg hover:bg-slate-100 border border-slate-200"
                                    title="Edit Nama"
                                >
                                    <Pencil size={14} />
                                </button>
                                
                                <button 
                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDuplicate(sch.id); }}
                                    className="text-amber-600 bg-amber-50 p-2 rounded-lg hover:bg-amber-100 border border-amber-200"
                                    title="Duplikat Jadwal"
                                >
                                    <Copy size={14} />
                                </button>

                                {!isActive && (
                                    <button 
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete(sch.id); }}
                                        className="text-rose-600 bg-rose-50 p-2 rounded-lg hover:bg-rose-100"
                                        title="Hapus Jadwal"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
      </div>
    </div>
  );
};
