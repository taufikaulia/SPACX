
export enum DayOfWeek {
  SENIN = 'Senin',
  SELASA = 'Selasa',
  RABU = 'Rabu',
  KAMIS = 'Kamis',
  JUMAT = 'Jumat',
}

export type UserRole = 'admin' | 'regular';

export interface User {
  id: string;
  username: string;
  password: string; // In real app, this should be hashed. Stored plain for this demo/local app structure.
  name: string;
  role: UserRole;
}

export interface UnavailableTime {
  day: DayOfWeek;
  startSlot: number;
  endSlot: number;
}

export interface CourseLecturer {
  lecturerId: string;
  sksLoad: number;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  sks: number;
  semester: number;
  categoryId: string;
  lecturers: CourseLecturer[];
  color: string;
}

export interface Lecturer {
  id: string;
  name: string;
  email?: string;
  maxSks: number;
  unavailableTimes?: UnavailableTime[];
  expertiseIds?: string[];
  description?: string;
  scheme?: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
}

export interface ScheduledClass {
  id: string;
  courseId: string;
  day: DayOfWeek;
  startSlot: number;
  durationSks: number;
  googleEventId?: string;
}

export interface AcademicSchedule {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  isLocked?: boolean;
}

export interface ValidationResult {
  isValid: boolean;
  message?: string;
  type?: 'error' | 'warning';
}

export interface AutoScheduleResult {
  schedule: ScheduledClass[];
  report: string[];
  successCount: number;
  failCount: number;
}

// Global Constants used across the app
export const START_HOUR = 7;
export const SLOT_DURATION_MINUTES = 10;
export const MINUTES_PER_SKS = 50;
// Assuming 50 mins per SKS and 10 mins per slot -> 5 slots per SKS
export const SLOTS_PER_SKS = MINUTES_PER_SKS / SLOT_DURATION_MINUTES; 
export const TOTAL_SLOTS = 100; // Covers enough time from START_HOUR
