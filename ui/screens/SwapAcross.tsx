// Swapping a material in every recipe that uses it (docs/adr/0041-recipe-tools-from-the-core.md, stage 3):
// for Custer Spar gone, or a new lot. Each recipe is worked out in turn, as Swap materials does for one;
// any oxide that comes out short is asked about, recipe by recipe, and a recipe whose question is left
// unanswered is left out. Any result can be looked at; then one click saves them all, each as a new
// revision of its recipe, and a summary names those to test fire, those left out, and the batch sheets
// now behind their recipe.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Plan } from '@glazecalc/core/recipe';
import { api, errorText, type Access, type RecipeHead } from '../api';
import type { BatchSheet } from '../batch';
import * as choose from '../choose';
import { sameName, type MaterialLibrary, type RecipeContent } from '../chemistry';
import { useFormulaView } from '../formulaView';
import { listOf, oldMaterials, statusWords } from '../recipeNotes';
import { oxideWords } from '../recipeWords';
import { cautionsFor, nearShort, problemWords, setUpSwap, swappedLines, type SwapSetup } from '../swap';
import { leftOutWhy, materialsUsed, recipesUsing, sheetsBehind, swapsOf } from '../swapAcross';
import { InItsPlace, ShortfallQuestion, SwapResult, type Swapped } from './Swap';
import { useHeadingFocus, useStaleOn } from './ToolView';

type Answers = NonNullable<Swapped['answers']>;

/** Where a recipe stands, with the revision it was worked out from. */
type Item = (
  | { state: 'waiting' }
  | { state: 'asks'; setup: SwapSetup; plan: Plan; chosen: Record<string, string | undefined> }
  | { state: 'ready'; swapped: Swapped }
  | { state: 'problem'; problem: string }
) & { revisionId?: string };

/** What was saved, and what was not. */
interface Summary {
  from: string;
  to: string;
  saved: RecipeHead[];
  leftOut: { name: string; why: string }[];
  sheets: { name: string; recipe: string }[];
}

const NONE: Answers = { tries: [], bringIn: [], avoid: [], uncapped: [] };
const CHANGED = 'It changed on another computer after it was worked out: work them out again.';
const LEAVE = '\u2014';

/** The recipes someone else is changing on another computer, by their name: none off a computer that syncs. */
async function checkedOut(): Promise<ReadonlyMap<string, string>> {
  try {
    if (!(await api.syncStatus())?.replica) return new Map();
    return new Map((await api.checkouts()).filter((c) => !c.mine).map((c) => [c.record, c.name]));
  } catch {
    return new Map();
  }
}

export function SwapAcross({
  recipes,
  library,
  access,
  sheets,
  from: firstFrom,
  unsaved,
  onSaved,
  onOpen,
  onClose
}: {
  recipes: RecipeHead[];
  library: MaterialLibrary;
  access: Access | null;
  sheets: BatchSheet[];
  /** The material to start with, '' for none yet. */
  from: string;
  /** The recipe open with changes not saved: left out, as saving it here would fork it. */
  unsaved: string | null;
  onSaved: (saved: RecipeHead[]) => void;
  onOpen: (recipe: RecipeHead) => void;
  onClose: () => void;
}) {
  const heading = useHeadingFocus();
  const firstSubstitute = (material: string) =>
    material.trim() ? (oldMaterials([{ material, amount: '1' }], library)[0]?.substitutes[0]?.name ?? '') : '';
  const [from, setFrom] = useState(firstFrom);
  const [to, setTo] = useState(() => firstSubstitute(firstFrom));
  const [typing, setTyping] = useState(false);
  const [mode, setMode] = useState<'suggest' | 'gram'>('suggest');
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(() => new Set());
  const [items, setItems] = useState<ReadonlyMap<string, Item>>(() => new Map());
  const [running, setRunning] = useState<{ done: number; of: number; on: string } | null>(null);
  const [looking, setLooking] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  /** What is chosen to answer every recipe short of an oxide with, before it is. */
  const [forAll, setForAll] = useState<Record<string, string>>({});
  const { additions } = useFormulaView();
  /** Counts the runs, so work that comes back after its inputs changed, or the screen closed, is dropped. */
  const runs = useRef(0);
  const stopping = useRef(false);
  useEffect(() => () => void (runs.current += 1), []);

  const old = useMemo(
    () => (from.trim() ? (oldMaterials([{ material: from, amount: '1' }], library)[0] ?? null) : null),
    [from, library]
  );
  const users = useMemo(() => recipesUsing(recipes, library, access, from), [recipes, library, access, from]);
  const used = useMemo(() => materialsUsed(recipes, access), [recipes, access]);
  const names = useMemo(
    () => [...library.names.filter((n) => n.yours), ...library.names.filter((n) => !n.yours)].map((n) => n.name),
    [library]
  );
  // The recipes someone is changing on another computer, whose save the vault refuses: read when the
  // view opens, and again before saving.
  const [held, setHeld] = useState<ReadonlyMap<string, string>>(() => new Map());
  useEffect(() => {
    let gone = false;
    void checkedOut().then((now) => !gone && setHeld(now));
    return () => {
      gone = true;
    };
  }, []);
  const why = (r: RecipeHead, by = held) => leftOutWhy(r, access, unsaved, by);
  const swapping = to.trim() !== '' && from.trim() !== '' && !sameName(to, from);
  const nameOf = (r: RecipeHead) => r.content.name || 'Untitled';
  /** Changed since it was worked out, as when a sync brought another's revision: what was worked out is
   * not saved over it (ADR 41). */
  const moved = (r: RecipeHead) => {
    const from = items.get(r.recordId)?.revisionId;
    return !!from && from !== r.revisionId;
  };
  const ready = users.filter(
    (r) => !skipped.has(r.recordId) && !why(r) && !moved(r) && items.get(r.recordId)?.state === 'ready'
  );
  const asking = users.filter((r) => !skipped.has(r.recordId) && !moved(r) && items.get(r.recordId)?.state === 'asks');
  const answered = asking.filter((r) => {
    const item = items.get(r.recordId) as Extract<Item, { state: 'asks' }>;
    return item.plan.shortfalls.every((short) => item.chosen[short.oxide] !== undefined);
  });

  /** Anything chosen again drops what was worked out. */
  const stale = () => {
    runs.current += 1;
    setRunning(null);
    setItems(new Map());
    setLooking(null);
    setProblem('');
  };
  // A material changed elsewhere, or its analysis, drops what was worked out from the old.
  useStaleOn([library], stale);
  const put = (recordId: string, item: Item) => setItems((now) => new Map(now).set(recordId, item));

  /** One recipe's suggested amounts, with what was answered. */
  const suggestOne = async (setup: SwapSetup, answers: Answers): Promise<Item> => {
    const bringIn = answers.bringIn.flatMap((name) => setup.job.standard.filter((r) => r.name === name));
    const outcome = await choose.swap({ step: 'suggest', job: setup.job, answers: { ...answers, bringIn } });
    if ('problem' in outcome) return { state: 'problem', problem: problemWords(outcome.problem) };
    if (!('suggestion' in outcome)) return { state: 'problem', problem: 'It could not be worked out.' };
    return {
      state: 'ready',
      swapped: { setup, lines: swappedLines(setup, outcome.suggestion.materials), suggestion: outcome.suggestion, answers }
    };
  };

  /** One recipe worked out: gram for gram, or planned and, unless it asks, its amounts suggested. */
  const workOutOne = async (r: RecipeHead): Promise<Item> => {
    const setup = setUpSwap(r.content, swapsOf(r.content, library, from, to), library);
    if ('problem' in setup) return { state: 'problem', problem: setup.problem };
    try {
      if (mode === 'gram') {
        const outcome = await choose.swap({ step: 'gram', job: setup.job });
        if ('problem' in outcome) return { state: 'problem', problem: problemWords(outcome.problem) };
        if (!('materials' in outcome)) return { state: 'problem', problem: 'It could not be worked out.' };
        return { state: 'ready', swapped: { setup, lines: swappedLines(setup, outcome.materials) } };
      }
      const planned = await choose.swap({ step: 'plan', job: setup.job });
      if ('problem' in planned) return { state: 'problem', problem: problemWords(planned.problem) };
      if (!('plan' in planned)) return { state: 'problem', problem: 'It could not be worked out.' };
      if (planned.plan.shortfalls.length) return { state: 'asks', setup, plan: planned.plan, chosen: {} };
      return await suggestOne(setup, NONE);
    } catch (e) {
      return { state: 'problem', problem: errorText(e) };
    }
  };

  /** Works out each recipe in turn, `work` saying how, with progress, until done or stopped. */
  const inTurn = async (todo: RecipeHead[], work: (r: RecipeHead) => Promise<Item>) => {
    const mine = ++runs.current;
    stopping.current = false;
    setProblem('');
    for (const [i, r] of todo.entries()) {
      if (mine !== runs.current || stopping.current) break;
      setRunning({ done: i, of: todo.length, on: r.recordId });
      const item = await work(r);
      if (mine !== runs.current) return;
      put(r.recordId, { ...item, revisionId: r.revisionId });
    }
    if (mine === runs.current) setRunning(null);
  };

  const workOut = () => {
    if (typing && typeof library.resolve(to) === 'string') {
      setProblem(`${to.trim()} is not a material Glaze Vault knows.`);
      return;
    }
    setSummary(null);
    setLooking(null);
    const todo = users.filter((r) => !skipped.has(r.recordId) && !why(r));
    setItems(new Map(todo.map((r) => [r.recordId, { state: 'waiting' }])));
    void inTurn(todo, workOutOne);
  };

  const workOutAnswered = () =>
    void inTurn(answered, async (r) => {
      const item = items.get(r.recordId) as Extract<Item, { state: 'asks' }>;
      const bringIn = [...new Set(Object.values(item.chosen).filter((name): name is string => !!name))];
      try {
        return await suggestOne(item.setup, { ...NONE, bringIn });
      } catch (e) {
        return { state: 'problem', problem: errorText(e) };
      }
    });

  /** A recipe looked at, worked out again with a material left out or allowed more. */
  const again = (r: RecipeHead, change: (answers: Answers) => Answers) => {
    const item = items.get(r.recordId);
    if (item?.state !== 'ready' || !item.swapped.answers) return;
    const { setup, answers } = item.swapped;
    void inTurn([r], async () => {
      try {
        return await suggestOne(setup, change(answers!));
      } catch (e) {
        return { state: 'problem', problem: errorText(e) };
      }
    });
  };

  const save = async () => {
    setSaving(true);
    setProblem('');
    try {
      const heldNow = await checkedOut();
      setHeld(heldNow);
      const toSave = ready.filter((r) => !why(r, heldNow));
      const changes = toSave.map((r) => {
        const item = items.get(r.recordId) as Extract<Item, { state: 'ready' }>;
        return [r.revisionId, { ...r.content, lines: item.swapped.lines }] as [string, RecipeContent];
      });
      const saved = await api.saveRecords<RecipeContent>('recipe', changes);
      const leftOut = users
        .filter((r) => !toSave.includes(r))
        .map((r) => {
          const item = items.get(r.recordId);
          const reason =
            why(r, heldNow) ??
            (skipped.has(r.recordId)
              ? 'You left it out.'
              : moved(r)
                ? CHANGED
                : item?.state === 'asks'
                ? 'Its question was not answered.'
                : item?.state === 'problem'
                  ? item.problem
                  : 'It was not worked out.');
          return { name: nameOf(r), why: reason };
        });
      const behind = sheetsBehind(sheets, saved).map((sheet) => ({
        name: sheet.content.name || 'Untitled',
        recipe: nameOf(saved.find((r) => r.recordId === sheet.content.recipe)!)
      }));
      onSaved(saved);
      setSummary({ from: from.trim(), to: to.trim(), saved, leftOut, sheets: behind });
      runs.current += 1;
      setItems(new Map());
      setLooking(null);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  /** Recipes short of each oxide, for answering them all alike. */
  const oxidesAsked = [
    ...new Set(
      asking.flatMap((r) => (items.get(r.recordId) as Extract<Item, { state: 'asks' }>).plan.shortfalls.map((s) => s.oxide))
    )
  ].filter(
    (oxide) =>
      asking.filter((r) =>
        (items.get(r.recordId) as Extract<Item, { state: 'asks' }>).plan.shortfalls.some((s) => s.oxide === oxide)
      ).length > 1
  );
  const answerAll = (oxide: string, name: string) =>
    setItems((now) => {
      const next = new Map(now);
      for (const r of asking) {
        const item = now.get(r.recordId) as Extract<Item, { state: 'asks' }>;
        const short = item.plan.shortfalls.find((s) => s.oxide === oxide);
        if (!short) continue;
        if (name === LEAVE) next.set(r.recordId, { ...item, chosen: { ...item.chosen, [oxide]: '' } });
        else if (short.choices.some((c) => String(c.name) === name)) {
          next.set(r.recordId, { ...item, chosen: { ...item.chosen, [oxide]: name } });
        }
      }
      return next;
    });

  const statusOf = (r: RecipeHead): string => {
    const reason = why(r);
    if (reason) return reason;
    if (skipped.has(r.recordId)) return 'Left out';
    const item = items.get(r.recordId);
    if (!item) return '';
    if (moved(r)) return CHANGED;
    if (running?.on === r.recordId) return 'Working it out…';
    if (item.state === 'waiting') return running ? 'Waiting' : 'Not worked out: stopped before it';
    if (item.state === 'asks') return `Asks about ${listOf(item.plan.shortfalls.map((s) => oxideWords(s.oxide)))}`;
    if (item.state === 'problem') return item.problem;
    const { suggestion, setup } = item.swapped;
    if (!suggestion) return 'Swapped gram for gram';
    const cautions = cautionsFor(suggestion.cautions, setup.body).length + (setup.body ? 1 : 0);
    return `${nearShort(suggestion)}${cautions ? `; ${cautions === 1 ? '1 caution' : `${cautions} cautions`}` : ''}`;
  };

  const lookedAt = looking ? users.find((r) => r.recordId === looking) : undefined;
  const lookedItem = looking && lookedAt && !moved(lookedAt) ? items.get(looking) : undefined;

  return (
    <main className="settings compare swap no-print">
      <div className="row">
        <h1 ref={heading} tabIndex={-1}>Swap a material in every recipe</h1>
        <button type="button" className="end" onClick={onClose}>
          Done
        </button>
      </div>
      <p className="hint">
        Every recipe that uses a material, worked out with another in its place, as <strong>Swap materials</strong> does
        for one, then saved in one step, each as a new revision. Nothing is saved until you save. Each recipe keeps its
        earlier revisions, to compare with or go back to.
      </p>

      <div className="details swap-across-what">
        <div className="detail">
          <label htmlFor="swap-across-from">Material to swap out</label>
          <input
            id="swap-across-from"
            list="swap-across-used"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setTo(firstSubstitute(e.target.value));
              setTyping(false);
              setSkipped(new Set());
              setSummary(null);
              stale();
            }}
          />
          <datalist id="swap-across-used">
            {used.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          {old && <span className="swap-old">{statusWords(old)}</span>}
        </div>
        <div className="detail">
          <span className="label">In its place</span>
          <InItsPlace
            material={from.trim()}
            substitutes={old?.substitutes ?? []}
            to={to}
            typing={typing}
            library={library}
            keep="Choose…"
            onChoose={(chosen, typed) => {
              setTo(chosen);
              setTyping(typed);
              stale();
            }}
          />
        </div>
      </div>
      <datalist id="swap-materials">
        {names.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <fieldset className="plain swap-across-how">
        <legend className="label">How</legend>
        <label className="check">
          <input
            type="radio"
            name="swap-across-how"
            checked={mode === 'suggest'}
            onChange={() => {
              setMode('suggest');
              stale();
            }}
          />
          Suggest amounts for each, to bring its fired oxides back
        </label>
        <label className="check">
          <input
            type="radio"
            name="swap-across-how"
            checked={mode === 'gram'}
            onChange={() => {
              setMode('gram');
              stale();
            }}
          />
          Gram for gram
        </label>
      </fieldset>

      <h2 className="section-heading">
        {from.trim() ? `Recipes that use ${from.trim()} (${users.length})` : 'Recipes that use it'}
      </h2>
      {from.trim() && !users.length && <p className="hint">No recipe whose chemistry you read uses {from.trim()}.</p>}
      {users.length > 0 && (
        <table className="lines swap-across-lines">
          <thead>
            <tr>
              <th scope="col">Recipe</th>
              <th scope="col">Swapped</th>
              <th scope="col">
                <span className="visually-hidden">Look</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((r) => {
              const reason = why(r);
              const item = items.get(r.recordId);
              return (
                <tr key={r.recordId}>
                  <td>
                    <label className="check">
                      <input
                        type="checkbox"
                        aria-label={`Swap in ${nameOf(r)}`}
                        checked={!reason && !skipped.has(r.recordId)}
                        disabled={!!reason || !!running || saving}
                        onChange={(e) => {
                          const next = new Set(skipped);
                          if (e.target.checked) next.delete(r.recordId);
                          else next.add(r.recordId);
                          setSkipped(next);
                        }}
                      />
                      {nameOf(r)}
                    </label>
                  </td>
                  <td className={reason || moved(r) || item?.state === 'problem' ? 'warn' : undefined}>
                    {statusOf(r)}
                  </td>
                  <td>
                    {item?.state === 'ready' && !skipped.has(r.recordId) && !moved(r) && (
                      <button
                        type="button"
                        className="link"
                        aria-label={`Look at ${nameOf(r)}`}
                        aria-expanded={looking === r.recordId}
                        onClick={() => setLooking(looking === r.recordId ? null : r.recordId)}
                      >
                        {looking === r.recordId ? 'Close' : 'Look'}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <div className="row">
        <button
          type="button"
          className="primary"
          disabled={!swapping || !users.length || !!running || saving}
          onClick={workOut}
        >
          Work them out
        </button>
        {running && (
          <button type="button" onClick={() => (stopping.current = true)}>
            Stop
          </button>
        )}
        <button type="button" className="primary" disabled={!ready.length || !!running || saving} onClick={() => void save()}>
          {saving ? 'Saving…' : ready.length === 1 ? 'Save 1 recipe' : `Save ${ready.length} recipes`}
        </button>
      </div>
      <p role="status" className="hint">
        {running ? `Working out ${running.done + 1} of ${running.of}…` : ''}
      </p>
      {problem && (
        <p role="alert" className="error">
          {problem}
        </p>
      )}

      {asking.length > 0 && (
        <section aria-labelledby="swap-across-short">
          <h2 id="swap-across-short" className="section-heading">
            Bring back what {from.trim()} gave
          </h2>
          <p className="hint">A recipe whose question is not answered is left out when you save.</p>
          {oxidesAsked.map((oxide) => {
            // Each material offered for the oxide, and in how many of the recipes short of it: answering
            // them all with one answers only those it is offered for.
            const shorts = asking.flatMap((r) =>
              (items.get(r.recordId) as Extract<Item, { state: 'asks' }>).plan.shortfalls.filter((s) => s.oxide === oxide)
            );
            const offered = [...new Set(shorts.flatMap((s) => s.choices.map((c) => String(c.name))))].map((name) => ({
              name,
              count: shorts.filter((s) => s.choices.some((c) => String(c.name) === name)).length
            }));
            return (
              <div key={oxide} className="detail swap-across-all">
                <label htmlFor={`swap-across-all-${oxide}`}>Every recipe short of {oxideWords(oxide)}</label>
                {/* Chosen, then answered with the button: a select that acted on change would answer them all
                    as the arrow keys went by. */}
                <div className="row">
                  <select
                    id={`swap-across-all-${oxide}`}
                    value={forAll[oxide] ?? ''}
                    disabled={!!running}
                    onChange={(e) => setForAll({ ...forAll, [oxide]: e.target.value })}
                  >
                    <option value="">Choose for them all…</option>
                    {offered.map(({ name, count }) => (
                      <option key={name} value={name}>
                        {name} ({count === shorts.length ? `all ${count}` : `${count} of ${shorts.length}`})
                      </option>
                    ))}
                    <option value={LEAVE}>Leave it out (all {shorts.length})</option>
                  </select>
                  <button
                    type="button"
                    disabled={!forAll[oxide] || !!running}
                    onClick={() => answerAll(oxide, forAll[oxide]!)}
                  >
                    Answer them all
                  </button>
                </div>
              </div>
            );
          })}
          {asking.map((r) => {
            const item = items.get(r.recordId) as Extract<Item, { state: 'asks' }>;
            return (
              <div key={r.recordId} className="swap-across-question">
                <h3>{nameOf(r)}</h3>
                {item.plan.shortfalls.map((short) => (
                  <ShortfallQuestion
                    key={short.oxide}
                    short={short}
                    setup={item.setup}
                    group={`swap-across-${r.recordId}-${short.oxide}`}
                    chosen={item.chosen[short.oxide]}
                    disabled={!!running}
                    onChoose={(name) => put(r.recordId, { ...item, chosen: { ...item.chosen, [short.oxide]: name } })}
                  />
                ))}
              </div>
            );
          })}
          <div className="row">
            <button type="button" className="primary" disabled={!answered.length || !!running} onClick={workOutAnswered}>
              {answered.length === 1 ? 'Work out the 1 answered' : `Work out the ${answered.length} answered`}
            </button>
          </div>
        </section>
      )}

      {lookedAt && lookedItem?.state === 'ready' && (
        <section aria-labelledby="swap-across-look" className="swap-across-look">
          <h2 id="swap-across-look" className="section-heading">
            {nameOf(lookedAt)}
          </h2>
          <SwapResult
            canTry={false}
            recipe={lookedAt.content}
            library={library}
            additions={additions}
            swapped={lookedItem.swapped}
            saved={false}
            busy={!!running}
            onLeaveOut={(name) =>
              again(lookedAt, (a) => ({
                ...a,
                avoid: [...a.avoid, name],
                bringIn: a.bringIn.filter((n) => n !== name),
                tries: a.tries.filter((t) => t.name !== name && t.line !== name)
              }))
            }
            onAllowMore={(more) => again(lookedAt, (a) => ({ ...a, uncapped: [...a.uncapped, ...more] }))}
          />
        </section>
      )}

      {summary && (
        <section aria-label="Saved" className="swap-across-summary">
          <p role="status">
            Saved {summary.saved.length === 1 ? '1 recipe' : `${summary.saved.length} recipes`} with {summary.to} in place of{' '}
            {summary.from}, each as a new revision.
          </p>
          <h3 className="section-heading">Test fire before making them in quantity</h3>
          <ul className="plain-list" aria-label="To test fire">
            {summary.saved.map((r) => (
              <li key={r.recordId}>
                <button type="button" className="link" onClick={() => onOpen(r)}>
                  {nameOf(r)}
                </button>{' '}
                <span className="hint">revision {r.number}</span>
              </li>
            ))}
          </ul>
          {summary.leftOut.length > 0 && (
            <>
              <h3 className="section-heading">Left out</h3>
              <ul className="plain-list" aria-label="Left out">
                {summary.leftOut.map((r) => (
                  <li key={r.name}>
                    {r.name}: {r.why}
                  </li>
                ))}
              </ul>
            </>
          )}
          {summary.sheets.length > 0 && (
            <>
              <h3 className="section-heading">Batch sheets now behind their recipe</h3>
              <ul className="plain-list" aria-label="Batch sheets now behind">
                {summary.sheets.map((sheet) => (
                  <li key={`${sheet.name} ${sheet.recipe}`}>
                    {sheet.name} <span className="hint">({sheet.recipe})</span>
                  </li>
                ))}
              </ul>
              <p className="hint">
                Whoever manages batch sheets makes each again from its recipe, once the recipe has been test fired.
              </p>
            </>
          )}
        </section>
      )}
    </main>
  );
}
