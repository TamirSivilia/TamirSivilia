import type { Impact } from './rules.ts';

export const IMPACT_WEIGHT: Record<Impact, number> = { critical: 10, serious: 6, moderate: 3, minor: 1 };

export interface ScoredFinding {
  impact: string | null;
  nodeCount: number;
}

/**
 * Page score from 0 to 100. Each failing rule costs its impact weight, growing with the log of
 * how many elements fail, so one broken theme colour used 200 times does not zero a page but
 * still costs more than a single instance.
 */
export function pageScore(findings: ScoredFinding[]): number {
  let penalty = 0;
  for (const f of findings) {
    const w = IMPACT_WEIGHT[(f.impact ?? 'moderate') as Impact] ?? 3;
    penalty += w * (1 + Math.log2(Math.max(1, f.nodeCount)));
  }
  return Math.round(100 / (1 + penalty / 30));
}

export function siteScore(pageScores: number[]): number | null {
  if (pageScores.length === 0) return null;
  return Math.round(pageScores.reduce((a, b) => a + b, 0) / pageScores.length);
}

export function grade(score: number | null): string {
  if (score === null) return '–';
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

/** Rough effort estimate an agency can quote from: minutes per distinct rule plus per affected element. */
export function estimateFixHours(findings: { nodeCount: number; pageCount: number }[]): number {
  let minutes = 0;
  for (const f of findings) minutes += 30 + Math.min(f.nodeCount, 200) * 2;
  return Math.max(1, Math.round(minutes / 60));
}
