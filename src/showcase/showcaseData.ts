/**
 * Recorded replies for the showcase view. Nothing here calls a model. Every reply is read from a
 * committed run folder under eval/results and scored in the browser with scorer v3, the same
 * function the harness uses. `showcaseData.test.ts` checks that every verdict shown here equals the
 * verdict stored beside the reply, and that the counts equal the published tables.
 */
import type { SigGold, SigField } from '../eval/sigScore';
import { SIG_FIELDS } from '../eval/sigScore';
import { scoreCaseV3, parsePredictionV3 } from '../eval/sigScoreV3';
import { applyConvention, type Convention } from '../eval/decision';

import t12Gpt from '../../eval/results/heldout-v2/raw-gpt-oss_20b.jsonl?raw';
import t12Gemma from '../../eval/results/heldout-v2/raw-gemma4_31b.jsonl?raw';
import t12Qwen from '../../eval/results/heldout-v2/raw-qwen3.8_27b.jsonl?raw';
import t12Rules from '../../eval/results/2026-11-03-baselines-templates12/raw-baseline_rules.jsonl?raw';
import t12Copy from '../../eval/results/2026-11-03-baselines-templates12/raw-baseline_copy.jsonl?raw';
import t12Echo from '../../eval/results/2026-11-03-baselines-templates12/raw-mock_echo_.jsonl?raw';
import d25Gpt from '../../eval/results/2026-10-30-v2-run1/raw-gpt-oss_20b.jsonl?raw';
import d25Gemma from '../../eval/results/2026-10-30-v2-run1/raw-gemma4_31b.jsonl?raw';
import d25Qwen from '../../eval/results/2026-10-30-v2-run1/raw-qwen3.8_27b.jsonl?raw';
import d25Rules from '../../eval/results/2026-11-03-baselines-dev25/raw-baseline_rules.jsonl?raw';
import d25Copy from '../../eval/results/2026-11-03-baselines-dev25/raw-baseline_copy.jsonl?raw';
import d25Echo from '../../eval/results/2026-11-03-baselines-dev25/raw-mock_echo_.jsonl?raw';

export interface RecordedReply {
  id: string;
  input: string;
  gold: SigGold;
  output: string;
  latencyMs: number | null;
  score: Record<string, unknown>;
}

export type ReaderKind = 'model' | 'rules' | 'control';

export interface Reader {
  key: string;
  name: string;
  detail: string;
  kind: ReaderKind;
  templates12: RecordedReply[];
  dev25: RecordedReply[];
}

const parse = (text: string): RecordedReply[] =>
  text
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as RecordedReply)
    .sort((a, b) => a.id.localeCompare(b.id));

export const READERS: Reader[] = [
  { key: 'gpt-oss', name: 'gpt-oss:20b', detail: '20.9B · thinking low', kind: 'model', templates12: parse(t12Gpt), dev25: parse(d25Gpt) },
  { key: 'gemma', name: 'gemma4:31b', detail: '31.7B · thinking off', kind: 'model', templates12: parse(t12Gemma), dev25: parse(d25Gemma) },
  { key: 'qwen', name: 'qwen3.8:27b', detail: '27.8B · thinking off', kind: 'model', templates12: parse(t12Qwen), dev25: parse(d25Qwen) },
  { key: 'rules', name: 'Rules parser', detail: 'No model · short rules', kind: 'rules', templates12: parse(t12Rules), dev25: parse(d25Rules) },
  { key: 'copy', name: 'Copy control', detail: 'Copies the line into fields', kind: 'control', templates12: parse(t12Copy), dev25: parse(d25Copy) },
  { key: 'echo', name: 'Echo control', detail: 'Repeats the prompt back', kind: 'control', templates12: parse(t12Echo), dev25: parse(d25Echo) },
];

/** The readers shown as columns. The echo control returns no JSON, so it lives in the score band. */
export const COLUMN_READERS = READERS.filter((r) => r.key !== 'echo');

/** The 12 template lines, each with a made-up drug name. */
export const LINES = READERS[0].templates12.map((r) => ({ id: r.id, input: r.input, gold: r.gold }));

/** The line that decided the ranking: an as-needed line anchored at bedtime. */
export const DEFAULT_LINE = 'h08';

export const FIELD_LABELS: Record<SigField, { label: string; key: string }> = {
  drug: { label: 'Drug', key: 'drug' },
  dose: { label: 'Dose each time', key: 'dose_per_administration' },
  frequency: { label: 'Schedule', key: 'frequency' },
  timing: { label: 'Timing', key: 'timing' },
  prn: { label: 'As needed', key: 'prn' },
  prn_indication: { label: 'Reason', key: 'prn_indication' },
};

export { SIG_FIELDS };
export type { SigField, Convention };

export type FieldValue = { text: string; empty: boolean };

const fieldValue = (field: SigField, record: Record<string, unknown> | null): FieldValue => {
  if (!record) return { text: 'no JSON object', empty: true };
  const raw = field === 'dose' ? record.dose_per_administration : record[FIELD_LABELS[field].key];
  if (field === 'dose') {
    const dose = raw as { value?: unknown; unit?: unknown } | null | undefined;
    if (!dose || typeof dose !== 'object') return { text: 'none', empty: true };
    return { text: `${String(dose.value)} ${String(dose.unit ?? '')}`.trim(), empty: false };
  }
  if (field === 'prn') return raw === true ? { text: 'yes', empty: false } : raw === false ? { text: 'no', empty: false } : { text: 'none', empty: true };
  if (raw === null || raw === undefined || raw === '') return { text: 'none', empty: true };
  return { text: String(raw), empty: false };
};

export function goldValues(gold: SigGold, convention: Convention): Record<SigField, FieldValue> {
  const applied = applyConvention(gold, convention) as unknown as Record<string, unknown>;
  return Object.fromEntries(SIG_FIELDS.map((f) => [f, fieldValue(f, applied)])) as Record<SigField, FieldValue>;
}

export interface ScoredReply {
  values: Record<SigField, FieldValue>;
  marks: Record<SigField, boolean>;
  parsed: boolean;
  right: number;
  allCorrect: boolean;
  latencyMs: number | null;
}

export function scoreReply(reply: RecordedReply, convention: Convention): ScoredReply {
  const gold = applyConvention(reply.gold, convention);
  const score = scoreCaseV3(gold, reply.output, reply.input);
  const parsed = parsePredictionV3(reply.output).value as Record<string, unknown> | null;
  const values = Object.fromEntries(SIG_FIELDS.map((f) => [f, fieldValue(f, parsed)])) as Record<SigField, FieldValue>;
  const marks = Object.fromEntries(SIG_FIELDS.map((f) => [f, score[f]])) as Record<SigField, boolean>;
  return { values, marks, parsed: score.parsed, right: SIG_FIELDS.filter((f) => score[f]).length, allCorrect: score.allCorrect, latencyMs: reply.latencyMs };
}

/** Lines with every field right, under a convention, for one reader and one set. */
export function allFieldsRight(replies: RecordedReply[], convention: Convention): number {
  return replies.filter((r) => scoreReply(r, convention).allCorrect).length;
}
