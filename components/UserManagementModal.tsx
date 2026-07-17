
import React, { useState, useEffect } from 'react';
import { X, User, Pencil, Trash2, Plus, Shield } from 'lucide-react';
import { User as AppUser, UserRole } from '../types';

interface UserManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: AppUser[];
  onAddUser: (u: AppUser) => void;
  onUpdateUser: (u: AppUser) => void;
  onDeleteUser: (id: string) => void;
}

const INPUT_CLASS = "mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";
const LABEL_CLASS = "block text-xs font-medium text-slate-700";

export const UserManagementModal: React.FC<UserManagementModalProps> = ({
  isOpen, onClose, users, onAddUser, onUpdateUser, onDeleteUser
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [userForm, setUserForm] = useState({
      username: '', password: '', name: '', role: 'regular' as UserRole
  });

  // Moved definition before useEffect
  const resetForms = () => {
    setUserForm({ username: '', password: '', name: '', role: 'regular' });
    setEditingId(null);
  };

  useEffect(() => {
    if (!isOpen) {
        resetForms();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleUserSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (!userForm.username || !userForm.password || !userForm.name) return;

      if (editingId) {
          onUpdateUser({ 
              id: editingId, username: userForm.username, password: userForm.password, name: userForm.name, role: userForm.role 
          });
      } else {
          if (users.some(u => u.username === userForm.username)) {
              alert("Username sudah digunakan.");
              return;
          }
          onAddUser({ 
              id: `USR-${Date.now()}`, username: userForm.username, password: userForm.password, name: userForm.name, role: userForm.role 
          });
      }
      resetForms();
  };

  const handleEditClick = (u: AppUser) => {
      setUserForm({ name: u.name, username: u.username, password: u.password, role: u.role });
      setEditingId(u.id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl bg-white rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] relative">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div className="flex items-center gap-3">
              <div className="bg-indigo-600 p-2 rounded-lg text-white">
                <Shield size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">Manajemen Pengguna</h2>
                <p className="text-xs text-slate-500">Kelola akses dan role pengguna aplikasi.</p>
              </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors"><X size={20} /></button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
             <div className="space-y-6">
                {/* Form */}
                <form onSubmit={handleUserSubmit} className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-4">
                  <h3 className="font-semibold text-slate-700 text-sm flex items-center gap-2">{editingId ? <Pencil size={16}/> : <Plus size={16}/>} {editingId ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className={LABEL_CLASS}>Nama Lengkap</label><input type="text" value={userForm.name} onChange={e => setUserForm({...userForm, name: e.target.value})} className={INPUT_CLASS} required /></div>
                    <div><label className={LABEL_CLASS}>Role</label><select value={userForm.role} onChange={e => setUserForm({...userForm, role: e.target.value as UserRole})} className={INPUT_CLASS}><option value="regular">Regular (Edit Jadwal)</option><option value="admin">Admin (Full Access)</option></select></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className={LABEL_CLASS}>Username</label><input type="text" value={userForm.username} onChange={e => setUserForm({...userForm, username: e.target.value})} className={INPUT_CLASS} required /></div>
                    <div><label className={LABEL_CLASS}>Password</label><input type="password" value={userForm.password} onChange={e => setUserForm({...userForm, password: e.target.value})} className={INPUT_CLASS} placeholder={editingId ? "Isi untuk ubah password" : ""} required={!editingId} /></div>
                  </div>
                  <div className="flex gap-2 mt-4">{editingId && (<button type="button" onClick={resetForms} className="flex-1 bg-white border border-slate-300 text-slate-700 py-2 rounded-lg font-medium">Batal</button>)}<button type="submit" className={`flex-1 text-white py-2 rounded-lg font-medium ${editingId ? 'bg-emerald-600' : 'bg-indigo-600'}`}>{editingId ? 'Simpan Perubahan' : 'Tambah Pengguna'}</button></div>
                </form>

                {/* Table */}
                <div className="border rounded-lg overflow-hidden">
                    <table className="min-w-full divide-y divide-slate-200">
                        <thead className="bg-slate-50"><tr><th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Nama</th><th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Username</th><th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Role</th><th className="px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase">Aksi</th></tr></thead>
                        <tbody className="bg-white divide-y divide-slate-200">
                            {users.map(u => (
                                <tr key={u.id} className="hover:bg-slate-50">
                                    <td className="px-4 py-2 text-sm text-slate-900 font-medium">{u.name}</td>
                                    <td className="px-4 py-2 text-sm text-slate-600">{u.username}</td>
                                    <td className="px-4 py-2"><span className={`text-xs px-2 py-1 rounded border ${u.role === 'admin' ? 'bg-indigo-50 text-indigo-700 border-indigo-100' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>{u.role === 'admin' ? 'Administrator' : 'Regular'}</span></td>
                                    <td className="px-4 py-2 text-sm text-right space-x-2"><button onClick={() => handleEditClick(u)} className="text-indigo-600"><Pencil size={16} /></button><button onClick={() => onDeleteUser(u.id)} className="text-rose-600"><Trash2 size={16} /></button></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
             </div>
        </div>
      </div>
    </div>
  );
};
