export type PersonType = "chorister" | "volunteer";

export interface Person {
  id: number;
  name: string;
  short_name: string;
  phone: string;
  type: PersonType;
  roles: string;
  is_leader: number;
  leader_rank: number | null;
  is_caller: number;
  caller_order: number | null;
  voice_part: string;
  gender: string;
  /** Date of birth: "yyyy-mm-dd", or "--mm-dd" when the year isn't known. Empty if not set. */
  dob?: string;
  status: string;
  recruited_by: number | null;
  sort_order: number | null;
  notes: string;
  /** Label ids, e.g. Chorister, AEJ Volunteers, or any custom label. */
  labels: number[];
  /** 1 = left off Care Tuesday calling lists. */
  no_calls?: number;
  /** Set when they have a photo: changes on each upload so browsers fetch the new one. */
  photo?: string;
}

export interface Session {
  id: number;
  date: string;
  label: string;
  /** Groups are saved for the week: no reshuffling or moving people between callers. */
  locked?: boolean;
  locked_at?: string;
}

export type Outcome = "" | "reached" | "no_answer" | "switched_off" | "wrong_number" | "call_back";

export interface Assignment {
  id: number;
  session_id: number;
  caller_id: number;
  person_id: number;
  outcome: Outcome;
  note: string;
  /** Added to the group by hand (e.g. someone off the calling list). Kept in place when the week is reshuffled. */
  manual?: boolean;
}

export interface ChoirEvent {
  id: number;
  name: string;
  /** yyyy-mm-dd, may be empty for older events */
  date: string;
  venue: string;
  /** "rehearsal" for events made with Start rehearsal. */
  kind?: "rehearsal";
  /** Self check-in has been ended by an admin (the QR stops working). */
  checkin_closed?: boolean;
}

/** Someone not on the list who checked in on their phone. */
export interface Visitor {
  id: number;
  event_id: number;
  name: string;
  phone: string;
  at: string;
  /** Set once an admin adds them to People. */
  person_id?: number;
  /** Checked in on a phone that had already checked in this person: needs an admin to keep or remove. */
  shared?: string | null;
}

export type LabelColor = "gray" | "black" | "maroon" | "red" | "orange" | "amber" | "green" | "teal" | "blue" | "violet" | "pink";

export interface Label {
  id: number;
  name: string;
  color: LabelColor;
  /** Built-in labels ("chorister", "volunteer") can be renamed/recoloured but not deleted. */
  system?: "chorister" | "volunteer";
  order?: number;
}

export interface ActivityEntry {
  id: number;
  at: string;
  category: "people" | "care" | "events" | "labels" | "settings";
  action: string;
  text: string;
}

/** 1 = attending, 0 = not attending, null = not confirmed yet */
export type Tick = 1 | 0 | null;

export interface Entry {
  event_id: number;
  person_id: number;
  included: number;
  d1: Tick;
  d2: Tick;
  reason: string;
  /** How the ✓ was made: on their own phone (self check-in) or ticked by an admin. */
  checkin?: "self" | "admin" | null;
  /** Checked in on a phone that had already checked in this person: needs an admin to keep or remove. */
  shared?: string | null;
}

export interface Settings {
  choir_name?: string;
  church_name?: string;
  /** Venue for Start rehearsal (defaults to Adonai Events Center, Opic). */
  default_venue?: string;
  [k: string]: string | undefined;
}

export interface AppState {
  settings: Settings;
  people: Person[];
  sessions: Session[];
  assignments: Assignment[];
  events: ChoirEvent[];
  entries: Entry[];
  labels: Label[];
  visitors: Visitor[];
  /** True when the app is behind the shared passcode (shows "Sign out"). */
  auth?: boolean;
}

export const DEFAULT_VENUE = "Adonai Events Center, Opic";

export const EXCLUDED_STATUSES = ["Inactive", "On hold"];

export const OUTCOMES: [Outcome, string][] = [
  ["", "Not called yet"],
  ["reached", "Reached"],
  ["no_answer", "No answer"],
  ["switched_off", "Switched off"],
  ["wrong_number", "Wrong number"],
  ["call_back", "Call back"],
];
