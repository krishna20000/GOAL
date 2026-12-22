import { AppState, TimetableSlot, Topic } from '../types';
import { getLogicalDateKey } from '../utils/dateUtils';

export const DEFAULT_TOPICS: Topic[] = [
  {
    id: 'power-bi',
    name: 'Power BI',
    category: 'data',
    color: '#f59e0b',
    shortCode: 'BI',
    isDefault: true,
  },
  {
    id: 'sql',
    name: 'SQL',
    category: 'data',
    color: '#06b6d4',
    shortCode: 'SQL',
    isDefault: true,
  },
  {
    id: 'html',
    name: 'HTML',
    category: 'frontend',
    color: '#f97316',
    shortCode: 'HTML',
    isDefault: true,
  },
  {
    id: 'css',
    name: 'CSS',
    category: 'frontend',
    color: '#3b82f6',
    shortCode: 'CSS',
    isDefault: true,
  },
  {
    id: 'js',
    name: 'JS',
    category: 'frontend',
    color: '#eab308',
    shortCode: 'JS',
    isDefault: true,
  },
  {
    id: 'react',
    name: 'React',
    category: 'frontend',
    color: '#8b5cf6',
    shortCode: 'RCT',
    isDefault: true,
  },
  {
    id: 'projects',
    name: 'Projects',
    category: 'projects',
    color: '#10b981',
    shortCode: 'PRJ',
    isDefault: false,
  },
];

// Single clean Study block (10:00 PM – 3:00 AM) and Lunch ending at 3:45 PM.
export const DEFAULT_TIMETABLE: TimetableSlot[] = [
  {
    id: 'wakeup',
    label: 'Wake Up',
    startTime: '13:00',
    endTime: '13:30',
    icon: 'sunrise',
    accent: '#fb923c',
    note: 'Hydrate & ease into the day',
  },
  {
    id: 'lunch',
    label: 'Lunch + Get Ready',
    startTime: '14:30',
    endTime: '15:45',
    icon: 'utensils',
    accent: '#10b981',
    note: 'Finish lunch & get ready by 3:45 PM',
  },
  {
    id: 'sunbath',
    label: 'Sunbath',
    startTime: '16:00',
    endTime: '16:45',
    icon: 'sun',
    accent: '#f59e0b',
    note: 'Natural sunlight & recharge',
  },
  {
    id: 'temple',
    label: 'Temple',
    startTime: '17:30',
    endTime: '18:00',
    icon: 'sparkles',
    accent: '#c084fc',
    note: 'Calm mind & evening prayer',
  },
  {
    id: 'snacks',
    label: 'Snacks',
    startTime: '18:00',
    endTime: '18:30',
    icon: 'coffee',
    accent: '#ec4899',
    note: 'Light evening snacks',
  },
  {
    id: 'walk',
    label: 'Walk',
    startTime: '18:45',
    endTime: '19:45',
    icon: 'footprints',
    accent: '#14b8a6',
    note: '1-hour evening walk',
  },
  {
    id: 'dinner',
    label: 'Dinner',
    startTime: '20:00',
    endTime: '20:45',
    icon: 'soup',
    accent: '#f97316',
    note: 'Relaxed dinner before deep study',
  },
  {
    id: 'study',
    label: 'Study Session',
    startTime: '22:00',
    endTime: '03:00',
    icon: 'laptop',
    accent: '#8b5cf6',
    isStudy: true,
    note: 'Main 5-hour focus block (10:00 PM – 3:00 AM)',
  },
  {
    id: 'sleep',
    label: 'Sleep',
    startTime: '03:00',
    endTime: '13:00',
    icon: 'moon',
    accent: '#64748b',
    isSleep: true,
    note: 'Rest & recovery',
  },
];

export const TOPIC_COLOR_PRESETS = [
  '#f59e0b',
  '#06b6d4',
  '#f97316',
  '#3b82f6',
  '#eab308',
  '#8b5cf6',
  '#10b981',
  '#ec4899',
  '#ef4444',
  '#14b8a6',
];

export function createInitialState(): AppState {
  const todayKey = getLogicalDateKey(new Date(), 4);

  return {
    topics: DEFAULT_TOPICS,
    timetable: DEFAULT_TIMETABLE,
    days: {
      [todayKey]: {
        dateKey: todayKey,
        selectedTopicIds: ['power-bi'],
        tasks: [
          {
            id: 'init-bi-1',
            topicId: 'power-bi',
            title: 'Power BI core practice & notes',
            done: false,
            minutes: 90,
          },
          {
            id: 'init-bi-2',
            topicId: 'power-bi',
            title: 'Build / polish one visual or DAX measure',
            done: false,
            minutes: 60,
          },
        ],
        includeRevision: true,
        revisionDone: false,
        learningNote: '',
        routineDoneIds: [],
        updatedAt: new Date().toISOString(),
      },
    },
    vacations: [],
    revisionItems: [],
    notes: [
      {
        id: 'welcome-bi-note',
        title: 'Power BI Quick Reference & Notion Hub',
        content:
          '# Power BI Study Notes\n\nWrite your own quick notes, DAX formulas, or SQL snippets here — everything auto-syncs across your laptop and phone via Supabase.\n\n- Switch to the **Notion Library** tab above to read your live private Power BI pages from Notion.\n- Paste any Notion page URL below to keep a direct shortcut (or embed a published page).\n\n```dax\nTotal Sales = SUM(Sales[Amount])\nSales YoY % = DIVIDE([Total Sales] - [Sales LY], [Sales LY])\n```',
        topicId: 'power-bi',
        pinned: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    settings: {
      theme: 'dark',
      dayResetHour: 4,
      startDate: todayKey,
      firstDayBiOnly: true,
      rotationA: ['power-bi', 'js'],
      rotationB: ['js', 'react', 'sql'],
      chimeEnabled: false,
      displayName: 'Study OS',
    },
  };
}
