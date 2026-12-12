import {
  BarChart3,
  Database,
  FileBarChart2,
  GitBranch,
  History,
  LayoutDashboard,
  Settings,
  Sparkles,
  Wand2,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  id: string;
  to: string;
  label: string;
  description: string;
  group: 'workspace' | 'pipeline' | 'system';
  icon: LucideIcon;
  keywords: string[];
}

export const NAVIGATION_ITEMS: NavItem[] = [
  {
    id: 'overview',
    to: '/',
    label: 'Overview',
    description: 'Platform readiness, live API health, and pipeline capability matrix',
    group: 'workspace',
    icon: LayoutDashboard,
    keywords: ['home', 'dashboard', 'health', 'status', 'telemetry'],
  },
  {
    id: 'datasets',
    to: '/datasets',
    label: 'Datasets',
    description: 'CSV and Excel dataset ingestion and schema registry',
    group: 'workspace',
    icon: Database,
    keywords: ['csv', 'excel', 'upload', 'files', 'ingestion'],
  },
  {
    id: 'profiling',
    to: '/profiling',
    label: 'Data Profiling',
    description: 'Column distributions, null detection, and anomaly discovery',
    group: 'pipeline',
    icon: BarChart3,
    keywords: ['profile', 'anomalies', 'nulls', 'schema', 'quality'],
  },
  {
    id: 'cleaning',
    to: '/cleaning',
    label: 'Data Cleaning',
    description: 'Deterministic cleaning rules and transformation engine preview',
    group: 'pipeline',
    icon: Wand2,
    keywords: ['trim', 'deduplicate', 'normalize', 'clean', 'sanitize'],
  },
  {
    id: 'recommendations',
    to: '/recommendations',
    label: 'AI Recommendations',
    description: 'AI-assisted data repair proposals awaiting human approval',
    group: 'pipeline',
    icon: Sparkles,
    keywords: ['ai', 'suggestions', 'proposals', 'approve'],
  },
  {
    id: 'workflows',
    to: '/workflows',
    label: 'Workflow Builder',
    description: 'Composable, reproducible multi-step cleaning pipelines',
    group: 'pipeline',
    icon: GitBranch,
    keywords: ['pipeline', 'dag', 'steps', 'automation'],
  },
  {
    id: 'history',
    to: '/history',
    label: 'Execution History',
    description: 'Audit trail of pipeline runs, row diffs, and execution timings',
    group: 'system',
    icon: History,
    keywords: ['logs', 'runs', 'audit', 'jobs'],
  },
  {
    id: 'reports',
    to: '/reports',
    label: 'Reports',
    description: 'Quality scorecards and exportable compliance summaries',
    group: 'system',
    icon: FileBarChart2,
    keywords: ['export', 'summary', 'analytics', 'compliance'],
  },
  {
    id: 'settings',
    to: '/settings',
    label: 'Settings',
    description: 'Workspace preferences, auth validation foundation, and design tokens',
    group: 'system',
    icon: Settings,
    keywords: ['preferences', 'auth', 'theme', 'tokens', 'config'],
  },
];

export const NAV_GROUPS: Array<{ id: NavItem['group']; label: string }> = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'pipeline', label: 'Data Pipeline' },
  { id: 'system', label: 'Operations' },
];
