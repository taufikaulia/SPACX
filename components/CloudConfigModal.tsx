
import React, { useState, useEffect } from 'react';
import { Cloud, X, Check, Database, Lock, LogOut, AlertTriangle, WifiOff } from 'lucide-react';

interface CloudConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnect: (url: string, key: string) => Promise<boolean>;
  onDisconnect?: () => void;
  currentConfig: { url: string; key: string } | null;
  defaultConfig?: { url: string; key: string }; // NEW PROP
}

export const CloudConfigModal: React.FC<CloudConfigModalProps> = ({ 
  isOpen, onClose, onConnect, onDisconnect, currentConfig, defaultConfig 
}) => {
  const [url, setUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [status, setStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');

  useEffect(() => {
    if (isOpen) {
        if (currentConfig) {
            setUrl(currentConfig.url);
            setApiKey(currentConfig.key);
        } else if (defaultConfig) {
            // Pre-fill with defaults if available and offline
            setUrl(defaultConfig.url);
            setApiKey(defaultConfig.key);
        }
    }
  }, [isOpen, currentConfig, defaultConfig]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setStatus('testing');
      const success = await onConnect(url, apiKey);
      if (success) {
          setStatus('success');
          setTimeout(() => {
              onClose();
              setStatus('idle');
          }, 1000);
      } else {
          setStatus('error');
      }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="px-6 py-4 border-b border-indigo-100 flex justify-between items-center bg-indigo-50">
           <div className="flex items-center gap-2 text-indigo-800">
               <Database size={20} />
               <h2 className="font-bold">Koneksi Database Cloud</h2>
           </div>
           <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
               <X size={20} />
           </button>
        </div>
        
        <div className="p-6">
            {/* JIKA SUDAH TERHUBUNG (currentConfig ada) */}
            {currentConfig ? (
                 <div className="space-y-6">
                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 flex flex-col items-center text-center">
                        <div className="bg-emerald-100 p-3 rounded-full mb-3">
                            <Check size={32} className="text-emerald-600" />
                        </div>
                        <h3 className="text-lg font-bold text-emerald-800">Terhubung ke Supabase</h3>
                        <p className="text-xs text-emerald-700 mt-1 max-w-[250px] break-all opacity-80">
                            {currentConfig.url}
                        </p>
                        <div className="mt-4 text-xs font-medium text-emerald-600 bg-white px-3 py-1 rounded-full border border-emerald-100 shadow-sm">
                            Status: Online & Syncing
                        </div>
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-500">
                        <p>Aplikasi sedang menyinkronkan data secara otomatis ke cloud. Rekan tim Anda dapat melihat perubahan secara real-time (jika fitur real-time diaktifkan).</p>
                    </div>

                    <button 
                        onClick={() => {
                            if(onDisconnect) {
                                onDisconnect();
                                onClose();
                            }
                        }}
                        className="w-full py-3 rounded-lg font-bold text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 hover:border-rose-300 transition-all flex items-center justify-center gap-2"
                    >
                        <LogOut size={18} /> Putuskan Koneksi (Go Offline)
                    </button>
                    
                    <p className="text-[10px] text-center text-slate-400 mt-2">
                        Saat offline, data akan disimpan otomatis ke IndexedDB lokal browser Anda.
                    </p>
                 </div>
            ) : (
                /* JIKA BELUM TERHUBUNG (Form Input) */
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="bg-amber-50 border border-amber-100 p-3 rounded-lg flex gap-3 items-start mb-4">
                        <WifiOff size={18} className="text-amber-500 shrink-0 mt-0.5" />
                        <div className="text-xs text-amber-800">
                            <strong>Status: Offline (Local Mode)</strong><br/>
                            Data saat ini hanya tersimpan di IndexedDB browser ini. Hubungkan ke Supabase untuk backup & kolaborasi.
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Supabase Project URL</label>
                        <input 
                            type="text" 
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            placeholder="https://xyz.supabase.co"
                            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                            required
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Supabase Anon Key</label>
                        <div className="relative">
                            <input 
                                type="password" 
                                value={apiKey}
                                onChange={(e) => setApiKey(e.target.value)}
                                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI..."
                                className="w-full text-sm border border-slate-300 rounded-lg pl-3 pr-10 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                                required
                            />
                            <Lock size={14} className="absolute right-3 top-3 text-slate-400" />
                        </div>
                    </div>

                    {status === 'error' && (
                        <div className="text-xs text-rose-600 font-medium bg-rose-50 p-2 rounded border border-rose-100 flex items-center gap-2">
                            <AlertTriangle size={14} /> Gagal terhubung. Cek URL & Key Anda.
                        </div>
                    )}
                    {status === 'success' && (
                        <div className="text-xs text-emerald-600 font-medium bg-emerald-50 p-2 rounded flex items-center gap-2 border border-emerald-100">
                            <Check size={14} /> Terhubung! Sinkronisasi dimulai.
                        </div>
                    )}

                    <button 
                        type="submit" 
                        disabled={status === 'testing' || status === 'success'}
                        className={`w-full py-2.5 rounded-lg font-bold text-white transition-all shadow-md ${status === 'success' ? 'bg-emerald-500' : 'bg-indigo-600 hover:bg-indigo-700'}`}
                    >
                        {status === 'testing' ? 'Menghubungkan...' : status === 'success' ? 'Berhasil' : 'Hubungkan Cloud'}
                    </button>
                </form>
            )}
        </div>
      </div>
    </div>
  );
};
