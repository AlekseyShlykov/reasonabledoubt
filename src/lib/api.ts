import { CASE_POOL_MAX } from './storage';

const apiOrigin = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');

export interface VerdictSession {
  id: string;
  created_at: string;
  locale: string;
  case1_verdict?: boolean;
  case2_verdict?: boolean;
  case3_verdict?: boolean;
  case4_verdict?: boolean;
  case5_verdict?: boolean;
  case6_verdict?: boolean;
  case7_verdict?: boolean;
  case8_verdict?: boolean;
  case9_verdict?: boolean;
  case10_verdict?: boolean;
  case1_time_ms?: number;
  case2_time_ms?: number;
  case3_time_ms?: number;
  case4_time_ms?: number;
  case5_time_ms?: number;
  case6_time_ms?: number;
  case7_time_ms?: number;
  case8_time_ms?: number;
  case9_time_ms?: number;
  case10_time_ms?: number;
  completed: boolean;
  completed_at?: string;
  user_agent?: string;
}

export type CaseStatistics = Record<number, { guilty: number; notGuilty: number }>;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiOrigin}/api${path}`, {
    ...options,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `Request failed (${response.status})`);
  }
  return response.status === 204 ? undefined as T : response.json();
}

async function write(path: string, body: unknown, method = 'POST'): Promise<void> {
  try {
    await request<void>(path, { method, body: JSON.stringify(body) });
  } catch (error) {
    console.error('Unable to save game data:', error);
  }
}

export function createOrUpdateSession(sessionId: string, locale: string, userAgent?: string): Promise<void> {
  return write('/sessions', { sessionId, locale, userAgent });
}

/** Round positions 1..5 are stored separately from canonical case votes. */
export function updateVerdict(sessionId: string, roundNumber: number, verdict: boolean, timeMs: number): Promise<void> {
  return write(`/sessions/${encodeURIComponent(sessionId)}/verdict`, { roundNumber, verdict, timeMs }, 'PATCH');
}

export function recordCaseVote(caseId: number, verdict: boolean, sessionId: string): Promise<void> {
  return write('/votes', { caseId, verdict, sessionId });
}

export function markCompleted(sessionId: string): Promise<void> {
  return write(`/sessions/${encodeURIComponent(sessionId)}/complete`, {});
}

export function getAllSessions(password: string): Promise<VerdictSession[]> {
  return request('/admin/sessions', { headers: { Authorization: `Bearer ${password}` } });
}

export function getCompletedSessions(password: string): Promise<VerdictSession[]> {
  return request('/admin/sessions?completed=true', { headers: { Authorization: `Bearer ${password}` } });
}

function emptyCaseStats(): CaseStatistics {
  return Object.fromEntries(Array.from({ length: CASE_POOL_MAX }, (_, i) => [i + 1, { guilty: 0, notGuilty: 0 }]));
}

export async function getCaseStatisticsDetailed(): Promise<{ stats: CaseStatistics; loadError: string | null }> {
  try {
    return { stats: await request<CaseStatistics>('/statistics'), loadError: null };
  } catch (error) {
    console.error('Unable to load community statistics:', error);
    return { stats: emptyCaseStats(), loadError: error instanceof Error ? error.message : 'Unknown error' };
  }
}

export async function getCaseStatistics(): Promise<CaseStatistics> {
  return (await getCaseStatisticsDetailed()).stats;
}

export async function getCaseVoteStats(caseId: number): Promise<{ guilty: number; notGuilty: number }> {
  const stats = await getCaseStatistics();
  return stats[caseId] || { guilty: 0, notGuilty: 0 };
}
