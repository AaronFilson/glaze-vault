// Swapping materials in a recipe (docs/adr/0041-recipe-tools-from-the-core.md, stage 2): each material
// no longer made or hard to get for one used in its place now, or any material for any other, at the
// same amounts or with amounts suggested to bring the old recipe's unity formula back, asking first what
// should bring back an oxide that comes out short. As Fit's, the result goes into the editor or is saved
// as a recipe of its own.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Plan, Suggestion } from '@glazecalc/core/recipe';
import { errorText } from '../api';
import * as choose from '../choose';
import { analyse, oxideLabel, OXIDES, sameName, type MaterialLibrary, type RecipeContent, type RecipeLine } from '../chemistry';
import { useFormulaView } from '../formulaView';
import { leadNote, listOf, marketsWords, statusWords, type Substitute } from '../recipeNotes';
import { cautionWords, oxideWords, recipeWords, suppliesWords } from '../recipeWords';
import {
  alikeNames,
  BODY_CAUTION,
  cautionsFor,
  firstSwaps,
  nearWords,
  problemWords,
  setUpSwap,
  swappedLines,
  swapRows,
  triesOf,
  type SwapRow,
  type SwapSetup
} from '../swap';
import type { SwapRecord } from '../swapRun';
import { StartedAgain, useHeadingFocus, useStaleOn } from './ToolView';

/** The select's value for a material typed in, rather than one the catalog names: no material's name. */
const ANOTHER = '(another material)';

/** What Suggest amounts asked, and what has been answered: for each short oxide, the material chosen to
 * bring it back, or '' to leave it short. */
interface Question {
  setup: SwapSetup;
  tries: SwapRecord[];
  plan: Plan;
  chosen: Record<string, string>;
}

/** A swap worked out: its lines, and with suggested amounts what the core said of them. */
export interface Swapped {
  setup: SwapSetup;
  lines: RecipeLine[];
  suggestion?: Suggestion<SwapRecord>;
  /** The answers it was worked out with, to work it out again with a material left out or allowed more. */
  answers?: { tries: SwapRecord[]; bringIn: string[]; avoid: string[]; uncapped: string[] };
}

export function Swap({
  recipe,
  library,
  onReplaceLead,
  onUse,
  onSaveNew,
  onClose,
  restarted = false
}: {
  recipe: RecipeContent;
  library: MaterialLibrary;
  /** Opens Replace lead (stage 5), offered beside a material with lead; absent when the recipe has none to
   * replace. */
  onReplaceLead?: () => void;
  /** Puts the swapped lines in the editor as unsaved changes; absent when the recipe may not change. */
  onUse?: (lines: RecipeLine[]) => void;
  /** Saves the swapped recipe as a new one; absent when the person may not make recipes. */
  onSaveNew?: (content: RecipeContent) => Promise<void>;
  onClose: () => void;
  /** It started again with a newer revision of its recipe, which a sync brought (Recipes.tsx). */
  restarted?: boolean;
}) {
  const heading = useHeadingFocus();
  const rows = useMemo(() => swapRows(recipe, library), [recipe, library]);
  const [chosen, setChosen] = useState<Map<number, string>>(() => firstSwaps(rows));
  /** Lines whose material is to be swapped for one typed in. */
  const [typing, setTyping] = useState<Set<number>>(() => new Set());
  const [tries, setTries] = useState<string[]>([]);
  const [trying, setTrying] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [question, setQuestion] = useState<Question | null>(null);
  const [swapped, setSwapped] = useState<Swapped | null>(null);
  const [saved, setSaved] = useState(false);
  const { additions } = useFormulaView();
  /** Counts the runs, so one that comes back after its inputs changed, or the screen closed, is dropped. */
  const runs = useRef(0);
  useEffect(() => () => void (runs.current += 1), []);

  const swapsChosen = rows.filter((row) => {
    const to = chosen.get(row.index)?.trim();
    return to && !sameName(to, row.line.material);
  }).length;
  const names = useMemo(
    () => [...library.names.filter((n) => n.yours), ...library.names.filter((n) => !n.yours)].map((n) => n.name),
    [library]
  );

  /** Anything changed drops what was asked and worked out. */
  const stale = () => {
    runs.current += 1;
    setBusy(false);
    setQuestion(null);
    setSwapped(null);
    setProblem('');
    setSaved(false);
  };
  // A material changed elsewhere, or its analysis, drops what was worked out from the old.
  useStaleOn([library], stale);
  const pick = (index: number, to: string) => {
    setChosen(new Map(chosen).set(index, to));
    stale();
  };

  /** Runs a step in the worker; null when it failed (said) or was overtaken. */
  const step = async (work: Parameters<typeof choose.swap>[0]) => {
    const mine = ++runs.current;
    setBusy(true);
    setProblem('');
    try {
      const outcome = await choose.swap(work);
      if (mine !== runs.current) return null;
      setBusy(false);
      if ('problem' in outcome) {
        setProblem(problemWords(outcome.problem));
        return null;
      }
      return outcome;
    } catch (e) {
      if (mine === runs.current) {
        setBusy(false);
        setProblem(errorText(e));
      }
      return null;
    }
  };

  const setUp = () => {
    const setup = setUpSwap(recipe, chosen, library);
    if ('problem' in setup) {
      setProblem(setup.problem);
      return null;
    }
    return setup;
  };

  const gramForGram = async () => {
    stale();
    const setup = setUp();
    if (!setup) return;
    const outcome = await step({ step: 'gram', job: setup.job });
    if (outcome && 'materials' in outcome) setSwapped({ setup, lines: swappedLines(setup, outcome.materials) });
  };

  const workOut = async (setup: SwapSetup, answers: NonNullable<Swapped['answers']>) => {
    setSwapped(null);
    setSaved(false);
    const bringIn = answers.bringIn.flatMap((name) => setup.job.standard.filter((r) => r.name === name));
    const outcome = await step({
      step: 'suggest',
      job: setup.job,
      answers: { bringIn, tries: answers.tries, avoid: answers.avoid, uncapped: answers.uncapped }
    });
    if (outcome && 'suggestion' in outcome) {
      setSwapped({ setup, lines: swappedLines(setup, outcome.suggestion.materials), suggestion: outcome.suggestion, answers });
    }
  };

  const suggest = async () => {
    stale();
    const setup = setUp();
    if (!setup) return;
    const tried = triesOf(library, tries);
    if ('problem' in tried) {
      setProblem(tried.problem);
      return;
    }
    const outcome = await step({ step: 'plan', job: setup.job });
    if (!outcome || !('plan' in outcome)) return;
    const { plan } = outcome;
    if (plan.shortfalls.length) {
      setQuestion({
        setup,
        tries: tried,
        plan,
        chosen: Object.fromEntries(plan.shortfalls.map((short) => [short.oxide, String(short.choices[0]?.name ?? '')]))
      });
    } else {
      await workOut(setup, { tries: tried, bringIn: [], avoid: [], uncapped: [] });
    }
  };

  /** Worked out again with what was answered, and a material left out or allowed more. */
  const again = (change: (answers: NonNullable<Swapped['answers']>) => NonNullable<Swapped['answers']>) => {
    if (swapped?.answers) void workOut(swapped.setup, change(swapped.answers));
  };

  const addTry = (name: string) => {
    if (!name.trim() || tries.some((t) => sameName(t, name))) return;
    setTries([...tries, name.trim()]);
    stale();
  };

  return (
    <main className="settings compare swap no-print">
      <div className="row">
        <h1 ref={heading} tabIndex={-1}>Swap materials in {recipe.name || 'Untitled'}</h1>
        <button type="button" className="end" onClick={onClose}>
          Done
        </button>
      </div>
      {restarted && <StartedAgain />}
      <p className="hint">
        For a material no longer made or hard to get, what is used in its place now; or any material for any other, such
        as a new lot for the old. <strong>Suggest amounts</strong> then works out amounts that bring the recipe’s fired
        oxides back, changing it as little as it can. Nothing changes until you use or save the result.
      </p>

      <h2 className="section-heading">Swaps</h2>
      <table className="lines swap-lines">
        <thead>
          <tr>
            <th scope="col">Material</th>
            <th scope="col" className="num">
              Amount
            </th>
            <th scope="col">In its place</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <SwapLine
              key={row.index}
              row={row}
              to={chosen.get(row.index) ?? ''}
              typing={typing.has(row.index)}
              library={library}
              onReplaceLead={onReplaceLead}
              onChoose={(to, typed) => {
                setTyping((now) => {
                  const next = new Set(now);
                  if (typed) next.add(row.index);
                  else next.delete(row.index);
                  return next;
                });
                pick(row.index, to);
              }}
            />
          ))}
        </tbody>
      </table>
      <datalist id="swap-materials">
        {names.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          addTry(trying);
          setTrying('');
        }}
      >
        <label htmlFor="swap-try">Also try</label>
        <input id="swap-try" list="swap-materials" value={trying} onChange={(e) => setTrying(e.target.value)} />
        <button type="submit" disabled={!trying.trim()}>
          Add
        </button>
      </form>
      {tries.length > 0 && (
        <p className="hint">
          To try, if it helps:{' '}
          {tries.map((name, i) => (
            <span key={name}>
              {i > 0 && ', '}
              {name}{' '}
              <button
                type="button"
                className="link"
                aria-label={`Do not try ${name}`}
                onClick={() => {
                  setTries(tries.filter((t) => t !== name));
                  stale();
                }}
              >
                (remove)
              </button>
            </span>
          ))}
        </p>
      )}

      <div className="row">
        <button type="button" className="primary" disabled={!swapsChosen || busy} onClick={() => void suggest()}>
          {busy ? 'Working it out…' : 'Suggest amounts'}
        </button>
        <button type="button" disabled={!swapsChosen || busy} onClick={() => void gramForGram()}>
          Swap gram for gram
        </button>
      </div>
      {!swapsChosen && <p className="hint">Choose a material to put in another’s place.</p>}
      {problem && (
        <p role="alert" className="error">
          {problem}
        </p>
      )}

      {question && (
        <section aria-labelledby="swap-short">
          <h2 id="swap-short" className="section-heading">
            Bring back what the old materials gave
          </h2>
          {question.plan.shortfalls.map((short) => (
            <ShortfallQuestion
              key={short.oxide}
              short={short}
              setup={question.setup}
              group={`swap-short-${short.oxide}`}
              chosen={question.chosen[short.oxide]}
              tryAbove
              onChoose={(name) => {
                // Another answer drops what the last ones worked out.
                runs.current += 1;
                setBusy(false);
                setSwapped(null);
                setSaved(false);
                setQuestion({ ...question, chosen: { ...question.chosen, [short.oxide]: name } });
              }}
            />
          ))}
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() =>
                void workOut(question.setup, {
                  tries: question.tries,
                  bringIn: [...new Set(Object.values(question.chosen).filter(Boolean))],
                  avoid: [],
                  uncapped: []
                })
              }
            >
              {busy ? 'Working it out…' : 'Work it out'}
            </button>
          </div>
        </section>
      )}

      {swapped && (
        <SwapResult
          recipe={recipe}
          library={library}
          additions={additions}
          swapped={swapped}
          saved={saved}
          busy={busy}
          onLeaveOut={(name) =>
            again((a) => ({
              ...a,
              avoid: [...a.avoid, name],
              bringIn: a.bringIn.filter((n) => n !== name),
              tries: a.tries.filter((t) => t.name !== name && t.line !== name)
            }))
          }
          onAllowMore={(names) => again((a) => ({ ...a, uncapped: [...a.uncapped, ...names] }))}
          onUse={onUse && (() => onUse(swapped.lines))}
          onSaveNew={
            onSaveNew &&
            (() =>
              void onSaveNew({ ...recipe, name: `${recipe.name || 'Untitled'}, swapped`, lines: swapped.lines })
                .then(() => setSaved(true))
                .catch((e) => setProblem(errorText(e))))
          }
        />
      )}
    </main>
  );
}

/** What should bring back an oxide a swap leaves short: up to three materials, or leaving it short (''). */
export function ShortfallQuestion({
  short,
  setup,
  group,
  chosen,
  tryAbove = false,
  disabled = false,
  onChoose
}: {
  short: Plan['shortfalls'][number];
  setup: SwapSetup;
  /** The radio buttons' name, one for each question on the page. */
  group: string;
  /** The material chosen, '' to leave it short, or undefined while unanswered. */
  chosen: string | undefined;
  /** Whether a material to try can be added above, for when none is offered. */
  tryAbove?: boolean;
  /** While the answers are being worked out. */
  disabled?: boolean;
  onChoose: (name: string) => void;
}) {
  return (
    <fieldset className="plain shortfall" disabled={disabled}>
      <legend>
        {listOf(short.from.map(String))} gave {oxideWords(short.oxide)}: {short.was.toFixed(3)} in the unity formula.
        With {listOf(short.instead.map(String))} it comes to {short.now.toFixed(3)}. Bring it back with:
      </legend>
      {short.choices.map((choice) => (
        <label key={String(choice.name)} className="check">
          <input
            type="radio"
            name={group}
            checked={chosen === String(choice.name)}
            onChange={() => onChoose(String(choice.name))}
          />
          <span>
            {String(choice.name)}{' '}
            <span className="hint">
              ({choice.percent}% {oxideLabel(short.oxide)})
              {soldIn(setup, String(choice.name))}
            </span>
          </span>
        </label>
      ))}
      <label className="check">
        <input type="radio" name={group} checked={chosen === ''} onChange={() => onChoose('')} />
        Leave it out ({short.now.toFixed(3)})
      </label>
      {!short.choices.length && (
        <p className="hint">No current material has much of it{tryAbove ? ': add one to try, above' : ''}.</p>
      )}
    </fieldset>
  );
}

/** Where a material offered for a short oxide is sold, when the catalog says: " · sold in Japan". */
function soldIn(setup: SwapSetup, name: string): string {
  const regions = setup.job.standard.find((r) => r.name === name)?.region ?? [];
  return regions.length ? ` · sold in ${marketsWords(regions)}` : '';
}

/** A line of the recipe and what is to take its material's place. */
function SwapLine({
  row,
  to,
  typing,
  library,
  onReplaceLead,
  onChoose
}: {
  row: SwapRow;
  to: string;
  typing: boolean;
  library: MaterialLibrary;
  onReplaceLead?: () => void;
  onChoose: (to: string, typed: boolean) => void;
}) {
  const material = row.line.material.trim();
  const lead = !!onReplaceLead && !row.line.addition && !!leadNote([{ material, amount: '1' }], library);
  return (
    <tr>
      <td>
        {material}
        {row.line.addition && <span className="hint"> (addition)</span>}
        {row.old && <span className="swap-old">{statusWords(row.old)}</span>}
      </td>
      <td className="num">{row.line.amount.trim() || '—'}</td>
      <td>
        <InItsPlace
          material={material}
          substitutes={row.old?.substitutes ?? []}
          to={to}
          typing={typing}
          library={library}
          keep="Keep it"
          onChoose={onChoose}
        />
        {lead && (
          <button type="button" className="link swap-lead" onClick={onReplaceLead}>
            Replace the lead instead…
          </button>
        )}
      </td>
    </tr>
  );
}

/**
 * What is to take a material's place: what the catalog names for it, each with where it is sold, whether
 * gram for gram, and whether it still has lead; or another material typed in (from the list with the id
 * swap-materials), said to be like for like or not; or `keep`, nothing.
 */
export function InItsPlace({
  material,
  substitutes,
  to,
  typing,
  library,
  keep,
  onChoose
}: {
  material: string;
  substitutes: Substitute[];
  to: string;
  typing: boolean;
  library: MaterialLibrary;
  keep: string;
  onChoose: (to: string, typed: boolean) => void;
}) {
  const named = substitutes.find((s) => s.name === to);
  const value = typing ? ANOTHER : named ? named.name : '';
  const alike = typing && to.trim() && material && !sameName(to, material) ? alikeNames(library, material, to) : null;
  return (
    <>
      <select
        aria-label={`In place of ${material}`}
        value={value}
        onChange={(e) => {
          const chosen = e.target.value;
          if (chosen === ANOTHER) onChoose('', true);
          else onChoose(chosen, false);
        }}
      >
        <option value="">{keep}</option>
        {substitutes.map((s) => (
          <option key={s.name} value={s.name}>
            {s.name}
            {s.regions.length > 0 && ` · sold in ${marketsWords(s.regions)}`}
            {s.like ? ' · gram for gram' : ' · not like for like'}
            {s.lead && ' · still has lead'}
          </option>
        ))}
        <option value={ANOTHER}>Another material…</option>
      </select>
      {typing && (
        <input
          aria-label={`Material in place of ${material}`}
          list="swap-materials"
          value={to}
          onChange={(e) => onChoose(e.target.value, true)}
        />
      )}
      {alike !== null && <span className="hint swap-alike">{alike ? ' Gram for gram.' : ' Not like for like.'}</span>}
    </>
  );
}

/** What the core worked out: a suggestion's amounts, a match's (stage 4), which has no question, or a
 * recipe without its lead (stage 5), which says what each material does only when it was rebuilt. */
type Worked = Pick<Suggestion<SwapRecord>, 'materials' | 'changes' | 'cautions'> & {
  report: Suggestion<SwapRecord>['report'] | null;
} & Partial<Pick<Suggestion<SwapRecord>, 'unused' | 'stillShort'>>;

/** The words that change with what was worked out. */
const KINDS = {
  swap: { section: 'Swapped', column: 'Swapped', use: 'Use the swapped recipe' },
  match: { section: 'Matched', column: 'Matched', use: 'Use the matched recipe' },
  lead: { section: 'Lead replaced', column: 'Replaced', use: 'Use the recipe without lead' }
} as const;

/** A swap worked out, a recipe matched with what is on hand, or one without its lead: how near it comes,
 * the amounts and chemistry before and after, what changed, and what to watch for; and the buttons to use
 * or keep it. */
export function SwapResult({
  recipe,
  library,
  additions,
  swapped,
  saved,
  busy,
  kind = 'swap',
  summary = '',
  watchFirst = [],
  watchLast = [],
  fixed = [],
  canTry = true,
  onLeaveOut,
  onAllowMore,
  onUse,
  onSaveNew
}: {
  recipe: RecipeContent;
  library: MaterialLibrary;
  additions: ReturnType<typeof useFormulaView>['additions'];
  swapped: { setup: Pick<SwapSetup, 'body' | 'swaps'>; lines: RecipeLine[]; suggestion?: Worked };
  saved: boolean;
  busy: boolean;
  /** A match may leave out any material it uses; a swap or a replacement, those it brought in. */
  kind?: keyof typeof KINDS;
  /** Said first, before how near it comes: what was done. */
  summary?: string;
  /** Said first under What to watch for, and last. */
  watchFirst?: string[];
  watchLast?: string[];
  /** Materials brought in that the result must keep, which are not offered to leave out. */
  fixed?: string[];
  /** Whether a material to try can be added above, as it can for one recipe but not across the vault. */
  canTry?: boolean;
  /** Works it out again without a material: its record's name, and the words of its line. */
  onLeaveOut: (name: string, line: string) => void;
  onAllowMore: (names: string[]) => void;
  onUse?: () => void;
  onSaveNew?: () => void;
}) {
  const match = kind === 'match';
  const words = KINDS[kind];
  const { setup, lines, suggestion } = swapped;
  const body = setup.body;
  const before = useMemo(() => analyse(recipe.lines, library, { body, additions }), [recipe.lines, library, body, additions]);
  const after = useMemo(() => analyse(lines, library, { body, additions }), [lines, library, body, additions]);
  // A body's fired oxides in percent, a glaze's unity formula.
  const figures = (analysis: typeof before): Record<string, number> | null =>
    !analysis?.result ? null : body ? analysis.result.analysis : analysis.result.umf;
  const was = figures(before);
  const now = figures(after);
  const places = body ? 2 : 3;
  const oxides = OXIDES.filter((oxide) => (was?.[oxide] ?? 0) >= 0.0005 || (now?.[oxide] ?? 0) >= 0.0005);
  const report = suggestion?.report;
  // What each line's material does, by the words of its line.
  const nameOf = new Map(suggestion?.materials.map((m) => [m.line, m.name]) ?? []);
  const use = (line: string) => report?.uses.find((u) => u.name === (nameOf.get(line) ?? line));
  const newLines = lines.filter((l) => !recipe.lines.some((r) => sameName(r.material, l.material)));
  const brought = new Set(
    match
      ? lines.filter((l) => nameOf.has(l.material)).map((l) => l.material)
      : newLines
          .filter((l) => !setup.swaps.some((s) => sameName(s.to, l.material)))
          .filter((l) => !fixed.some((f) => sameName(f, l.material)))
          .map((l) => l.material)
  );
  const leaded = setup.swaps.filter((s) => leadNote([{ material: s.to, amount: '1' }], library));
  const cautions = suggestion ? cautionsFor(suggestion.cautions, body) : [];
  const watch = [
    ...watchFirst,
    ...(body ? [BODY_CAUTION] : []),
    ...leaded.map((s) => `${s.to} still contains lead.`),
    ...cautions.map(cautionWords),
    ...(match ? ['This matches the fired oxides only: test a small batch first.'] : []),
    ...watchLast
  ];
  // A change to the same amount ("Redart 15 → 15", the clay kept in Keep the colour) says nothing.
  const changes = (suggestion?.changes.map(recipeWords) ?? []).filter((words) => !/ (\S+) → \1$/.test(words));
  const near = suggestion?.report
    ? nearWords({ report: suggestion.report }, kind === 'lead' ? 'lead' : 'old')
    : suggestion
      ? ''
      : 'Swapped gram for gram: the formula below shows what moved.';

  return (
    <section aria-label={words.section}>
      <p role="status" className="hint">
        {[summary, near].filter(Boolean).join(' ')}
      </p>
      <div className="table-scroll">
        <table className="compare-table">
          <caption>Amounts</caption>
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col" className="num">
                Now
              </th>
              <th scope="col" className="num">
                {words.column}
              </th>
              {report && <th scope="col">What it does</th>}
            </tr>
          </thead>
          <tbody>
            {[
              ...recipe.lines
                .filter((l) => l.material.trim())
                .map((l) => ({
                  material: l.material.trim(),
                  was: l.amount.trim(),
                  then: lines.find((n) => sameName(n.material, l.material))?.amount
                })),
              ...newLines.map((l) => ({ material: l.material, was: '', then: l.amount }))
            ].map((row, i) => {
              const what = row.then ? use(row.material) : undefined;
              return (
                <tr key={i}>
                  <th scope="row">{row.material}</th>
                  <td className="num">{row.was || '—'}</td>
                  <td className="num">{row.then || '—'}</td>
                  {report && (
                    <td>
                      {what && suppliesWords(what.supplies)}
                      {brought.has(row.material) && (
                        <>
                          {' '}
                          <button
                            type="button"
                            className="link"
                            disabled={busy}
                            aria-label={`Leave ${row.material} out`}
                            onClick={() => onLeaveOut(nameOf.get(row.material) ?? row.material, row.material)}
                          >
                            Leave out
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {was && now && (
          <table className="compare-table">
            <caption>{body ? 'Fired oxides, %' : 'Unity formula'}</caption>
            <thead>
              <tr>
                <th scope="col">Oxide</th>
                <th scope="col" className="num">
                  Now
                </th>
                <th scope="col" className="num">
                  {words.column}
                </th>
              </tr>
            </thead>
            <tbody>
              {oxides.map((oxide) => (
                <tr key={oxide}>
                  <th scope="row">{oxideLabel(oxide)}</th>
                  <td className="num">{(was[oxide] ?? 0).toFixed(places)}</td>
                  <td className="num">{(now[oxide] ?? 0).toFixed(places)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <h3 className="section-heading">What changed</h3>
      <ul className="plain-list" aria-label="What changed">
        {setup.swaps.map((s) => (
          <li key={`${s.from} ${s.to}`}>
            {s.to} in place of {s.from}
          </li>
        ))}
        {changes.map((change) => (
          <li key={change}>{change}</li>
        ))}
        {!!suggestion?.unused?.length && <li>Not needed: {listOf(suggestion.unused.map(String))}</li>}
      </ul>
      {!!suggestion?.stillShort?.length && (
        <p className="hint">Still short of {listOf(suggestion.stillShort.map(oxideWords))}.</p>
      )}
      {report && report.unreachable.length > 0 && (
        <p className="hint">
          Nothing {match ? 'on hand' : 'on offer'} has {listOf(report.unreachable.map(oxideWords))}.
          {match
            ? ' Add a material with it, above, to bring it back.'
            : canTry
              ? ' Add a material with it to try, above, to bring it back.'
              : ''}
        </p>
      )}
      {report?.capped.map((cap) => {
        const names = cap.members.map(String);
        return (
          <p key={names.join(' ')} className="hint">
            {cap.broken
              ? `${listOf(names)} could not be held to the ${Math.round(cap.most)}% suggested: the recipe has ${Math.round(cap.wouldBe)}%.`
              : `A closer match needs ${Math.round(cap.wouldBe)}% ${listOf(names)}, more than the ${Math.round(cap.most)}% suggested${
                  cap.why ? `: ${recipeWords(cap.why)}` : ''
                }.`}{' '}
            {!cap.broken && (
              <button type="button" className="link" disabled={busy} onClick={() => onAllowMore(names)}>
                Allow more
              </button>
            )}
          </p>
        );
      })}
      {report && report.couldHelp.length > 0 && (
        <p className="hint">
          Not used, but would bring it a little closer: {listOf(report.couldHelp.map((c) => String(c.name)))}.
        </p>
      )}
      {report && report.alike.length > 0 && (
        <ul className="plain-list hint" aria-label="Could stand in">
          {report.alike.map((pair) => (
            <li key={`${String(pair.used)} ${String(pair.other)}`}>
              {String(pair.other)} could stand in for {String(pair.used)}, if it is easier to get.
            </li>
          ))}
        </ul>
      )}
      {report?.cutShort && <p className="hint">It ran out of time to try every choice: this is the best it found.</p>}

      {watch.length > 0 && (
        <>
          <h3 className="section-heading">What to watch for</h3>
          <ul className="plain-list swap-watch" aria-label="What to watch for">
            {watch.map((words) => (
              <li key={words}>{words}</li>
            ))}
          </ul>
        </>
      )}

      <div className="row">
        {onUse && (
          <button type="button" className="primary" disabled={busy} onClick={onUse}>
            {words.use}
          </button>
        )}
        {onSaveNew && (
          <button type="button" disabled={saved || busy} onClick={onSaveNew}>
            {saved ? 'Saved' : 'Save as a new recipe'}
          </button>
        )}
      </div>
    </section>
  );
}
