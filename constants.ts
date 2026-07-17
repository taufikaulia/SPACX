
import { Course, Lecturer, Category, User } from './types';

// --- INITIAL DATA STATE ---

export const INIT_USERS: User[] = [
  { id: 'admin-01', username: 'admin', password: '123', name: 'Administrator', role: 'admin' },
  { id: 'user-01', username: 'user', password: '123', name: 'User Reguler', role: 'regular' }
];

export const CATEGORIES: Category[] = [
  { id: 'cat-01', name: 'Teknik Informatika', color: 'bg-blue-100 border-blue-300' },
  { id: 'cat-02', name: 'Sistem Informasi', color: 'bg-green-100 border-green-300' },
];

export const LECTURERS: Lecturer[] = [];

export const COURSES: Course[] = [];

export const COLOR_PALETTE = [
  { name: 'Red', class: 'bg-red-100 border-red-300' },
  { name: 'Orange', class: 'bg-orange-100 border-orange-300' },
  { name: 'Amber', class: 'bg-amber-100 border-amber-300' },
  { name: 'Green', class: 'bg-green-100 border-green-300' },
  { name: 'Emerald', class: 'bg-emerald-100 border-emerald-300' },
  { name: 'Teal', class: 'bg-teal-100 border-teal-300' },
  { name: 'Cyan', class: 'bg-cyan-100 border-cyan-300' },
  { name: 'Sky', class: 'bg-sky-100 border-sky-300' },
  { name: 'Blue', class: 'bg-blue-100 border-blue-300' },
  { name: 'Indigo', class: 'bg-indigo-100 border-indigo-300' },
  { name: 'Violet', class: 'bg-violet-100 border-violet-300' },
  { name: 'Purple', class: 'bg-purple-100 border-purple-300' },
  { name: 'Fuchsia', class: 'bg-fuchsia-100 border-fuchsia-300' },
  { name: 'Pink', class: 'bg-pink-100 border-pink-300' },
  { name: 'Rose', class: 'bg-rose-100 border-rose-300' },
];
