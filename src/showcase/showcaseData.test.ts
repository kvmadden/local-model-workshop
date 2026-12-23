import { describe, it, expect } from 'vitest';
import { READERS, LINES, DEFAULT_LINE, SIG_FIELDS, scoreReply, allFieldsRight } from './showcaseData';

describe('showcase data', () => {
  it('shows the recorded verdicts: scorer v3 agrees with every stored field verdict', () => {
    let checked = 0;
    for (const reader of READERS) {
      for (const reply of [...reader.templates12, ...reader.dev25]) {
        const scored = scoreReply(reply, 'bedtime-prn-is-once-daily');
        for (const field of SIG_FIELDS) {
          expect(scored.marks[field], `${reader.name} ${reply.id} ${field}`).toBe(reply.score[field]);
          checked++;
        }
        expect(scored.allCorrect).toBe(reply.score.allCorrect);
      }
    }
    // 6 readers, 37 lines each, 6 fields: proves the sweep saw every reply.
    expect(checked).toBe(6 * 37 * 6);
  });

  it('matches the published counts under the fixed answer as written', () => {
    const counts = READERS.map((r) => [r.name, allFieldsRight(r.dev25, 'bedtime-prn-is-once-daily'), allFieldsRight(r.templates12, 'bedtime-prn-is-once-daily')]);
    expect(counts).toEqual([
      ['gpt-oss:20b', 24, 10],
      ['gemma4:31b', 25, 12],
      ['qwen3.8:27b', 25, 12],
      ['Rules parser', 25, 12],
      ['Copy control', 0, 0],
      ['Echo control', 0, 0],
    ]);
  });

  it('matches the published counts under the bedtime ruling', () => {
    const models = READERS.filter((r) => r.kind === 'model');
    expect(models.map((r) => allFieldsRight(r.dev25, 'bedtime-prn-has-no-schedule'))).toEqual([25, 24, 24]);
    expect(models.map((r) => allFieldsRight(r.templates12, 'bedtime-prn-has-no-schedule'))).toEqual([12, 10, 10]);
  });

  it('opens on a fictional line where the readers disagree', () => {
    const line = LINES.find((l) => l.id === DEFAULT_LINE)!;
    expect(line.input).toMatch(/^fict\w+ .*at bedtime as needed/);
    const verdicts = READERS.filter((r) => r.kind === 'model').map((r) => scoreReply(r.templates12.find((x) => x.id === DEFAULT_LINE)!, 'bedtime-prn-is-once-daily').allCorrect);
    expect(new Set(verdicts).size).toBe(2);
    expect(LINES).toHaveLength(12);
    for (const l of LINES) expect(l.input).toMatch(/^fict/);
  });
});
