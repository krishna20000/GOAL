export type TopicCategory = 'data' | 'frontend' | 'projects' | 'custom';

export interface Topic {
  id: string;
  name: string;
  category: TopicCategory;
  color: string; // hex
  shortCode: string;
  isDefault?: boolean;
}

export interface GoalTask {
  id: string;
  topicId: string | 'revision';
  title: string;
  done: boolean;
  minutes?: number;
}

export interface DayRecord {
  dateKey: string; // YYYY-MM-DD (logical day)
  selectedTopicIds: string[]; // custom override if user selected via dropdown/checkbox
  tasks: GoalTask[];
  includeRevision: boolean;
  revisionDone: boolean;
  learningNote: string;
  markedComplete?: boolean; // manual override
  routineDoneIds: string[];
  updatedAt: string;
}

export interface TimetableSlot {
  id: string;
  label: string;
  startTime: string; // "HH:MM" 24-hour
  endTime: string; // "HH:MM" 24-hour (can wrap past midnight e.g. 22:00 -> 03:00)
  icon: string; // lucide icon key
  accent: string; // hex
  isStudy?: boolean;
  isSleep?: boolean;
  note?: string;
}

export interface VacationRange {
  id: string;
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (inclusive)
}

export interface StudyNote {
  id: string;
  title: string;
  content: string;
  topicId: string; // topic id or 'general'
  notionUrl?: string;
  notionPageId?: string;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RevisionItem {
  id: string;
  topicId: string;
  text: string;
  createdDateKey: string;
  completedIntervals: number[]; // e.g., [1, 3, 7]
}

export interface AppSettings {
  theme: 'dark' | 'light';
  dayResetHour: number; // 4 = 4:00 AM logical day boundary
  startDate: string; // YYYY-MM-DD
  firstDayBiOnly: boolean; // Day 1 starts with Power BI only
  rotationA: string[]; // topic IDs (e.g., Power BI + JS)
  rotationB: string[]; // topic IDs (e.g., JS + React + SQL)
  chimeEnabled: boolean;
  displayName: string;
}

export interface AppState {
  topics: Topic[];
  timetable: TimetableSlot[];
  days: Record<string, DayRecord>;
  vacations: VacationRange[];
  revisionItems: RevisionItem[];
  notes?: StudyNote[];
  settings: AppSettings;
}

export type ActiveTab =
  | 'dashboard'
  | 'timetable'
  | 'calendar'
  | 'notes'
  | 'revision'
  | 'analytics'
  | 'settings';
