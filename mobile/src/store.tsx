import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { addDays, diffDays, fromISO, isoFromToday, minutesToTime, nowTimeLabel, startOfToday, timeToMinutes, toISO, fmtShort, fmtWeekday } from './dates';
import { Pressable, View } from 'react-native';
import { Text } from './components/BrandText';
import { useToast } from './feedback';
import type { ActivityTypeId, ScheduleEvent, ScheduleReminder } from './components/ScheduleModals';
import { supabase } from './supabase';
import { useOwnerRealtime } from './useOwnerRealtime';
import { clearActivePet, pickActivePet, readActivePet, writeActivePet } from './activePet';
import { useProfile } from './profile';
import { ContactScreen, SignInScreen, WelcomeScreen } from './components/AuthScreens';
import type { OwnerContactInput } from './visitDetails';
import { fetchOwnerData, pushOwnerData, readCache, stableJson, SYNC_KEYS, type SyncKey, writeCache } from './ownerData';
import { clinicAddress } from './report';
import { ApiError, backendConfigured, type ClinicReminder, type ClinicRef, freshSession, goToLogin, isUuid, live, loadDoseLog, loadLive, loadNotifications, type ServerNotification, newId, parseDoseId } from './backend';

// =====================================================================
//  PAWFOLIO DATA STORE (made-up demo data, lives in memory)
//  One place for everything the app shows, so a change on one screen
//  (e.g. "Given" on Today) shows up everywhere (Timeline, badges, ...).
//  Later this whole file is replaced by calls to the backend.
// =====================================================================

export const CLINIC = {
  name: 'Demo Pet Clinic',
  phone: '+92 300 1234567',
  address: 'Block B, Main Boulevard, Lahore',
  hours: 'Mon–Sat · 9:00 AM – 6:00 PM',
  vets: ['Dr. Sara Khan', 'Dr. Omar Ali'],
};

// ------------------------------------------------------------------ types
export type Dose = {
  id: string;
  label: string;
  medicine: string;
  detail: string;
  time: string;
  source: 'vet' | 'owner';
  orderId?: string;
  startISO?: string;
};

/** A medicine the pet is on now, whether or not it has daily dose times (e.g. "1 chew every 3 months"). */
export type CurrentMedicine = { id: string; name: string; detail: string; source: 'vet' | 'owner' };

/** The medicines a pet is on now, each once: the clinic's current medicines (with or without dose times) plus any
 * medicine with dose times, including the owner's own reminders. */
export function medicineNames(pet: Pet, doses: Dose[]): string[] {
  return [...new Set([...(pet.currentMedicines ?? []).map((m) => m.name), ...doses.map((d) => d.medicine)])];
}

export type Pet = {
  id: string;
  name: string;
  emoji: string;
  species: 'Dog' | 'Cat' | 'Other';
  /** Empty when not recorded (shown as "Not recorded"). */
  breed: string;
  /** Empty when not recorded. */
  sex: 'Male' | 'Female' | '';
  /** Date of birth (YYYY-MM-DD), empty when not recorded. */
  birthISO: string;
  /** True when the clinic estimated the birth date from an age ("about 3 years"). */
  dobIsApprox?: boolean;
  /** 0 when not recorded. */
  weightKg: number;
  /** null when not recorded. */
  neutered: boolean | null;
  microchip: string;
  photoUri: string | null;
  allergies: string[]; // entered by the owner: not verified
  notes: string;
  doses: Dose[]; // medicines from vet orders
  /** Every current medicine (from the clinic's records), including ones without dose times. Absent for pets kept on
   * this device only: then the doses are the medicines. */
  currentMedicines?: CurrentMedicine[];
};
export type PetData = Pet;

export type RoutineTask = {
  id: string;
  petId: string;
  type: ActivityTypeId;
  title: string;
  frequency: string;
  time: string;
  days: number[]; // 0 = Sunday ... 6 = Saturday
  fromVisit?: string;
};

export type VisitStatus = 'upcoming' | 'checked_in' | 'in_room' | 'completed' | 'cancelled';

export type VisitSummary = {
  vet: string;
  signedOff: boolean;
  headline: string;
  whatHappened: string[];
  medicines: { id: string; name: string; dose: string; frequency: string; duration: string; times: string[]; withFood?: boolean }[];
  homeCare: { id: string; text: string; task?: { type: ActivityTypeId; title: string; time: string } }[];
  warningSigns: string[];
  nextVisit?: { dateISO: string; time: string; reason: string };
  originalDocId?: string;
};

export type Visit = {
  id: string;
  petId: string;
  dateISO: string;
  time: string;
  reason: string;
  reasonId?: string;
  vet: string;
  status: VisitStatus;
  token?: string;
  queueAhead?: number;
  bookedBy: 'owner' | 'clinic';
  note?: string;
  summary?: VisitSummary;
  /** Sent to the clinic but not confirmed yet (live mode only). */
  pending?: boolean;
  clinicId?: string;
  /** "Dr. Salim": the clinic doctor who examined the pet. */
  examinedBy?: string;
  /** The clinic's SOAP note, once a vet has signed the visit off. */
  soap?: { subjective: string; objective: string; assessment: string; plan: string };
  /** Another time the clinic suggested for this pending request (clinic-local date and clock label). */
  suggestion?: { iso: string; dateISO: string; time: string; note?: string; expired: boolean };
};

export type Vaccine = {
  id: string;
  petId: string;
  name: string;
  givenISO: string;
  nextDueISO?: string;
  source: 'vet' | 'owner';
  batch?: string;
  vet?: string;
  docId?: string;
};

export type DocType = 'lab' | 'xray' | 'prescription' | 'vaccination' | 'report' | 'other';
export type DocumentItem = {
  id: string;
  petId: string;
  title: string;
  type: DocType;
  dateISO: string;
  source: 'vet' | 'owner';
  uri: string | null;
  pages: number;
  fields: { label: string; value: string }[];
  confirmed: boolean;
  linkedVisitId?: string;
  searchText?: string;
};

export type QuickNote = {
  id: string;
  petId: string;
  ts: number;
  text: string;
  chips: string[];
  photoUri: string | null;
  voice: string | null;
};

export type Checkup = { id: string; petId: string; ts: number; answers: { q: string; a: string }[] };

export type ChecklistItem = {
  id: string;
  petId: string;
  label: string;
  kind: 'test' | 'upload' | 'bring' | 'prep';
  done: boolean;
  auto?: boolean;
  matchDocType?: DocType;
  matchNote?: boolean;
  matchCheckup?: boolean;
};

export type Member = {
  id: string;
  name: string;
  email: string;
  role: 'Primary' | 'Caregiver' | 'Family';
  status: 'active' | 'invited';
  emoji: string;
  petIds: string[];
  canLog: boolean;
};

export type ShareLink = {
  id: string;
  petId: string;
  label: string;
  url: string;
  createdISO: string;
  expiresISO: string;
  scope: 'verified' | 'all';
  revoked: boolean;
};

export type ChatMessage = {
  id: string;
  petId: string;
  from: 'owner' | 'clinic' | 'system';
  text?: string;
  photoUri?: string | null;
  voice?: string | null;
  ts: number;
  urgent?: boolean;
};

export type AppNotification = {
  id: string;
  ts: number;
  kind: 'dose' | 'visit' | 'vaccine' | 'message' | 'badge' | 'system';
  title: string;
  body: string;
  read: boolean;
  href?: string;
};

/** Clinic messages come from the database; local ones stay as they are. Server rows replace the older copies. */
const mergeServerNotifications = (local: AppNotification[], server: ServerNotification[], hidden: string[]): AppNotification[] => {
  const fromServer: AppNotification[] = server
    .filter((n) => !hidden.includes(n.id))
    .map((n) => ({ id: n.id, ts: n.ts, kind: 'visit', title: n.title, body: n.body, read: n.read, href: '/visits' }));
  return [...fromServer, ...local.filter((n) => !n.id.startsWith('srv-'))].sort((a, b) => b.ts - a.ts);
};

export type Settings = {
  language: string;
  units: 'kg' | 'lb';
  simpleMode: boolean;
  largeText: boolean;
  notif: { doses: boolean; visits: boolean; vaccines: boolean; messages: boolean; routine: boolean; quiet: boolean };
  privacy: { biometric: boolean; hideOnLock: boolean; analytics: boolean; shareVerifiedWithVets: boolean };
};

export const BADGES = [
  { id: 'first_dose', emoji: '💊', title: 'First dose logged', text: 'You logged your first medicine dose.' },
  { id: 'record_keeper', emoji: '📎', title: 'Record keeper', text: 'You added a document to a pet\'s records.' },
  { id: 'streak3', emoji: '🔥', title: '3-day streak', text: 'Medicines and routine done 3 days in a row.' },
  { id: 'streak7', emoji: '🏆', title: 'One-week streak', text: 'Medicines and routine done 7 days in a row.' },
  { id: 'routine_day', emoji: '🌟', title: 'Perfect day', text: 'Every routine task and dose done today.' },
  { id: 'family', emoji: '🏡', title: 'Pet family', text: 'You are caring for more than one pet.' },
] as const;
export type BadgeId = (typeof BADGES)[number]['id'];

export const CHECKUP_QUESTIONS = (name: string) => [
  { q: `How is ${name}'s appetite compared with the last visit?`, options: ['Better', 'About the same', 'Worse'] },
  { q: `How is ${name}'s energy?`, options: ['More active', 'About the same', 'Less active'] },
  { q: 'Is the problem we talked about last time getting better?', options: ['Better', 'About the same', 'Worse', 'No problem'] },
  { q: 'Did you notice anything new?', options: ['No, nothing new', 'Yes, I will add a note'] },
];

export const URGENT_WORDS = [
  'bleeding', 'blood', 'seizure', 'collapse', 'collapsed', "can't breathe", 'cannot breathe', 'not breathing', 'poison', 'poisoned',
  'hit by', 'unconscious', 'choking', 'swallowed', 'emergency', 'urgent',
];
export const looksUrgent = (text: string) => {
  const t = text.toLowerCase();
  return URGENT_WORDS.some((w) => t.includes(w));
};

// ------------------------------------------------------------------- seed
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const D = isoFromToday;
const dayMs = 86400000;

const seedPets = (): Pet[] => [
  {
    id: 'bruno', name: 'Bruno', emoji: '🐶', species: 'Dog', breed: 'Beagle', sex: 'Male', birthISO: '2021-03-14',
    weightKg: 11.4, neutered: true, microchip: '9820 0001 2345 678', photoUri: null,
    allergies: ['Chicken (noticed by owner)'], notes: 'Loves fetch. Nervous about loud noises.',
    doses: [
      { id: 'b1', label: 'morning dose', medicine: 'Amoxicillin', detail: '1 tablet with food', time: '8:00 AM', source: 'vet', orderId: 'o-amox', startISO: D(-3) },
      { id: 'b2', label: 'evening dose', medicine: 'Amoxicillin', detail: '1 tablet with food', time: '8:00 PM', source: 'vet', orderId: 'o-amox', startISO: D(-3) },
    ],
  },
  {
    id: 'mimi', name: 'Mimi', emoji: '🐱', species: 'Cat', breed: 'Domestic Shorthair', sex: 'Female', birthISO: '2022-08-02',
    weightKg: 4.1, neutered: true, microchip: '', photoUri: null, allergies: [], notes: 'Indoor cat. Likes a window seat.',
    doses: [
      { id: 'm1', label: 'afternoon drops', medicine: 'Vitamin drops', detail: '5 drops · reminder set by you', time: '2:00 PM', source: 'owner', startISO: D(-30) },
    ],
  },
];

const seedTasks = (): RoutineTask[] => [
  { id: 't1', petId: 'bruno', type: 'walk', title: 'Walk', frequency: '2 times a day', time: '7:00 AM', days: ALL_DAYS },
  { id: 't2', petId: 'bruno', type: 'eye_care', title: 'Eye care', frequency: 'Daily', time: '8:30 AM', days: ALL_DAYS },
  { id: 't3', petId: 'bruno', type: 'feeding', title: 'Feeding', frequency: '2 times a day', time: '8:30 AM', days: ALL_DAYS },
  { id: 't4', petId: 'bruno', type: 'training', title: 'Training', frequency: 'Daily', time: '5:00 PM', days: ALL_DAYS },
  { id: 't5', petId: 'bruno', type: 'walk', title: 'Walk', frequency: '2 times a day', time: '6:00 PM', days: ALL_DAYS },
  { id: 't6', petId: 'bruno', type: 'feeding', title: 'Feeding', frequency: '2 times a day', time: '7:30 PM', days: ALL_DAYS },
  { id: 't7', petId: 'bruno', type: 'tooth_brushing', title: 'Tooth brushing', frequency: 'Daily', time: '9:00 PM', days: ALL_DAYS },
  { id: 't8', petId: 'bruno', type: 'grooming', title: 'Bath & brush', frequency: 'Weekly', time: '4:00 PM', days: [6] },
  { id: 't9', petId: 'bruno', type: 'grooming', title: 'Nail trim', frequency: 'Weekly', time: '4:30 PM', days: [3] },
  { id: 'm1t', petId: 'mimi', type: 'feeding', title: 'Feeding', frequency: '2 times a day', time: '8:00 AM', days: ALL_DAYS },
  { id: 'm2', petId: 'mimi', type: 'medicine', title: 'Vitamin drops', frequency: 'Daily', time: '2:00 PM', days: ALL_DAYS },
  { id: 'm3', petId: 'mimi', type: 'grooming', title: 'Brushing & coat care', frequency: 'Daily', time: '6:30 PM', days: ALL_DAYS },
  { id: 'm4', petId: 'mimi', type: 'feeding', title: 'Evening meal', frequency: '2 times a day', time: '7:30 PM', days: ALL_DAYS },
  { id: 'm5', petId: 'mimi', type: 'grooming', title: 'Litter box deep clean', frequency: 'Weekly', time: '10:00 AM', days: [0] },
];

const seedVisits = (): Visit[] => [
  { id: 'v-up1', petId: 'bruno', dateISO: D(1), time: '5:00 PM', reason: 'Ear recheck', reasonId: 'followup', vet: 'Dr. Sara Khan', status: 'upcoming', token: 'A-07', queueAhead: 3, bookedBy: 'clinic' },
  {
    id: 'v-ear', petId: 'bruno', dateISO: D(-3), time: '11:30 AM', reason: 'Ear and skin check', reasonId: 'unwell', vet: 'Dr. Sara Khan', status: 'completed', bookedBy: 'owner',
    summary: {
      vet: 'Dr. Sara Khan', signedOff: true,
      headline: 'Bruno has a mild ear infection. He is on a 7-day antibiotic course.',
      whatHappened: [
        'Bruno had been scratching his left ear and shaking his head for two days.',
        'Dr. Khan looked inside both ears. The left ear was red and a little sore. The right ear looked normal.',
        'A small swab was taken from the left ear and sent to the lab. The ear was cleaned gently.',
        'Bruno weighed 11.4 kg, the same as last time.',
      ],
      medicines: [{ id: 'o-amox', name: 'Amoxicillin', dose: '1 tablet', frequency: 'Twice a day, with food', duration: '7 days', times: ['8:00 AM', '8:00 PM'], withFood: true }],
      homeCare: [
        { id: 'h1', text: 'Clean the left ear once a day with the ear cleaner from the clinic.', task: { type: 'grooming', title: 'Clean left ear', time: '6:30 PM' } },
        { id: 'h2', text: 'Keep Bruno out of water. No baths until the recheck.' },
        { id: 'h3', text: 'Try to stop him scratching the ear. A soft cone is in the bag if needed.' },
        { id: 'h4', text: 'Offer normal meals and fresh water.', task: { type: 'feeding', title: 'Check water bowl', time: '12:30 PM' } },
      ],
      warningSigns: ['The ear swells or starts to bleed', 'Bruno stops eating for more than a day', 'He seems very tired or in pain', 'His face swells or he has trouble breathing'],
      nextVisit: { dateISO: D(1), time: '5:00 PM', reason: 'Ear recheck' },
      originalDocId: 'd2',
    },
  },
  {
    id: 'v-vax', petId: 'bruno', dateISO: D(-120), time: '10:00 AM', reason: 'Yearly vaccines', reasonId: 'vaccine', vet: 'Dr. Omar Ali', status: 'completed', bookedBy: 'owner',
    summary: {
      vet: 'Dr. Omar Ali', signedOff: true,
      headline: 'Bruno had his yearly vaccines. All went well.',
      whatHappened: ['Bruno was healthy and in good spirits.', 'He had his yearly combination (DHPP) and rabies vaccines.', 'Dr. Ali checked his heart, teeth and skin. Nothing worrying was found.'],
      medicines: [],
      homeCare: [{ id: 'h1', text: 'Let him rest today. Being a little tired is normal.' }, { id: 'h2', text: 'Look at the injection spot for swelling over the next 2 days.' }],
      warningSigns: ['His face swells', 'Repeated vomiting', 'Trouble breathing'],
      nextVisit: { dateISO: D(245), time: '10:00 AM', reason: 'Yearly vaccines' },
      originalDocId: 'd5',
    },
  },
  {
    id: 'v-annual', petId: 'bruno', dateISO: D(-270), time: '9:30 AM', reason: 'Annual health check', reasonId: 'checkup', vet: 'Dr. Sara Khan', status: 'completed', bookedBy: 'owner',
    summary: {
      vet: 'Dr. Sara Khan', signedOff: true,
      headline: 'Bruno is healthy. A dental clean is suggested within the year.',
      whatHappened: ['Dr. Khan weighed Bruno and checked his eyes, ears, heart and joints.', 'His teeth have some tartar. A dental clean was suggested for later this year.'],
      medicines: [],
      homeCare: [{ id: 'h1', text: 'Brush his teeth a few times a week.', task: { type: 'tooth_brushing', title: 'Tooth brushing', time: '9:00 PM' } }],
      warningSigns: ['Bad breath that gets worse', 'Bleeding gums', 'He stops chewing his food'],
      nextVisit: { dateISO: D(95), time: '10:00 AM', reason: 'Dental check' },
    },
  },
  {
    id: 'v-mimi', petId: 'mimi', dateISO: D(-40), time: '3:00 PM', reason: 'Weight and vitamin check', reasonId: 'checkup', vet: 'Dr. Omar Ali', status: 'completed', bookedBy: 'owner',
    summary: {
      vet: 'Dr. Omar Ali', signedOff: true,
      headline: 'Mimi is healthy and her weight is steady.',
      whatHappened: ['Mimi weighed 4.1 kg, which is steady.', 'Her coat, eyes and teeth looked good.', 'Her yearly cat vaccine (FVRCP) was given.'],
      medicines: [],
      homeCare: [{ id: 'h1', text: 'Keep up daily brushing for her coat.' }],
      warningSigns: ['She stops eating for more than a day', 'She hides a lot or cries when using the litter box'],
      nextVisit: { dateISO: D(325), time: '3:00 PM', reason: 'Yearly vaccines' },
    },
  },
];

const seedVaccines = (): Vaccine[] => [
  { id: 'vx1', petId: 'bruno', name: 'Rabies', givenISO: D(-120), nextDueISO: D(245), source: 'vet', batch: 'RB-2291', vet: 'Dr. Omar Ali', docId: 'd5' },
  { id: 'vx2', petId: 'bruno', name: 'DHPP (combination)', givenISO: D(-120), nextDueISO: D(245), source: 'vet', batch: 'DH-4410', vet: 'Dr. Omar Ali', docId: 'd5' },
  { id: 'vx3', petId: 'bruno', name: 'Leptospirosis', givenISO: D(-356), nextDueISO: D(9), source: 'vet', batch: 'LP-1187', vet: 'Dr. Sara Khan' },
  { id: 'vx4', petId: 'bruno', name: 'Bordetella (kennel cough)', givenISO: D(-200), nextDueISO: D(-20), source: 'owner', docId: 'd3' },
  { id: 'vx5', petId: 'mimi', name: 'FVRCP', givenISO: D(-40), nextDueISO: D(325), source: 'vet', batch: 'FV-7730', vet: 'Dr. Omar Ali' },
  { id: 'vx6', petId: 'mimi', name: 'Rabies', givenISO: D(-400), nextDueISO: D(-35), source: 'owner' },
];

const seedDocs = (): DocumentItem[] => [
  { id: 'd1', petId: 'bruno', title: 'Ear swab lab results', type: 'lab', dateISO: D(-2), source: 'vet', uri: null, pages: 2, confirmed: true, linkedVisitId: 'v-ear',
    fields: [{ label: 'Sample', value: 'Left ear swab' }, { label: 'Lab report date', value: fmtShort(fromISO(D(-2))) }, { label: 'Status', value: 'Reviewed by Dr. Sara Khan' }], searchText: 'ear swab lab results left ear' },
  { id: 'd2', petId: 'bruno', title: 'Prescription · Amoxicillin', type: 'prescription', dateISO: D(-3), source: 'vet', uri: null, pages: 1, confirmed: true, linkedVisitId: 'v-ear',
    fields: [{ label: 'Medicine', value: 'Amoxicillin' }, { label: 'Dose', value: '1 tablet, twice a day with food' }, { label: 'Length', value: '7 days' }], searchText: 'prescription amoxicillin tablet' },
  { id: 'd3', petId: 'bruno', title: 'Old vaccination booklet', type: 'vaccination', dateISO: D(-200), source: 'owner', uri: null, pages: 4, confirmed: true,
    fields: [{ label: 'Vaccine', value: 'Bordetella' }, { label: 'Date given', value: fmtShort(fromISO(D(-200))) }], searchText: 'vaccination booklet bordetella' },
  { id: 'd5', petId: 'bruno', title: 'Vaccination certificate', type: 'vaccination', dateISO: D(-120), source: 'vet', uri: null, pages: 1, confirmed: true, linkedVisitId: 'v-vax',
    fields: [{ label: 'Vaccines', value: 'Rabies, DHPP' }, { label: 'Signed by', value: 'Dr. Omar Ali' }], searchText: 'vaccination certificate rabies dhpp' },
  { id: 'd4', petId: 'mimi', title: 'Blood test from 2025', type: 'lab', dateISO: D(-380), source: 'owner', uri: null, pages: 3, confirmed: false,
    fields: [{ label: 'Report date', value: fmtShort(fromISO(D(-380))) }], searchText: 'blood test 2025' },
];

const seedChecklist = (): ChecklistItem[] => [
  { id: 'c1', petId: 'bruno', label: 'Bring the ear cleaner bottle', kind: 'bring', done: false },
  { id: 'c2', petId: 'bruno', label: 'Bring the vaccination card', kind: 'bring', done: false },
  { id: 'c3', petId: 'bruno', label: 'Upload any new report from another clinic', kind: 'upload', done: false, matchDocType: 'report' },
  { id: 'c4', petId: 'bruno', label: 'Add a quick note about the scratching', kind: 'prep', done: false, matchNote: true },
  { id: 'c5', petId: 'bruno', label: 'Answer the quick health questions', kind: 'prep', done: false, matchCheckup: true },
  { id: 'c6', petId: 'bruno', label: 'Give the morning dose with food as usual', kind: 'prep', done: false },
];

const seedMembers = (): Member[] => [
  { id: 'u1', name: 'Asma (you)', email: '', role: 'Primary', status: 'active', emoji: '😊', petIds: ['bruno', 'mimi'], canLog: true },
  { id: 'u2', name: 'Ayesha', email: 'ayesha@example.com', role: 'Family', status: 'active', emoji: '👩', petIds: ['bruno', 'mimi'], canLog: true },
  { id: 'u3', name: 'Hamza (pet sitter)', email: 'hamza@example.com', role: 'Caregiver', status: 'invited', emoji: '🧑', petIds: ['bruno'], canLog: false },
];

const seedMessages = (): ChatMessage[] => {
  const now = Date.now();
  return [
    { id: 'c-1', petId: 'bruno', from: 'clinic', text: 'Hi Asma! Bruno\'s ear swab result is in. Dr. Khan has reviewed it. We will go over it at the recheck.', ts: now - 2 * dayMs },
    { id: 'c-2', petId: 'bruno', from: 'owner', text: 'Thank you! He is scratching a bit less today.', ts: now - 2 * dayMs + 3600000 },
    { id: 'c-3', petId: 'bruno', from: 'clinic', text: 'Good to hear. Please keep giving the tablets with food. See you at the recheck.', ts: now - 2 * dayMs + 4200000 },
    { id: 'c-4', petId: 'mimi', from: 'clinic', text: 'Reminder: Mimi\'s yearly check is not due until next year. Message us any time you have a question.', ts: now - 9 * dayMs },
  ];
};

const seedNotifications = (): AppNotification[] => {
  const now = Date.now();
  return [
    { id: 'n1', ts: now - 3600000, kind: 'visit', title: 'Visit tomorrow', body: 'Bruno\'s ear recheck is tomorrow at 5:00 PM with Dr. Sara Khan.', read: false, href: '/visits' },
    { id: 'n2', ts: now - 5 * 3600000, kind: 'vaccine', title: 'Vaccine due soon', body: 'Bruno\'s Leptospirosis vaccine is due in 9 days.', read: false, href: '/more/vaccines' },
    { id: 'n3', ts: now - 2 * dayMs, kind: 'message', title: 'Message from Demo Pet Clinic', body: 'Bruno\'s ear swab result is in.', read: true, href: '/more/chat' },
    { id: 'n4', ts: now - 18 * 3600000, kind: 'badge', title: '6-day streak!', body: 'One more full day of medicines and routine earns the one-week badge.', read: false, href: '/more/badges' },
  ];
};

const seedSettings = (): Settings => ({
  language: 'English', units: 'kg', simpleMode: false, largeText: false,
  notif: { doses: true, visits: true, vaccines: true, messages: true, routine: true, quiet: false },
  privacy: { biometric: false, hideOnLock: true, analytics: false, shareVerifiedWithVets: true },
});

// ---------------------------------------------------------- slot helpers
const hash = (s: string) => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100003;
  return h;
};

export type Slot = { time: string; taken: boolean; ahead: number };

/** Free / taken appointment slots for a date (made-up but steady for each date). Closed on Sundays. */
export function slotsFor(dateISO: string, visits: Visit[]): Slot[] {
  const d = fromISO(dateISO);
  if (d.getDay() === 0) return [];
  const isToday = diffDays(d, startOfToday()) === 0;
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const out: Slot[] = [];
  let takenBefore = 0;
  for (let m = 9 * 60; m <= 17 * 60 + 30; m += 30) {
    const time = minutesToTime(m);
    const fakeTaken = hash(`${dateISO}-${m}`) % 100 < 38;
    const mine = visits.some((v) => v.dateISO === dateISO && v.time === time && v.status !== 'cancelled' && v.status !== 'completed');
    const past = isToday && m <= nowMin + 20;
    const taken = fakeTaken || mine || past;
    if (!past && (fakeTaken || mine)) takenBefore += 1;
    out.push({ time, taken, ahead: takenBefore });
  }
  return out;
}

// ---------------------------------------------------------- the store hook
function useBuildData() {
  const toast = useToast();
  const [pets, setPets] = useState<Pet[]>(() => (backendConfigured ? [] : seedPets()));
  const [activePetId, setActivePetId] = useState(backendConfigured ? '' : 'bruno');
  const [tasks, setTasks] = useState<RoutineTask[]>(() => (backendConfigured ? [] : seedTasks()));
  const [completedMap, setCompletedMap] = useState<Record<string, boolean>>(() => {
    if (backendConfigured) return {};
    const map: Record<string, boolean> = {};
    const t = seedTasks();
    for (let n = 1; n <= 6; n++) {
      const date = addDays(startOfToday(), -n);
      t.filter((x) => x.petId === 'bruno' && x.days.includes(date.getDay())).forEach((x) => (map[`${toISO(date)}-${x.id}`] = true));
    }
    return map;
  });
  const [doseLog, setDoseLog] = useState<Record<string, { value: 'given' | 'skipped'; at: string; ts: number }>>(() => {
    if (backendConfigured) return {};
    const log: Record<string, { value: 'given' | 'skipped'; at: string; ts: number }> = {};
    for (let n = 1; n <= 3; n++) {
      const date = addDays(startOfToday(), -n);
      ['b1', 'b2'].forEach((id) => {
        const time = id === 'b1' ? '8:00 AM' : '8:00 PM';
        log[`${toISO(date)}:${id}`] = { value: 'given', at: time, ts: date.getTime() + timeToMinutes(time) * 60000 };
      });
    }
    return log;
  });
  const [events, setEvents] = useState<(ScheduleEvent & { visitId?: string })[]>(() => {
    if (backendConfigured) return [];
    const dt = addDays(startOfToday(), 1);
    return [{
      id: 'ev-seed1', type: 'vet_visit', petId: 'bruno', dateLabel: fmtWeekday(dt), dateKey: toISO(dt), time: '5:00 PM',
      completed: false, hasPhoto: false, notes: 'Ear recheck with Dr. Sara Khan', tags: [], additionalInfo: '', visitId: 'v-up1',
    }];
  });
  const [reminders, setReminders] = useState<(ScheduleReminder & { visitId?: string })[]>([]);
  const [visits, setVisits] = useState<Visit[]>(() => (backendConfigured ? [] : seedVisits()));
  const [vaccines, setVaccines] = useState<Vaccine[]>(() => (backendConfigured ? [] : seedVaccines()));
  const [documents, setDocuments] = useState<DocumentItem[]>(() => (backendConfigured ? [] : seedDocs()));
  const [notes, setNotes] = useState<QuickNote[]>(() => backendConfigured ? [] : [
    { id: 'qn1', petId: 'bruno', ts: Date.now() - 1.2 * dayMs, text: 'Scratching less today. Ate well.', chips: ['Normal appetite', 'Less scratching'], photoUri: null, voice: null },
  ]);
  const [checkups, setCheckups] = useState<Checkup[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>(() => (backendConfigured ? [] : seedChecklist()));
  const [members, setMembers] = useState<Member[]>(() => (backendConfigured ? [] : seedMembers()));
  const [shareLinks, setShareLinks] = useState<ShareLink[]>([]);
  // Real clinics (live mode): all the owner deals with, and per pet the ones it can be booked at (recent first).
  const [clinics, setClinics] = useState<ClinicRef[]>([]);
  const [petClinics, setPetClinics] = useState<Record<string, string[]>>({});
  // Vaccine-due and follow-up reminders set by the clinic (live mode only).
  const [clinicReminders, setClinicReminders] = useState<ClinicReminder[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>(() => (backendConfigured ? [] : seedMessages()));
  const [notifications, setNotifications] = useState<AppNotification[]>(() => (backendConfigured ? [] : seedNotifications()));
  const [settings, setSettings] = useState<Settings>(seedSettings);

  const todayISO = toISO(startOfToday());
  const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;

  // ---- backend sync (Supabase). Off unless EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY are set: then the demo data above is used.
  // 'live' = signed-in owner with pets. 'live-empty' = signed in but no pets yet (demo shows until the first pet is added).
  const [ready, setReady] = useState(!backendConfigured);
  const [loadError, setLoadError] = useState(false);
  // Who is using the app. 'checking' until the stored session is read; 'needs-pet' = a real account with no pet yet.
  // 'needs-contact' = signed in, but the owner has not saved their name and phone yet (the clinic needs them).
  const [auth, setAuth] = useState<'checking' | 'signed-out' | 'needs-contact' | 'needs-pet' | 'in'>(backendConfigured ? 'checking' : 'in');
  const [ownerContact, setOwnerContact] = useState<(OwnerContactInput & { confirmed: boolean }) | null>(null);
  const { profile, setProfile } = useProfile();
  const [liveMode, setLiveMode] = useState<'demo' | 'live' | 'live-empty'>('demo');
  const liveRef = useRef<{ userId: string; name: string; clinicId: string | null } | null>(null);
  const [hidden, setHidden] = useState<string[]>([]); // things an owner cannot delete server-side, hidden for this account
  const [overrides, setOverrides] = useState<Record<string, Partial<Visit>>>({}); // owner-side cancel / reschedule
  // What the account (owner_data) holds per key, as stable JSON: tells local edits apart from changes made elsewhere.
  const syncedRef = useRef<Record<string, string>>({});

  const syncFail = useCallback(
    (e: unknown, what: string) => {
      if (e instanceof ApiError && e.status === 401) return goToLogin();
      toast(`Could not save ${what} to your account. It is kept on this device for now.`);
    },
    [toast]
  );
  const sync = (p: Promise<unknown>, what: string) => {
    p.catch((e) => syncFail(e, what));
  };

  const loadBackend = useCallback(
    async (preferPetId?: string) => {
      try {
        setLoadError(false);
        const s = await freshSession();
        if (!s) {
          setAuth('signed-out');
          return;
        }
        // The owner's own contact details come first: the clinic sees them on every pet (demo accounts skip this).
        const contact = s.user.demo ? null : await live.loadContact(s.user.id);
        setOwnerContact(contact);
        if (contact && !contact.confirmed) {
          setProfile({ ...profile, name: contact.name, email: s.user.email ?? '', phone: contact.phone });
          setAuth('needs-contact');
          setReady(true);
          return;
        }
        const data = await loadLive(todayISO);
        const log = await loadDoseLog();
        const serverNotes = await loadNotifications();
        const fullName = contact?.name || s.user.name || (s.user.email ?? 'You').split('@')[0];
        const name = fullName.split(' ')[0];
        liveRef.current = { userId: data.userId, name, clinicId: data.clinic?.id ?? null };
        // The clinic shown everywhere is the real one; nothing from the sample clinic is kept.
        CLINIC.name = data.clinic?.name ?? 'Your clinic';
        CLINIC.phone = data.clinic?.phone ?? '';
        CLINIC.address = data.clinic ? clinicAddress(data.clinic) : '';
        CLINIC.hours = data.clinic?.hours ?? '';
        CLINIC.vets = [`${CLINIC.name} team`];
        setProfile({ ...profile, name: fullName, email: s.user.email ?? '', phone: contact?.phone ?? '', whatsapp: contact?.whatsapp ?? '', address: contact?.address ?? '' });
        if (data.pets.length === 0) {
          // A real account never shows sample data: it adds its first pet or claims one from the clinic.
          setLiveMode('live-empty');
          setAuth('needs-pet');
          setReady(true);
          return;
        }
        // The owner's own lists: the account's copy wins; the device copy fills in (offline, or from before sync).
        const [cached, remote] = await Promise.all([readCache(data.userId), fetchOwnerData()]);
        const saved: Record<string, any> = { ...cached, ...(remote ?? {}) };
        if (remote) {
          const upload: Partial<Record<SyncKey, unknown>> = {};
          SYNC_KEYS.forEach((k) => {
            if (remote[k] === undefined && cached[k] !== undefined) upload[k] = cached[k];
          });
          // Kept only on this device until now: saved to the account once, so other devices get it too.
          void pushOwnerData(data.userId, upload).catch(() => {});
        }
        syncedRef.current = Object.fromEntries(SYNC_KEYS.map((k) => [k, stableJson(saved[k])]));
        const hid: string[] = saved.hidden ?? [];
        const ovr: Record<string, Partial<Visit>> = saved.overrides ?? {};
        setHidden(hid);
        setOverrides(ovr);
        setPets(data.pets);
        const savedPet = await readActivePet(data.userId);
        setActivePetId((prev) => pickActivePet(data.pets.map((p) => p.id), [preferPetId, prev, savedPet]));
        setVisits(data.visits.map((v) => (ovr[v.id] ? { ...v, ...ovr[v.id] } : v)));
        setVaccines(data.vaccines.filter((v) => !hid.includes(v.id)));
        setDocuments(data.documents.filter((d) => !hid.includes(d.id)));
        setShareLinks(data.shareLinks.filter((l) => !hid.includes(l.id)));
        setClinics(data.clinics);
        setPetClinics(data.petClinics);
        setClinicReminders(data.reminders);
        setDoseLog(log);
        setTasks(saved.tasks ?? []);
        setCompletedMap(saved.completedMap ?? {});
        setEvents(saved.events ?? []);
        setReminders(saved.reminders ?? []);
        setNotes(saved.notes ?? []);
        setCheckups(saved.checkups ?? []);
        setChecklist(saved.checklist ?? []);
        setMembers(saved.members ?? [{ id: 'u1', name: `${name} (you)`, email: s.user.email ?? '', role: 'Primary', status: 'active', emoji: '😊', petIds: data.pets.map((p) => p.id), canLog: true }]);
        setMessages(saved.messages ?? []);
        setNotifications(mergeServerNotifications(saved.notifications ?? [], serverNotes, hid));
        setSettings(saved.settings ?? seedSettings());
        setLiveMode('live');
        setAuth('in');
        setReady(true);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return goToLogin();
        // With a backend configured the app never falls back to sample data: that would hide the problem and
        // anything the owner did would not be saved. It says so and lets them retry.
        setLoadError(true);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todayISO]
  );
  // Keep the owner's screens in step with the clinic: confirmations, queue position, finished visits, new records.
  // Only data the clinic can change is refreshed; local-only things (photos, notes, chat, settings) are left alone.
  const hiddenRef = useRef<string[]>([]);
  const overridesRef = useRef<Record<string, Partial<Visit>>>({});
  hiddenRef.current = hidden;
  overridesRef.current = overrides;
  const refreshLive = useCallback(async () => {
    if (!liveRef.current) return;
    try {
      const [data, log, serverNotes] = await Promise.all([loadLive(todayISO), loadDoseLog(), loadNotifications()]);
      const hid = hiddenRef.current;
      const ovr = overridesRef.current;
      setPets((prev) =>
        data.pets.map((np) => {
          const old = prev.find((p) => p.id === np.id);
          return old ? { ...old, doses: np.doses, weightKg: np.weightKg, allergies: np.allergies } : np;
        })
      );
      // A pet that left the account (removed on another device) is no longer shown: fall back to the first pet.
      setActivePetId((prev) => pickActivePet(data.pets.map((p) => p.id), [prev]));
      setVisits(data.visits.map((v) => (ovr[v.id] ? { ...v, ...ovr[v.id] } : v)));
      setVaccines(data.vaccines.filter((v) => !hid.includes(v.id)));
      setDocuments(data.documents.filter((d) => !hid.includes(d.id)));
      setShareLinks(data.shareLinks.filter((l) => !hid.includes(l.id)));
      setClinics(data.clinics);
      setPetClinics(data.petClinics);
      setClinicReminders(data.reminders);
      setDoseLog(log);
      setNotifications((prev) => mergeServerNotifications(prev, serverNotes, hid));
    } catch {
      // A missed refresh is harmless; the next one tries again.
    }
  }, [todayISO]);
  // Live updates (web and Expo Go): Realtime + foreground resync, replacing the old 30-second web-only polling.
  // While the owner has no pet yet (Welcome screen) a change reloads the account, so a pet added or claimed on
  // another device opens the app here too.
  const liveUserId = (liveMode === 'live' || auth === 'needs-pet') && liveRef.current ? liveRef.current.userId : null;
  // Remember the chosen pet for this account on this device.
  useEffect(() => {
    if (liveUserId && activePetId) void writeActivePet(liveUserId, activePetId);
  }, [liveUserId, activePetId]);
  useOwnerRealtime(liveUserId, () => void (auth === 'needs-pet' ? loadBackend() : refreshLive()), () => pullAndPush());
  // Sign-in state drives everything: signed in -> load this account's data; signed out -> clear it and show sign-in.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        if (liveRef.current) void clearActivePet(liveRef.current.userId);
        loadedFor.current = null;
        liveRef.current = null;
        setActivePetId('');
        setPets([]);
        setVisits([]);
        setVaccines([]);
        setDocuments([]);
        setShareLinks([]);
        setClinicReminders([]);
        syncedRef.current = {};
        setNotifications([]);
        setDoseLog({});
        setLiveMode('demo');
        setReady(false);
        setAuth('signed-out');
        return;
      }
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED' || loadedFor.current === session.user.id) return;
      loadedFor.current = session.user.id;
      setAuth('checking');
      // Never call Supabase inside this callback (it can deadlock): load on the next tick.
      setTimeout(() => void loadBackend(), 0);
    });
    return () => data.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The owner's own lists (routine, notes, schedule, household, settings, hidden items, visit changes) are saved to the
  // account (owner_data) so the web app and Expo Go match, and cached on this device for a fast, offline start.
  // Chat and the notification list stay on the device.
  const ownerBlob: Record<SyncKey, unknown> = { tasks, completedMap, events, reminders, notes, checkups, checklist, members, settings, hidden, overrides };
  const ownerBlobRef = useRef(ownerBlob);
  ownerBlobRef.current = ownerBlob;
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushOwner = useCallback(() => {
    const me = liveRef.current;
    if (!me) return;
    const changes: Partial<Record<SyncKey, unknown>> = {};
    const sent: Record<string, string> = {};
    for (const k of SYNC_KEYS) {
      const j = stableJson(ownerBlobRef.current[k]);
      if (j !== syncedRef.current[k]) {
        changes[k] = ownerBlobRef.current[k];
        sent[k] = j;
      }
    }
    if (!Object.keys(changes).length) return;
    pushOwnerData(me.userId, changes)
      .then(() => {
        if (liveRef.current?.userId === me.userId) Object.assign(syncedRef.current, sent);
      })
      .catch(() => {}); // kept on the device; the next change or app wake-up tries again
  }, []);
  useEffect(() => {
    if (liveMode !== 'live' || !liveRef.current) return;
    void writeCache(liveRef.current.userId, { ...ownerBlob, messages, notifications });
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(pushOwner, 600);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveMode, tasks, completedMap, events, reminders, notes, checkups, checklist, members, messages, notifications, settings, hidden, overrides]);
  // A change saved on another device (Realtime on owner_data, a reconnect, or the app coming back to the front).
  // A key with an unsaved edit here keeps the local edit; it is saved next and then reaches the other device.
  const pullOwnerData = useCallback(async () => {
    const me = liveRef.current;
    if (!me) return;
    const remote = await fetchOwnerData();
    if (!remote || liveRef.current?.userId !== me.userId) return;
    const setters: Record<SyncKey, (v: any) => void> = {
      tasks: setTasks, completedMap: setCompletedMap, events: setEvents, reminders: setReminders, notes: setNotes, checkups: setCheckups,
      checklist: setChecklist, members: setMembers, settings: setSettings, hidden: setHidden, overrides: setOverrides,
    };
    let recheck = false;
    for (const k of SYNC_KEYS) {
      if (remote[k] === undefined) continue;
      const theirs = stableJson(remote[k]);
      if (theirs === syncedRef.current[k]) continue;
      const mine = stableJson(ownerBlobRef.current[k]);
      if (mine !== syncedRef.current[k] && mine !== theirs) continue;
      syncedRef.current[k] = theirs;
      if (mine === theirs) continue;
      setters[k](remote[k]);
      if (k === 'hidden') hiddenRef.current = remote[k] as string[];
      if (k === 'overrides') overridesRef.current = remote[k] as Record<string, Partial<Visit>>;
      if (k === 'hidden' || k === 'overrides') recheck = true;
    }
    // Hidden items and visit changes filter the clinic lists: apply them by refetching those.
    if (recheck) void refreshLive();
  }, [refreshLive]);
  // Retry unsaved owner data after a failed save as soon as the app is woken (same moments as the live refresh).
  const pullAndPush = useCallback(() => {
    void pullOwnerData().then(pushOwner);
  }, [pullOwnerData, pushOwner]);

  // ---- notifications
  const notify = useCallback((n: Omit<AppNotification, 'id' | 'ts' | 'read'>) => {
    setNotifications((prev) => [{ ...n, id: uid('n'), ts: Date.now(), read: false }, ...prev]);
  }, []);
  const markServerRead = (ids: string[]) => {
    if (liveMode !== 'live') return;
    ids.filter((i) => i.startsWith('srv-')).forEach((i) => sync(live.markNotificationRead(i), 'marking the message as read'));
  };
  const markRead = (id: string) => {
    setNotifications((p) => p.map((n) => (n.id === id ? { ...n, read: true } : n)));
    markServerRead([id]);
  };
  const markAllRead = () => {
    markServerRead(notifications.filter((n) => !n.read).map((n) => n.id));
    setNotifications((p) => p.map((n) => ({ ...n, read: true })));
  };
  const clearNotification = (id: string) => {
    setNotifications((p) => p.filter((n) => n.id !== id));
    if (id.startsWith('srv-')) {
      markServerRead([id]);
      setHidden((h) => [...h, id]); // the database keeps the message; this device just stops showing it
    }
  };
  const unreadCount = notifications.filter((n) => !n.read).length;

  // ---- pets
  const petById = (id: string) => pets.find((p) => p.id === id);
  const addPet = (p: Omit<Pet, 'id' | 'doses'>) => {
    if (liveMode !== 'demo' && liveRef.current) {
      const id = newId();
      const me = liveRef.current;
      const saving = live.addPet(me.userId, me.name, id, p);
      if (liveMode === 'live-empty') {
        // first real pet: save it, then load the account
        saving.then(() => loadBackend(id)).catch((e) => syncFail(e, 'the new pet'));
        return id;
      }
      setPets((prev) => [...prev, { ...p, id, doses: [] }]);
      setActivePetId(id);
      sync(saving, 'the new pet');
      return id;
    }
    const id = uid('pet');
    setPets((prev) => [...prev, { ...p, id, doses: [] }]);
    setActivePetId(id);
    return id;
  };
  const updatePet = (id: string, patch: Partial<Pet>) => {
    setPets((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    if (liveMode === 'live' && isUuid(id)) sync(live.updatePet(id, patch), 'the pet changes');
  };
  const removePet = (id: string) => {
    if (liveMode === 'live' && liveRef.current && isUuid(id)) {
      live.removePet(id)
        .then((r) => {
          if (r === 'left') toast('Removed from your account. The clinic keeps its own medical record of this pet.');
        })
        .catch((e) => syncFail(e, 'removing the pet'));
    }
    setPets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (activePetId === id && next.length > 0) setActivePetId(next[0].id);
      return next;
    });
    setTasks((p) => p.filter((t) => t.petId !== id));
    setVisits((p) => p.filter((v) => v.petId !== id));
    setVaccines((p) => p.filter((v) => v.petId !== id));
    setDocuments((p) => p.filter((v) => v.petId !== id));
    setNotes((p) => p.filter((v) => v.petId !== id));
    setChecklist((p) => p.filter((v) => v.petId !== id));
    setEvents((p) => p.filter((v) => v.petId !== id));
    setReminders((p) => p.filter((v) => v.petId !== id));
    setMessages((p) => p.filter((v) => v.petId !== id));
    setShareLinks((p) => p.filter((v) => v.petId !== id));
  };

  // ---- doses (vet orders + owner reminders merged: O2 / "Set medicine reminder")
  const dosesFor = useCallback(
    (petId: string): Dose[] => {
      const base = pets.find((p) => p.id === petId)?.doses ?? [];
      const fromReminders: Dose[] = reminders
        .filter((r) => r.petId === petId && r.type === 'medicine' && r.active)
        .map((r) => ({
          id: `rem:${r.id}`,
          label: 'reminder',
          medicine: 'Medicine reminder',
          detail: r.message.replace(/[\u{1F300}-\u{1FAFF}]/gu, '').trim() || 'Reminder set by you',
          time: r.time,
          source: 'owner' as const,
          startISO: todayISO,
        }));
      return [...base, ...fromReminders].sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
    },
    [pets, reminders, todayISO]
  );
  const doseKey = (doseId: string, dateISO = todayISO) => `${dateISO}:${doseId}`;
  /** One log per dose per day. Returns false if it was already logged. */
  const logDose = (doseId: string, value: 'given' | 'skipped') => {
    const key = doseKey(doseId);
    if (doseLog[key]) return false;
    setDoseLog((p) => (p[key] ? p : { ...p, [key]: { value, at: nowTimeLabel(), ts: Date.now() } }));
    const parsed = liveMode === 'live' ? parseDoseId(doseId) : null;
    if (parsed) sync(live.logDose(parsed.careItemId, todayISO, parsed.time, value), 'the dose');
    return true;
  };

  // ---- routine tasks
  const toggleTask = (taskId: string, dateISO = todayISO) => {
    const key = `${dateISO}-${taskId}`;
    setCompletedMap((p) => ({ ...p, [key]: !p[key] }));
  };
  const tasksOn = useCallback(
    (petId: string, d: Date) => tasks.filter((t) => (petId === 'all' || t.petId === petId) && t.days.includes(d.getDay())),
    [tasks]
  );
  const addTask = (t: Omit<RoutineTask, 'id'>) => {
    const id = uid('task');
    setTasks((p) => [...p, { ...t, id }]);
    return id;
  };
  const updateTask = (id: string, patch: Partial<RoutineTask>) => setTasks((p) => p.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const removeTask = (id: string) => setTasks((p) => p.filter((t) => t.id !== id));

  // ---- schedule events / reminders (used by Schedule screen)
  const addEvent = (e: Omit<ScheduleEvent, 'id'> & { visitId?: string }) => {
    const id = uid('ev');
    setEvents((p) => [{ ...e, id }, ...p]);
    return id;
  };
  const addReminder = (r: Omit<ScheduleReminder, 'id'> & { visitId?: string }) => {
    const id = uid('rem');
    setReminders((p) => [{ ...r, id }, ...p]);
    return id;
  };

  // ---- streaks and badges
  const dayDone = useCallback(
    (petId: string, d: Date) => {
      const key = toISO(d);
      const t = tasks.filter((x) => x.petId === petId && x.days.includes(d.getDay()));
      const ds = dosesFor(petId).filter((x) => !x.startISO || x.startISO <= key);
      if (t.length + ds.length === 0) return false;
      return t.every((x) => completedMap[`${key}-${x.id}`]) && ds.every((x) => doseLog[`${key}:${x.id}`]);
    },
    [tasks, dosesFor, completedMap, doseLog]
  );
  const streakFor = useCallback(
    (petId: string) => {
      let n = 0;
      let d = startOfToday();
      if (!dayDone(petId, d)) d = addDays(d, -1);
      while (n < 400 && dayDone(petId, d)) {
        n += 1;
        d = addDays(d, -1);
      }
      return n;
    },
    [dayDone]
  );
  const bestStreak = Math.max(0, ...pets.map((p) => streakFor(p.id)));
  const earnedBadges = useMemo<BadgeId[]>(() => {
    const ids: BadgeId[] = [];
    if (Object.values(doseLog).some((x) => x.value === 'given')) ids.push('first_dose');
    if (documents.some((d) => d.source === 'owner')) ids.push('record_keeper');
    if (bestStreak >= 3) ids.push('streak3');
    if (bestStreak >= 7) ids.push('streak7');
    if (pets.some((p) => dayDone(p.id, startOfToday()))) ids.push('routine_day');
    if (pets.length > 1) ids.push('family');
    return ids;
  }, [doseLog, documents, bestStreak, pets, dayDone]);
  const seenBadges = useRef<Set<string> | null>(null);
  useEffect(() => {
    // Start from what the account already has once its data has loaded: before that the pet list is empty, and
    // every launch would announce (and add a notification for) badges earned long ago.
    if (!ready) {
      seenBadges.current = null; // signed out or switching account: the next account starts fresh
      return;
    }
    if (seenBadges.current === null) {
      seenBadges.current = new Set(earnedBadges);
      return;
    }
    earnedBadges.forEach((id) => {
      if (!seenBadges.current!.has(id)) {
        seenBadges.current!.add(id);
        const b = BADGES.find((x) => x.id === id);
        if (b) {
          toast(`${b.emoji} New badge: ${b.title}`);
          notify({ kind: 'badge', title: `New badge: ${b.title}`, body: b.text, href: '/more/badges' });
        }
      }
    });
  }, [earnedBadges, ready, toast, notify]);

  // ---- visits & queue (O4 booking, token, queue position)
  const forPet = (v: Visit, petId: string) => petId === 'all' || v.petId === petId;
  /** The next visit: one in progress, or a booking for today or later. A booking whose day has passed is not "next". */
  const nextVisitFor = (petId: string) =>
    visits
      .filter((v) => forPet(v, petId) && (v.status === 'checked_in' || v.status === 'in_room' || (v.status === 'upcoming' && v.dateISO >= todayISO)))
      .sort((a, b) => (a.dateISO + a.time).localeCompare(b.dateISO + b.time))[0];
  /** Bookings still open whose day has passed (never confirmed or closed by the clinic): shown as "Date passed". */
  const passedVisitsFor = (petId: string) =>
    visits.filter((v) => forPet(v, petId) && v.status === 'upcoming' && v.dateISO < todayISO).sort((a, b) => b.dateISO.localeCompare(a.dateISO));

  /** Clinics this pet can be booked at (live mode), most relevant first. Empty in sample-data mode. */
  const clinicsForPet = (petId: string): ClinicRef[] =>
    (petClinics[petId] ?? []).map((cid) => clinics.find((c) => c.id === cid)).filter((c): c is ClinicRef => Boolean(c));

  const bookVisit = (input: { petId: string; dateISO: string; time: string; reason: string; reasonId: string; note?: string; ahead: number; clinicId?: string }) => {
    const pet = petById(input.petId);
    const isLive = liveMode === 'live';
    const chosen = isLive ? clinics.find((c) => c.id === (input.clinicId ?? liveRef.current?.clinicId)) : undefined;
    const id = isLive ? newId() : uid('v');
    const token = isLive ? undefined : `A-${String(10 + Math.floor(Math.random() * 80)).padStart(2, '0')}`;
    const vet = isLive ? `${chosen?.name ?? CLINIC.name} team` : CLINIC.vets[hash(input.dateISO + input.time) % CLINIC.vets.length];
    const visit: Visit = {
      id, petId: input.petId, dateISO: input.dateISO, time: input.time, reason: input.reason, reasonId: input.reasonId,
      vet, status: 'upcoming', token, queueAhead: isLive ? undefined : input.ahead, bookedBy: 'owner', note: input.note, pending: isLive || undefined,
    };
    setVisits((p) => [visit, ...p]);
    if (isLive) {
      const clinicId = chosen?.id ?? liveRef.current?.clinicId;
      if (clinicId) sync(live.bookVisit(clinicId, { id, petId: input.petId, dateISO: input.dateISO, time: input.time, reason: input.reason, note: input.note }).then(() => refreshLive()), 'the visit request');
      else toast('No clinic is set up for this account yet, so the visit was not sent.');
    }
    const d = fromISO(input.dateISO);
    setEvents((p) => [{
      id: uid('ev'), type: 'vet_visit', petId: input.petId, dateLabel: fmtWeekday(d), dateKey: input.dateISO, time: input.time,
      completed: false, hasPhoto: false, notes: `${input.reason} with ${vet}`, tags: [], additionalInfo: '', visitId: id,
    }, ...p]);
    setReminders((p) => [{
      id: uid('rem'), type: 'vet_visit', petId: input.petId, repeat: 'Never', dateLabel: fmtWeekday(d), time: input.time,
      message: `Visit for ${pet?.name ?? 'your pet'} at ${input.time} 🩺`, active: true, visitId: id,
    }, ...p]);
    // In live mode the database sends the real notification ("Visit request sent"), so none is made up here.
    if (!isLive) notify({ kind: 'visit', title: 'Visit booked ✓', body: `${pet?.name}: ${input.reason}, ${fmtWeekday(d)} at ${input.time}. ${token ? `Token ${token}.` : 'The clinic will confirm your time.'}`, href: '/visits' });
    if (!isLive) notify({ kind: 'visit', title: 'Reminder set', body: 'We will remind you 1 hour before your visit.', href: '/schedule' });
    return visit;
  };
  const cancelVisit = (id: string) => {
    const v = visits.find((x) => x.id === id);
    if (liveMode === 'live') {
      live.cancelVisit(id).then(
        () => toast('Cancelled. The clinic has been told.'),
        (e) => {
          if (e instanceof ApiError && e.status === 401) return goToLogin();
          setOverrides((o) => ({ ...o, [id]: { ...o[id], status: 'cancelled' } }));
          toast(e instanceof ApiError && e.status === 400 ? e.message : 'Cancelled here only. Please also tell the clinic.');
        }
      );
    }
    setVisits((p) => p.map((x) => (x.id === id ? { ...x, status: 'cancelled' } : x)));
    setEvents((p) => p.filter((e) => e.visitId !== id));
    setReminders((p) => p.filter((r) => r.visitId !== id));
    if (v) notify({ kind: 'visit', title: 'Visit cancelled', body: `${petById(v.petId)?.name}: ${v.reason} on ${fmtShort(fromISO(v.dateISO))} was cancelled.`, href: '/visits' });
  };
  const rescheduleVisit = (id: string, dateISO: string, time: string, ahead: number) => {
    const d = fromISO(dateISO);
    if (liveMode === 'live') {
      live.rescheduleVisit(id, dateISO, time).then(
        (r) => {
          toast(r && (r as { status?: string }).status === 'confirmed' ? 'Accepted. Your visit is confirmed.' : 'New time sent. The clinic will confirm it.');
          void refreshLive();
        },
        (e) => {
          if (e instanceof ApiError && e.status === 401) return goToLogin();
          setOverrides((o) => ({ ...o, [id]: { ...o[id], dateISO, time, status: 'upcoming' } }));
          toast(e instanceof ApiError && e.status === 400 ? e.message : 'Moved here only. Please also tell the clinic.');
        }
      );
    }
    setVisits((p) => p.map((x) => (x.id === id ? { ...x, dateISO, time, queueAhead: ahead, status: 'upcoming' } : x)));
    setEvents((p) => p.map((e) => (e.visitId === id ? { ...e, dateKey: dateISO, dateLabel: fmtWeekday(d), time } : e)));
    setReminders((p) => p.map((r) => (r.visitId === id ? { ...r, dateLabel: fmtWeekday(d), time } : r)));
    if (liveMode !== 'live') notify({ kind: 'visit', title: 'Visit moved', body: `New time: ${fmtWeekday(d)} at ${time}.`, href: '/visits' });
  };
  /** Accept the time the clinic suggested. Confirms the visit at once; the clinic's queue updates live. */
  const acceptSuggestion = async (id: string) => {
    if (liveMode !== 'live') return;
    try {
      await live.acceptSuggestion(id);
      toast('Accepted. Your visit is confirmed.');
      await refreshLive();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return goToLogin();
      toast(e instanceof ApiError && e.status === 400 ? e.message : 'Could not accept right now. Check your connection and try again.');
      throw e;
    }
  };
  /** Save the owner's contact details (checked by the server, then copied onto every pet they own). */
  const saveOwnerContact = async (c: OwnerContactInput) => {
    await live.saveContact(c);
    setOwnerContact({ ...c, confirmed: true });
    setProfile({ ...profile, name: c.name.trim(), phone: c.phone.trim(), whatsapp: c.whatsapp?.trim() ?? '', address: c.address?.trim() ?? '' });
    if (auth === 'needs-contact') await loadBackend();
    else void refreshLive();
  };
  const checkIn = (id: string) => {
    setVisits((p) => p.map((x) => (x.id === id ? { ...x, status: 'checked_in' } : x)));
    notify({ kind: 'visit', title: 'You are checked in', body: 'The clinic knows you have arrived. We will update your place in the queue.', href: '/visits' });
  };
  const advanceQueue = (id: string) => {
    setVisits((p) =>
      p.map((x) => {
        if (x.id !== id || x.status !== 'checked_in') return x;
        const ahead = Math.max(0, (x.queueAhead ?? 0) - 1);
        return { ...x, queueAhead: ahead, status: ahead === 0 ? 'in_room' : 'checked_in' };
      })
    );
  };
  const visitsRef = useRef(visits);
  visitsRef.current = visits;
  useEffect(() => {
    // tell the owner when it is their turn
    const turn = visits.find((v) => v.status === 'in_room' && v.queueAhead === 0);
    if (turn && !notifications.some((n) => n.id === `turn-${turn.id}`)) {
      setNotifications((p) => [{ id: `turn-${turn.id}`, ts: Date.now(), kind: 'visit', title: 'It is your turn', body: `${turn.vet} is ready for ${petById(turn.petId)?.name ?? 'your pet'}.`, read: false, href: '/visits' }, ...p]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visits]);

  /** Put a visit's home-care tasks and medicines into the schedule (link from the visit summary to the schedule). */
  const addSummaryToSchedule = (visitId: string) => {
    const v = visits.find((x) => x.id === visitId);
    if (!v?.summary) return 0;
    let added = 0;
    v.summary.homeCare.forEach((h) => {
      if (!h.task) return;
      const exists = tasks.some((t) => t.fromVisit === `${visitId}:${h.id}`);
      if (exists) return;
      addTask({ petId: v.petId, type: h.task.type, title: h.task.title, frequency: 'Daily', time: h.task.time, days: ALL_DAYS, fromVisit: `${visitId}:${h.id}` });
      added += 1;
    });
    v.summary.medicines.forEach((m) => {
      const pet = petById(v.petId);
      if (!pet || pet.doses.some((d) => d.orderId === m.id)) return;
      const newDoses: Dose[] = m.times.map((t, i) => ({
        id: uid('dose'), label: m.times.length > 1 ? (i === 0 ? 'morning dose' : 'evening dose') : 'daily dose', medicine: m.name,
        detail: `${m.dose}${m.withFood ? ' with food' : ''}`, time: t, source: 'vet', orderId: m.id, startISO: todayISO,
      }));
      updatePet(pet.id, { doses: [...pet.doses, ...newDoses] });
      added += newDoses.length;
    });
    return added;
  };
  const summaryInSchedule = (visitId: string) => {
    const v = visits.find((x) => x.id === visitId);
    if (!v?.summary) return false;
    const pet = petById(v.petId);
    const tasksIn = v.summary.homeCare.filter((h) => h.task).every((h) => tasks.some((t) => t.fromVisit === `${visitId}:${h.id}`));
    const medsIn = v.summary.medicines.every((m) => pet?.doses.some((d) => d.orderId === m.id));
    return tasksIn && medsIn;
  };

  // ---- vaccines & documents
  const addVaccine = (v: Omit<Vaccine, 'id' | 'source'>) => {
    const id = liveMode === 'live' ? newId() : uid('vx');
    setVaccines((p) => [...p, { ...v, id, source: 'owner' }]);
    if (liveMode === 'live') sync(live.addVaccine({ id, petId: v.petId, name: v.name, givenISO: v.givenISO, nextDueISO: v.nextDueISO }), 'the vaccine');
    return id;
  };
  // Owner records are really deleted; clinic records cannot be, so they are hidden for this account instead.
  const hide = (id: string) => setHidden((h) => (h.includes(id) ? h : [...h, id]));
  const removeVaccine = (id: string) => {
    const v = vaccines.find((x) => x.id === id);
    if (liveMode === 'live') {
      if (v?.source === 'owner' && isUuid(id)) {
        live.deleteEntry(id).then((done) => !done && hide(id)).catch((e) => syncFail(e, 'deleting the vaccine record'));
      } else hide(id);
    }
    setVaccines((p) => p.filter((x) => x.id !== id || x.source === 'vet'));
  };
  const addDocument = (d: Omit<DocumentItem, 'id' | 'source'>) => {
    const id = liveMode === 'live' ? newId() : uid('doc');
    if (liveMode === 'live') sync(live.addDocument({ id, petId: d.petId, title: d.title, type: d.type, uri: d.uri }), 'the document');
    setDocuments((p) => [{ ...d, id, source: 'owner' }, ...p]);
    setChecklist((p) => p.map((c) => (c.petId === d.petId && !c.done && c.matchDocType === d.type ? { ...c, done: true, auto: true } : c)));
    return id;
  };
  const updateDocument = (id: string, patch: Partial<DocumentItem>) => setDocuments((p) => p.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const removeDocument = (id: string) => {
    const d = documents.find((x) => x.id === id);
    if (liveMode === 'live') {
      if (d?.source === 'owner' && isUuid(id)) {
        live.deleteDocument(id).catch((e) => {
          hide(id); // could not delete (e.g. the clinic added it to the record): hide it here instead
          if (e instanceof ApiError && e.status === 401) return goToLogin();
          toast(e instanceof Error ? e.message : 'Could not delete the document.');
        });
      } else hide(id);
    }
    setDocuments((p) => p.filter((x) => x.id !== id || x.source === 'vet'));
  };

  // ---- pre-visit helpers (O8, O9, #13)
  const toggleChecklist = (id: string) => setChecklist((p) => p.map((c) => (c.id === id ? { ...c, done: !c.done, auto: false } : c)));
  const addNote = (n: Omit<QuickNote, 'id' | 'ts'>) => {
    setNotes((p) => [{ ...n, id: uid('qn'), ts: Date.now() }, ...p]);
    setChecklist((p) => p.map((c) => (c.petId === n.petId && !c.done && c.matchNote ? { ...c, done: true, auto: true } : c)));
  };
  const removeNote = (id: string) => setNotes((p) => p.filter((n) => n.id !== id));
  const saveCheckup = (petId: string, answers: { q: string; a: string }[]) => {
    setCheckups((p) => [{ id: uid('ck'), petId, ts: Date.now(), answers }, ...p]);
    setChecklist((p) => p.map((c) => (c.petId === petId && !c.done && c.matchCheckup ? { ...c, done: true, auto: true } : c)));
  };

  // ---- household & sharing (O12)
  const addMember = (m: Omit<Member, 'id' | 'status'>) => setMembers((p) => [...p, { ...m, id: uid('u'), status: 'invited' }]);
  const updateMember = (id: string, patch: Partial<Member>) => setMembers((p) => p.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  const removeMember = (id: string) => setMembers((p) => p.filter((m) => m.id !== id || m.role === 'Primary'));
  const makePrimary = (id: string) =>
    setMembers((p) => p.map((m) => (m.id === id ? { ...m, role: 'Primary' } : m.role === 'Primary' ? { ...m, role: 'Family' } : m)));
  const createShareLink = (l: { petId: string; label: string; days: number; scope: 'verified' | 'all' }) => {
    const isLive = liveMode === 'live';
    const code = isLive ? newId().replace(/-/g, '') : Math.random().toString(36).slice(2, 10);
    const base = isLive && typeof window !== 'undefined' ? window.location.origin : 'https://pawfolio.app';
    const link: ShareLink = {
      id: isLive ? newId() : uid('sl'), petId: l.petId, label: l.label, url: `${base}/share/${code}`, createdISO: todayISO,
      expiresISO: toISO(addDays(startOfToday(), l.days)), scope: l.scope, revoked: false,
    };
    setShareLinks((p) => [link, ...p]);
    if (isLive) sync(live.createShareLink({ id: link.id, petId: link.petId, token: code, expiresISO: link.expiresISO }), 'the share link');
    return link;
  };
  const revokeShareLink = (id: string) => {
    if (liveMode === 'live') {
      // Deleting the link makes it stop working at once; if that is not allowed it is at least hidden here.
      if (isUuid(id)) live.revokeShareLink(id).then((done) => !done && hide(id)).catch((e) => syncFail(e, 'revoking the link'));
      else hide(id);
    }
    setShareLinks((p) => p.map((l) => (l.id === id ? { ...l, revoked: true } : l)));
  };

  // ---- chat (O11)
  const sendMessage = (petId: string, m: { text?: string; photoUri?: string | null; voice?: string | null }) => {
    const urgent = m.text ? looksUrgent(m.text) : false;
    setMessages((p) => [...p, { id: uid('c'), petId, from: 'owner', ...m, ts: Date.now(), urgent }]);
    const hour = new Date().getHours();
    const afterHours = hour < 9 || hour >= 18 || new Date().getDay() === 0;
    setTimeout(() => {
      setMessages((p) => [
        ...p,
        {
          id: uid('c'), petId, from: 'clinic', ts: Date.now(),
          text: afterHours
            ? `Thanks for your message. The clinic is closed now${CLINIC.hours ? ` (${CLINIC.hours})` : ''}. We will reply when we open.${CLINIC.phone ? ` If this is urgent, please call ${CLINIC.phone}.` : ''}`
            : 'Thanks, we got your message. A team member will reply shortly. If this is urgent, please call us.',
        },
      ]);
    }, 1600);
  };

  // ---- settings
  const updateSettings = (patch: Partial<Settings>) => setSettings((p) => ({ ...p, ...patch }));
  const updateNotif = (patch: Partial<Settings['notif']>) => setSettings((p) => ({ ...p, notif: { ...p.notif, ...patch } }));
  const updatePrivacy = (patch: Partial<Settings['privacy']>) => setSettings((p) => ({ ...p, privacy: { ...p.privacy, ...patch } }));

  return {
    todayISO, pets, petById, activePetId, setActivePetId, addPet, updatePet, removePet,
    dosesFor, doseLog, doseKey, logDose,
    tasks, completedMap, tasksOn, toggleTask, addTask, updateTask, removeTask,
    events, setEvents, addEvent, reminders, setReminders, addReminder, setCompletedMap,
    streakFor, bestStreak, earnedBadges, dayDone,
    visits, nextVisitFor, passedVisitsFor, bookVisit, clinics, clinicsForPet, clinicReminders, cancelVisit, rescheduleVisit, acceptSuggestion, checkIn, advanceQueue, addSummaryToSchedule, summaryInSchedule,
    vaccines, addVaccine, removeVaccine, documents, addDocument, updateDocument, removeDocument,
    notes, addNote, removeNote, checkups, saveCheckup, checklist, toggleChecklist,
    members, addMember, updateMember, removeMember, makePrimary, shareLinks, createShareLink, revokeShareLink,
    messages, sendMessage,
    notifications, notify, markRead, markAllRead, clearNotification, unreadCount,
    settings, updateSettings, updateNotif, updatePrivacy,
    ready, liveMode, loadError, retryLoad: () => void loadBackend(), auth, ownerContact, saveOwnerContact,
    claimPetCode: async (code: string) => {
      await live.claimPet(code);
      await loadBackend();
    },
  };
}

export type DataValue = ReturnType<typeof useBuildData>;
const DataContext = createContext<DataValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const value = useBuildData();
  if (value.auth === 'signed-out') return <SignInScreen />;
  if (value.auth === 'needs-contact') return <ContactScreen initial={value.ownerContact} onSave={value.saveOwnerContact} />;
  if (value.auth === 'needs-pet') return <WelcomeScreen addPet={value.addPet} claimCode={value.claimPetCode} />;
  if (!value.ready) {
    return value.loadError ? (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14, backgroundColor: '#FAF7F0' }}>
        <Text style={{ fontSize: 40 }}>📡</Text>
        <Text style={{ fontSize: 18, fontWeight: '800', color: '#2B3A2F', textAlign: 'center' }}>Can't reach Pawfolio right now</Text>
        <Text style={{ fontSize: 14, color: '#5E6B60', textAlign: 'center' }}>
          Your pets and visits are saved safely. Check your connection and try again.
        </Text>
        <Pressable onPress={value.retryLoad} style={{ backgroundColor: '#4E7A55', paddingVertical: 12, paddingHorizontal: 28, borderRadius: 14 }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>Try again</Text>
        </Pressable>
      </View>
    ) : null;
  }
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside <DataProvider>');
  return ctx;
}

export const usePet = (id?: string): Pet => {
  const { pets, activePetId } = useData();
  return pets.find((p) => p.id === (id ?? activePetId)) ?? pets[0];
};

// ----------------------------------------------------------- timeline feed
export type TimelineKind = 'visit' | 'medicine' | 'test' | 'vaccine' | 'document' | 'note';
export type TimelineItem = {
  id: string;
  petId: string;
  kind: TimelineKind;
  ts: number;
  dateISO: string;
  title: string;
  subtitle?: string;
  trust: 'verified' | 'owner';
  ref: { type: 'visit' | 'document' | 'vaccine' | 'note' | 'dose' | 'checkup'; id: string };
};

export function buildTimeline(data: DataValue, petId: string): TimelineItem[] {
  const items: TimelineItem[] = [];
  const at = (iso: string, extra = 12 * 60) => fromISO(iso).getTime() + extra * 60000;
  data.visits
    .filter((v) => v.petId === petId && v.status === 'completed')
    .forEach((v) => {
      items.push({ id: `vi-${v.id}`, petId, kind: 'visit', ts: at(v.dateISO, timeToMinutes(v.time)), dateISO: v.dateISO, title: v.reason, subtitle: `${v.vet} · ${v.summary?.headline ?? 'Visit completed'}`, trust: 'verified', ref: { type: 'visit', id: v.id } });
      v.summary?.medicines.forEach((m) =>
        items.push({ id: `rx-${v.id}-${m.id}`, petId, kind: 'medicine', ts: at(v.dateISO, timeToMinutes(v.time) + 5), dateISO: v.dateISO, title: `Prescribed: ${m.name}`, subtitle: [m.dose, m.frequency?.toLowerCase(), m.duration ? `for ${m.duration}` : ''].filter(Boolean).join(', '), trust: 'verified', ref: { type: 'visit', id: v.id } })
      );
    });
  const pet = data.petById(petId);
  const allDoses = [...(pet?.doses ?? []), ...data.dosesFor(petId)];
  Object.entries(data.doseLog).forEach(([key, entry]) => {
    const [dateISO, doseId] = key.split(':');
    const dose = allDoses.find((d) => d.id === doseId);
    if (!dose) return;
    items.push({
      id: `do-${key}`, petId, kind: 'medicine', ts: entry.ts, dateISO,
      title: `${dose.medicine}: ${entry.value === 'given' ? 'given' : 'skipped'}`,
      subtitle: `${dose.label.charAt(0).toUpperCase() + dose.label.slice(1)} · ${entry.at}`,
      trust: dose.source === 'vet' ? 'verified' : 'owner', ref: { type: 'dose', id: key },
    });
  });
  data.vaccines.filter((v) => v.petId === petId).forEach((v) =>
    items.push({ id: `vx-${v.id}`, petId, kind: 'vaccine', ts: at(v.givenISO), dateISO: v.givenISO, title: `${v.name} vaccine`, subtitle: v.nextDueISO ? `Next due ${fmtShort(fromISO(v.nextDueISO))}` : 'Given', trust: v.source === 'vet' ? 'verified' : 'owner', ref: { type: 'vaccine', id: v.id } })
  );
  data.documents.filter((d) => d.petId === petId).forEach((d) =>
    items.push({ id: `dc-${d.id}`, petId, kind: d.type === 'lab' || d.type === 'xray' ? 'test' : 'document', ts: at(d.dateISO, 600), dateISO: d.dateISO, title: d.title, subtitle: d.source === 'vet' ? 'From your clinic' : `${d.pages} ${d.pages === 1 ? 'page' : 'pages'}${d.confirmed ? '' : ' · to confirm'}`, trust: d.source === 'vet' ? 'verified' : 'owner', ref: { type: 'document', id: d.id } })
  );
  data.notes.filter((n) => n.petId === petId).forEach((n) =>
    items.push({ id: `nt-${n.id}`, petId, kind: 'note', ts: n.ts, dateISO: toISO(new Date(n.ts)), title: n.text || (n.voice ? 'Voice note' : 'Note'), subtitle: [...n.chips, n.voice ? `🎙️ ${n.voice}` : '', n.photoUri ? '📷 photo' : ''].filter(Boolean).join(' · '), trust: 'owner', ref: { type: 'note', id: n.id } })
  );
  data.checkups.filter((c) => c.petId === petId).forEach((c) =>
    items.push({ id: `ck-${c.id}`, petId, kind: 'note', ts: c.ts, dateISO: toISO(new Date(c.ts)), title: 'Health check-in answered', subtitle: c.answers.map((a) => a.a).join(' · '), trust: 'owner', ref: { type: 'checkup', id: c.id } })
  );
  return items.sort((a, b) => b.ts - a.ts);
}

export const fmtWeight = (kg: number, units: 'kg' | 'lb') => (units === 'kg' ? `${kg} kg` : `${(kg * 2.20462).toFixed(1)} lb`);
export const PET_EMOJIS = ['🐶', '🐱', '🐰', '🐹', '🐦', '🐢', '🐴', '🐟'];
