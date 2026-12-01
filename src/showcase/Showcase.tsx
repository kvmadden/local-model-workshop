import { useMemo, useState } from 'react';
import { Sparkles, Check, X, KeyRound, FlaskConical, ShieldAlert, Scale, ArrowUpRight } from 'lucide-react';
import {
  COLUMN_READERS,
  READERS,
  LINES,
  DEFAULT_LINE,
  FIELD_LABELS,
  SIG_FIELDS,
  goldValues,
  scoreReply,
  allFieldsRight,
  type Convention,
  type Reader,
  type ScoredReply,
  type FieldValue,
  type SigField,
} from './showcaseData';

const RULES: { id: Convention; label: string; short: string }[] = [
  { id: 'bedtime-prn-is-once-daily', label: 'Fixed answer as written', short: 'As written' },
  { id: 'bedtime-prn-has-no-schedule', label: 'Bedtime ruling, 3 Nov 2026', short: 'Bedtime ruling' },
];

const KIND_LABEL: Record<Reader['kind'], string> = { model: 'Local model', rules: 'No model', control: 'Control' };

const isBedtimeAsNeeded = (id: string) => {
  const line = LINES.find((l) => l.id === id)!;
  return line.gold.prn && line.gold.timing === 'bedtime';
};

function verdict(lineId: string, convention: Convention, scored: Map<string, ScoredReply>): string {
  if (isBedtimeAsNeeded(lineId)) {
    return convention === 'bedtime-prn-is-once-daily'
      ? 'gpt-oss:20b reads "at bedtime as needed" as no fixed schedule. The fixed answer says once daily. Switch to the bedtime ruling and the ranking flips.'
      : 'Under the bedtime ruling there is no fixed schedule. Now only gpt-oss:20b matches. The rules parser ran with the rule as written.';
  }
  const misses = COLUMN_READERS.filter((r) => r.kind !== 'control' && !scored.get(r.key)!.allCorrect);
  if (misses.length === 0) return 'All three models and the rules parser match every field. Only the copy control misses.';
  return `${misses.map((m) => m.name).join(' and ')} differ from the fixed answer here.`;
}

const Mark = ({ ok }: { ok: boolean }) =>
  ok ? (
    <span className="inline-flex items-center justify-center shrink-0 w-6 h-6 rounded-full bg-emerald-950/80 text-emerald-400" role="img" aria-label="matches">
      <Check className="w-4 h-4" strokeWidth={3} />
    </span>
  ) : (
    <span className="inline-flex items-center justify-center shrink-0 w-6 h-6 rounded-full bg-rose-500 text-white" role="img" aria-label="does not match">
      <X className="w-4 h-4" strokeWidth={3} />
    </span>
  );

const Value = ({ value }: { value: FieldValue }) => (
  <span title={value.text} className={`font-mono text-[15px] leading-snug truncate min-w-0 ${value.empty ? 'italic text-slate-500' : 'text-slate-100'}`}>
    {value.text}
  </span>
);

// Ten monospace characters fit the card: 0.6em each, so 6em must stay inside the card's width.
const HERO_TEXT = 'text-[clamp(18px,13cqi,40px)] leading-tight';

const BigMark = ({ ok }: { ok: boolean }) =>
  ok ? (
    <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-emerald-950/80 text-emerald-400" role="img" aria-label="matches">
      <Check className="w-6 h-6" strokeWidth={3} />
    </span>
  ) : (
    <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-rose-500 text-white" role="img" aria-label="does not match">
      <X className="w-6 h-6" strokeWidth={3} />
    </span>
  );

const Tally = ({ right }: { right: number }) => (
  <div className="flex items-center gap-2 shrink-0">
    <div className="flex gap-1" aria-hidden="true">
      {SIG_FIELDS.map((f, i) => (
        <span key={f} className={`h-2 w-2.5 rounded-sm ${i < right ? 'bg-emerald-400' : 'bg-rose-500'}`} />
      ))}
    </div>
    <span className="font-mono text-xs text-slate-300 w-9 text-right">{right}/6</span>
  </div>
);

export function Showcase() {
  const [lineId, setLineId] = useState(DEFAULT_LINE);
  const [convention, setConvention] = useState<Convention>('bedtime-prn-is-once-daily');
  const [showAll, setShowAll] = useState(false);

  const line = LINES.find((l) => l.id === lineId)!;
  const gold = goldValues(line.gold, convention);

  const scored = useMemo(() => {
    const map = new Map<string, ScoredReply>();
    for (const r of COLUMN_READERS) map.set(r.key, scoreReply(r.templates12.find((x) => x.id === lineId)!, convention));
    return map;
  }, [lineId, convention]);

  const disagree = useMemo(() => {
    const set = new Set<string>();
    for (const l of LINES) {
      const miss = READERS.some((r) => r.kind !== 'control' && !scoreReply(r.templates12.find((x) => x.id === l.id)!, convention).allCorrect);
      if (miss) set.add(l.id);
    }
    return set;
  }, [convention]);

  const band = useMemo(
    () => READERS.map((r) => ({ reader: r, dev25: allFieldsRight(r.dev25, convention), t12: allFieldsRight(r.templates12, convention) })),
    [convention],
  );

  // On a phone the focal field is the one where readers split, or the schedule when they agree.
  const focus: SigField =
    SIG_FIELDS.find((f) => COLUMN_READERS.some((r) => r.kind !== 'control' && !scored.get(r.key)!.marks[f])) ?? 'frequency';

  const ruleToggle = (compact: boolean) => (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-950 border border-slate-800 p-1" role="group" aria-label="Rule for at bedtime as needed">
      {RULES.map((r) => {
        const active = r.id === convention;
        return (
          <button
            key={r.id}
            type="button"
            data-testid={compact ? undefined : `rule-${r.id}`}
            onClick={() => setConvention(r.id)}
            aria-pressed={active}
            className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400 ${
              active ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
            }`}
          >
            {compact ? r.short : r.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      data-testid="showcase"
      data-theme="dark"
      className="h-screen bg-slate-950 text-slate-100 flex flex-col gap-3 lg:gap-4 p-4 lg:px-8 lg:py-5 overflow-x-hidden font-sans antialiased"
    >
      <header className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 lg:p-2.5 bg-indigo-950/80 border border-indigo-800/50 rounded-xl text-indigo-400 shadow-md shrink-0">
            <Sparkles className="w-5 h-5 lg:w-6 lg:h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[17px] sm:text-lg lg:text-xl font-bold tracking-tight text-slate-100 truncate">Local Model Workshop</h1>
            <p className="hidden lg:block text-xs text-slate-400 font-medium">Recorded runs on fictional medication instructions</p>
          </div>
        </div>
        <div className="hidden lg:flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-800/60 bg-amber-950/80 px-3 py-1.5 text-xs font-semibold text-amber-400">
            <FlaskConical className="w-3.5 h-3.5" /> Development data
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300">
            <Scale className="w-3.5 h-3.5" /> No model chosen yet
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-900/60 bg-rose-950/60 px-3 py-1.5 text-xs font-semibold text-rose-300">
            <ShieldAlert className="w-3.5 h-3.5" /> Not for patient care
          </span>
          <a
            href="./"
            className="ml-2 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg border border-slate-700 bg-slate-800 text-sm text-slate-100 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"
          >
            Open the workshop <ArrowUpRight className="w-4 h-4" />
          </a>
        </div>
              </header>

      {/* The focal card: one line, every reader, field by field */}
      <main className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
        <div className="shrink-0 bg-gradient-to-br from-indigo-950/70 via-slate-900 to-slate-900 border-b border-slate-800 px-4 py-4 lg:px-6 lg:py-5">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 lg:gap-8">
            <div className="min-w-0">
              <p className="text-[11px] lg:text-xs font-semibold uppercase tracking-wider text-indigo-300">
                Line <span className="font-mono">{lineId}</span> · one of 12 fictional template lines
              </p>
              <p data-testid="showcase-line" className="mt-1.5 text-[21px] lg:text-[28px] leading-tight font-semibold text-white break-words">
                “{line.input}”
              </p>
              <p data-testid="showcase-verdict" className="mt-2 text-[13px] lg:text-sm text-slate-300 leading-relaxed max-w-3xl">
                {verdict(lineId, convention, scored)}
              </p>
            </div>
            <div className="hidden lg:flex flex-col items-end gap-2 shrink-0 w-[440px]">
              {ruleToggle(false)}
              <p className="text-xs text-slate-500">This rule decides the schedule on bedtime as-needed lines.</p>
            </div>
          </div>
        </div>

        {/* Desktop: the one row that decides this line */}
        <div className="hidden lg:flex flex-1 min-h-0 flex-col px-6 py-4 gap-3">
          <div className="flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-baseline gap-3">
              <span className="text-base font-bold text-slate-100">{showAll ? 'All six fields' : FIELD_LABELS.frequency.label}</span>
              {!showAll && <span className="font-mono text-xs text-slate-500">frequency</span>}
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Instruction lines">
              <span className="text-xs text-slate-500 mr-2">Line</span>
              {LINES.map((l) => {
                const active = l.id === lineId;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLineId(l.id)}
                    aria-pressed={active}
                    aria-label={`Line ${l.id}${disagree.has(l.id) ? ', readers disagree' : ''}`}
                    className={`relative w-[44px] min-h-[44px] rounded-lg font-mono text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400 ${
                      active ? 'bg-slate-800 text-slate-100 font-semibold' : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800/60'
                    }`}
                  >
                    {l.id.slice(1)}
                    {disagree.has(l.id) && <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-rose-400" aria-hidden="true" />}
                  </button>
                );
              })}
              <button
                type="button"
                data-testid="show-all-fields"
                onClick={() => setShowAll((v) => !v)}
                aria-expanded={showAll}
                className="ml-3 min-h-[44px] px-4 rounded-lg border border-slate-700 bg-slate-800 text-sm text-slate-100 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"
              >
                {showAll ? 'Show the schedule only' : 'Show all fields'}
              </button>
            </div>
          </div>

          {!showAll && (
            <>
              <div className="grid grid-cols-6 gap-3 flex-1 min-h-0">
                <div className="[container-type:inline-size] rounded-2xl bg-indigo-950/60 border border-indigo-800/60 p-5 flex flex-col justify-between min-w-0">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-indigo-200">
                      <KeyRound className="w-4 h-4" /> Fixed answer
                    </div>
                    <div className="text-xs text-indigo-300/70 mt-0.5">{convention === 'bedtime-prn-is-once-daily' ? 'Gold label as written' : 'With the bedtime ruling'}</div>
                  </div>
                  <div>
                    <div className={`font-mono ${HERO_TEXT} font-semibold whitespace-nowrap ${gold.frequency.empty ? 'italic text-indigo-300/70' : 'text-white'}`}>{gold.frequency.text}</div>
                    <div className="mt-2 text-sm text-indigo-300/80 truncate">Scored against</div>
                  </div>
                  <div className="h-10" aria-hidden="true" />
                </div>
                {COLUMN_READERS.map((r) => {
                  const s = scored.get(r.key)!;
                  const ok = s.marks.frequency;
                  return (
                    <div
                      key={r.key}
                      data-testid={`hero-${r.key}`}
                      data-match={ok ? 'yes' : 'no'}
                      className={`[container-type:inline-size] rounded-2xl p-5 flex flex-col justify-between min-w-0 border ${
                        ok ? 'bg-slate-950/40 border-slate-800' : 'bg-rose-950/60 border-rose-500/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-100 truncate">{r.name}</div>
                        <div className={`text-xs mt-0.5 ${r.kind === 'model' ? 'text-indigo-300/80' : r.kind === 'rules' ? 'text-emerald-400/90' : 'text-slate-500'}`}>
                          {KIND_LABEL[r.kind]}
                        </div>
                      </div>
                      <div>
                        <div className={`font-mono ${HERO_TEXT} font-semibold whitespace-nowrap ${s.values.frequency.empty ? 'italic text-slate-500' : 'text-slate-100'}`}>
                          {s.values.frequency.text}
                        </div>
                        <div className={`mt-2 text-sm ${ok ? 'text-emerald-400' : 'text-rose-300'}`}>{ok ? 'Matches' : 'Differs'}</div>
                      </div>
                      <BigMark ok={ok} />
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-6 gap-3 shrink-0 border-t border-slate-800 pt-3">
                <div className="px-5 text-xs leading-6 text-slate-400">
                  <div>Fields right on this line</div>
                  <div>Every field right, 25 · 12 lines</div>
                </div>
                {COLUMN_READERS.map((r) => {
                  const b = band.find((x) => x.reader.key === r.key)!;
                  return (
                    <div key={r.key} className="px-5 font-mono text-[16px] leading-6 font-semibold">
                      <div className={scored.get(r.key)!.right === 6 ? 'text-slate-100' : 'text-rose-300'}>{scored.get(r.key)!.right}/6</div>
                      <div>
                        <Score n={b.dev25} of={25} />
                        <span className="text-slate-600"> · </span>
                        <Score n={b.t12} of={12} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="shrink-0 px-5 text-xs text-slate-500">
                Echo control, which repeats the prompt back, gets <span className="font-mono text-rose-300">0/25 · 0/12</span>. Temperature 0, JSON schema, recorded runs only.
              </p>
            </>
          )}

          {showAll && (
        <div
          data-testid="showcase-grid"
          role="table"
          aria-label="Field by field comparison"
          className="grid flex-1 min-h-0 -mx-6 -mb-4 border-t border-slate-800 grid-cols-[minmax(130px,0.75fr)_repeat(6,minmax(0,1fr))] grid-rows-[auto_repeat(6,minmax(0,1fr))_auto]"
        >
          <div className="px-5 py-3 flex items-end">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Field</span>
          </div>
          <div className="px-4 py-3 bg-indigo-950/60 border-l border-indigo-900/60">
            <div className="flex items-center gap-2 text-sm font-bold text-indigo-200">
              <KeyRound className="w-4 h-4" /> Fixed answer
            </div>
            <div className="text-xs text-indigo-300/70 mt-0.5">{convention === 'bedtime-prn-is-once-daily' ? 'Gold label as written' : 'With the bedtime ruling'}</div>
          </div>
          {COLUMN_READERS.map((r) => (
            <div key={r.key} className="px-4 py-3 border-l border-slate-800 min-w-0">
              <div className="text-sm font-bold text-slate-100 truncate">{r.name}</div>
              <div className={`text-xs mt-0.5 ${r.kind === 'model' ? 'text-indigo-300/80' : r.kind === 'rules' ? 'text-emerald-400/90' : 'text-slate-500'}`}>
                {KIND_LABEL[r.kind]}
              </div>
            </div>
          ))}

          {SIG_FIELDS.map((field) => (
            <Row key={field} field={field} gold={gold[field]} scored={scored} />
          ))}

          <div className="px-5 py-3 border-t border-slate-800 flex items-center">
            <span className="text-xs font-semibold text-slate-400">Fields right</span>
          </div>
          <div className="px-4 py-3 border-t border-indigo-900/60 bg-indigo-950/60 border-l border-l-indigo-900/60" />
          {COLUMN_READERS.map((r) => (
            <div key={r.key} className="px-4 py-3 border-t border-l border-slate-800 flex items-center">
              <Tally right={scored.get(r.key)!.right} />
            </div>
          ))}
        </div>
          )}
        </div>

        {/* Phone: the one field that decides this line */}
        <div className="lg:hidden flex-1 min-h-0 flex flex-col px-4 py-3" aria-label="Field comparison">
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-xs font-semibold text-slate-400">{FIELD_LABELS[focus].label}</span>
            <span className="text-[11px] text-slate-500">fields right</span>
          </div>
          <div className="flex items-center justify-between gap-3 min-h-[44px] rounded-lg bg-indigo-950/60 border border-indigo-900/60 px-3 mb-1">
            <span className="flex items-center gap-2 text-sm font-bold text-indigo-200">
              <KeyRound className="w-4 h-4" /> Fixed answer
            </span>
            <span className={`font-mono text-[15px] font-semibold ${gold[focus].empty ? 'italic text-indigo-300/70' : 'text-indigo-100'}`}>{gold[focus].text}</span>
          </div>
          <ul className="flex-1 min-h-0 flex flex-col justify-center gap-2">
            {COLUMN_READERS.map((r) => {
              const s = scored.get(r.key)!;
              const ok = s.marks[focus];
              return (
                <li key={r.key} className={`flex-1 flex items-center gap-3 min-h-[44px] max-h-[60px] px-3 rounded-lg ${ok ? '' : 'bg-rose-950/60 ring-1 ring-inset ring-rose-500/40'}`}>
                  <span className="w-[104px] shrink-0 text-[13px] font-semibold text-slate-200 truncate">{r.name}</span>
                  <span className="flex-1 min-w-0 flex items-center gap-2">
                    <Mark ok={ok} />
                    <Value value={s.values[focus]} />
                  </span>
                  <span className="font-mono text-xs text-slate-400 shrink-0">{s.right}/6</span>
                </li>
              );
            })}
          </ul>
          <div className="mt-2">{ruleToggle(true)}</div>
        </div>
      </main>

      <p className="lg:hidden shrink-0 text-center text-[11px] text-slate-500">Development data · no model chosen · not for patient care</p>
    </div>
  );
}

const Score = ({ n, of }: { n: number; of: number }) => (
  <span className={n === of ? 'text-emerald-400' : n === 0 ? 'text-rose-300' : 'text-amber-400'}>
    {n}/{of}
  </span>
);

function Row({ field, gold, scored }: { field: SigField; gold: FieldValue; scored: Map<string, ScoredReply> }) {
  const meta = FIELD_LABELS[field];
  return (
    <>
      <div className="px-5 border-t border-slate-800 flex flex-col justify-center min-h-[44px]">
        <span className="text-sm font-semibold text-slate-200">{meta.label}</span>
        <span className="font-mono text-[11px] text-slate-500 truncate">{meta.key.replace('_per_administration', '')}</span>
      </div>
      <div className="px-4 border-t border-indigo-900/60 bg-indigo-950/60 border-l border-l-indigo-900/60 flex items-center min-w-0 min-h-[44px]">
        <span className={`font-mono text-[15px] font-semibold truncate ${gold.empty ? 'italic text-indigo-300/70' : 'text-indigo-100'}`}>{gold.text}</span>
      </div>
      {COLUMN_READERS.map((r) => {
        const ok = scored.get(r.key)!.marks[field];
        return (
          <div
            key={r.key}
            data-testid={`cell-${r.key}-${field}`}
            data-match={ok ? 'yes' : 'no'}
            className={`px-4 border-t border-l border-slate-800 flex items-center justify-between gap-2 min-w-0 min-h-[44px] ${
              ok ? '' : 'bg-rose-950/60 shadow-[inset_0_0_0_1px_rgba(244,63,94,0.45)]'
            }`}
          >
            <Value value={scored.get(r.key)!.values[field]} />
            <Mark ok={ok} />
          </div>
        );
      })}
    </>
  );
}

export default Showcase;
