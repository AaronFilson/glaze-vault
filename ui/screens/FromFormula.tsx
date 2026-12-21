// New recipe from a formula (docs/adr/0041-recipe-tools-from-the-core.md, stage 6), as Glazecalc's Solve for
// a target: a unity formula or an oxide analysis typed in, or pasted from a paper or another app, made into a
// recipe in percent from the materials on hand, or from every material sold where the person buys (Aaron,
// 2026-12-19), with how near it comes oxide by oxide (the core's solveTarget, in the worker). The recipe opens
// in the editor as a new one not saved yet, or is saved as one, its notes naming the formula.
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Solved } from '@glazecalc/core/recipe';
import { errorText, type Access, type Revision } from '../api';
import * as choose from '../choose';
import { normalize, sameName, type MaterialLibrary, type RecipeContent } from '../chemistry';
import { Icon } from '../Icon';
import { soldApart } from '../lead';
import { rowsFor, type Use } from '../match';
import { EMPTY_ON_HAND, onHandListFor, withMaterials, type OnHandContent } from '../onHand';
import { listsIn, onHandReadable } from './OnHand';
import { leadNote, listOf } from '../recipeNotes';
import { cautionWords, recipeWords, suppliesWords } from '../recipeWords';
import {
  everyMaterial,
  fieldLabel,
  FORMULA_NAME,
  formulaColumns,
  moreOxides,
  nearSummary,
  newRecipe,
  readPasted,
  rowLabel,
  scaledWords,
  setUpSolve,
  signed,
  SOLVE_AFTER,
  SOLVE_CONES,
  SOLVE_MARKETS,
  solvedLines,
  sumWords,
  typedAmounts,
  VERDICTS,
  type FormulaKind,
  type MadeFrom,
  type SolveSetup
} from '../solve';
import { offeredRecords, problemWords } from '../swap';
import type { SwapRecord } from '../swapRun';
import { collectionLabel } from '../team';
import { useHeadingFocus, useStaleOn } from './ToolView';

/** A recipe worked out: what it was asked, and what the core gave back. */
interface Made {
  setup: SolveSetup;
  solved: Solved<SwapRecord>;
  kind: FormulaKind;
  amounts: Record<string, number>;
  from: MadeFrom;
  region: string;
  cone: string;
}

const USES: { use: Use; label: string }[] = [
  { use: 'may', label: 'May use' },
  { use: 'must', label: 'Must use' },
  { use: 'out', label: 'Leave out' }
];

const KINDS: { kind: FormulaKind; label: string }[] = [
  { kind: 'unity', label: 'A unity formula (moles, the fluxes adding up to 1)' },
  { kind: 'analysis', label: 'An oxide analysis (percent by weight)' }
];

const fieldId = (oxide: string) => `formula-oxide-${oxide}`;

export function FromFormula({
  library,
  lists,
  collection,
  access,
  names,
  onOpen,
  onSaveNew,
  onClose
}: {
  library: MaterialLibrary;
  /** The On hand lists this person can open, newest first. */
  lists: Revision<OnHandContent>[];
  /** The collection a new recipe goes in, whose list it starts from. */
  collection: string | null;
  access: Access | null;
  /** Collections' names, in a team's vault. */
  names: Record<string, string>;
  /** Opens the recipe in the editor as a new one, not saved yet. */
  onOpen?: (content: RecipeContent) => void;
  /** Saves the recipe as a new one. */
  onSaveNew?: (content: RecipeContent) => Promise<void>;
  onClose: () => void;
}) {
  const heading = useHeadingFocus();
  const listId = useId();
  const team = !!access?.team;
  const readable = onHandReadable(access);
  const [chosen, setChosen] = useState<string | null>(() =>
    team ? (onHandListFor(lists, collection)?.collectionId ?? collection ?? readable[0]?.id ?? null) : null
  );
  // A collection with two lists, made on two computers before they synced, has the materials of both.
  const list = useMemo(() => {
    const { list: newest, others } = listsIn(lists, team, chosen);
    return withMaterials(
      newest?.content ?? EMPTY_ON_HAND,
      others.flatMap((other) => other.content.materials),
      library
    );
  }, [lists, team, chosen, library]);
  const [kind, setKind] = useState<FormulaKind>('unity');
  const [values, setValues] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState<string[]>([]);
  const [paste, setPaste] = useState('');
  const [pasteSaid, setPasteSaid] = useState('');
  const [cone, setCone] = useState('');
  const [from, setFrom] = useState<MadeFrom>(() => (list.materials.length ? 'onHand' : 'every'));
  const [region, setRegion] = useState('');
  const [added, setAdded] = useState<string[]>([]);
  const [adding, setAdding] = useState('');
  const [uses, setUses] = useState<Map<string, Use>>(() => new Map());
  const [avoid, setAvoid] = useState<string[]>([]);
  const [uncapped, setUncapped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [made, setMade] = useState<Made | null>(null);
  const [name, setName] = useState(FORMULA_NAME);
  const [saved, setSaved] = useState(false);
  /** Counts the runs, so one that comes back after its inputs changed, or the screen closed, is dropped. */
  const runs = useRef(0);
  useEffect(() => () => void (runs.current += 1), []);

  const standard = useMemo(() => offeredRecords(library), [library]);
  const amounts = useMemo(() => typedAmounts(values), [values]);
  const leadWanted = (amounts.PbO ?? 0) > 0;
  /** The materials to choose how to use: the list's and those added, or only those added. */
  const listed = useMemo(() => {
    const all = from === 'onHand' ? [...list.materials, ...added] : added;
    return all.filter((n, i) => all.findIndex((m) => normalize(m) === normalize(n)) === i);
  }, [from, list.materials, added]);
  const rowsWith = (next: ReadonlyMap<string, Use>, more = added) => {
    const all = from === 'onHand' ? [...list.materials, ...more] : more;
    return rowsFor(
      all.filter((n, i) => all.findIndex((m) => normalize(m) === normalize(n)) === i),
      leadWanted,
      library,
      next
    );
  };
  const rows = useMemo(() => rowsFor(listed, leadWanted, library, uses), [listed, leadWanted, library, uses]);
  const pool = useMemo(() => (from === 'every' ? everyMaterial(standard, region).length : 0), [from, standard, region]);

  /** Anything changed drops what was worked out. */
  const stale = () => {
    runs.current += 1;
    setBusy(false);
    setMade(null);
    setProblem('');
    setSaved(false);
  };
  // A material changed elsewhere, or a list, drops what was worked out from the old.
  useStaleOn([library, lists.map((l) => l.revisionId).join(' ')], stale);
  const setValue = (oxide: string, text: string) => {
    setValues({ ...values, [oxide]: text });
    stale();
  };

  const run = async ({
    rowsNow = rows,
    avoidNow = avoid,
    uncappedNow = uncapped
  }: { rowsNow?: typeof rows; avoidNow?: string[]; uncappedNow?: string[] } = {}) => {
    stale();
    const setup = setUpSolve({ kind, values, from, rows: rowsNow, region, standard, cone }, library);
    if ('problem' in setup) {
      setProblem(setup.problem);
      return;
    }
    const mine = ++runs.current;
    setBusy(true);
    try {
      const outcome = await choose.swap({ step: 'solve', job: setup.job, avoid: avoidNow, uncapped: uncappedNow });
      if (mine !== runs.current) return;
      setBusy(false);
      if ('problem' in outcome) setProblem(problemWords(outcome.problem));
      else if ('solved' in outcome) {
        setMade({ setup, solved: outcome.solved, kind, amounts, from, region, cone });
      }
    } catch (e) {
      if (mine === runs.current) {
        setBusy(false);
        setProblem(errorText(e));
      }
    }
  };

  /** A material the result uses, left out: its row, if it has one, else it is avoided among every material. */
  const leaveOut = (record: string, line: string) => {
    const row = rows.find((r) => sameName(r.name, line));
    if (row) {
      const next = new Map(uses).set(row.name, 'out' as Use);
      setUses(next);
      void run({ rowsNow: rowsWith(next) });
    } else {
      const next = [...avoid, record];
      setAvoid(next);
      void run({ avoidNow: next });
    }
  };
  /** A material the report says would help, kept in as a must. */
  const mustUse = (record: string) => {
    const line = made?.setup.lineOf[record] ?? record;
    const row = rows.find((r) => sameName(r.name, line));
    const more = row ? added : [...added, line];
    const next = new Map(uses).set(row?.name ?? line, 'must' as Use);
    const avoidNow = avoid.filter((a) => a !== record);
    setAdded(more);
    setUses(next);
    setAvoid(avoidNow);
    void run({ rowsNow: rowsWith(next, more), avoidNow });
  };

  const addMaterial = (words: string) => {
    const material = words.trim();
    if (!material) return;
    if (!listed.some((n) => sameName(n, material))) setAdded([...added, material]);
    stale();
  };

  const recipe =
    made && newRecipe({ name, kind: made.kind, amounts: made.amounts, solved: made.solved, cone: made.cone });
  const columns = formulaColumns(extra);
  const others = moreOxides(extra);

  return (
    <main className="settings compare swap formula no-print">
      <div className="row">
        <h1 ref={heading} tabIndex={-1}>New recipe from a formula</h1>
        <button type="button" className="end" onClick={onClose}>
          Done
        </button>
      </div>
      <p className="hint">
        Type the unity formula or oxide analysis you are after, from a book, a paper or another app, and get a recipe
        from the materials you choose, with how near it comes. Nothing is saved until you save it.
      </p>

      <h2 className="section-heading">The formula</h2>
      <fieldset className="plain lead-choice">
        <legend>The formula is</legend>
        {KINDS.map((k) => (
          <label key={k.kind} className="check">
            <input
              type="radio"
              name="formula-kind"
              checked={kind === k.kind}
              onChange={() => {
                setKind(k.kind);
                stale();
              }}
            />
            {k.label}
          </label>
        ))}
      </fieldset>
      <div className="formula-columns">
        {columns.map((column) => (
          <fieldset
            key={column.id}
            className="plain formula-column"
            aria-describedby={column.id === 'fluxes' ? 'formula-sum' : undefined}
          >
            <legend>{column.label}</legend>
            <div className="details formula-fields">
              {column.oxides.map((oxide) => (
                <div key={oxide} className="detail">
                  <label htmlFor={fieldId(oxide)}>{fieldLabel(oxide)}</label>
                  <input
                    id={fieldId(oxide)}
                    inputMode="decimal"
                    autoComplete="off"
                    value={values[oxide] ?? ''}
                    onChange={(e) => setValue(oxide, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <p id="formula-sum" className="hint" aria-live="polite">
        {sumWords(kind, amounts)}
      </p>
      {others.length > 0 && (
        <div className="details lead-what">
          <div className="detail">
            <label htmlFor="formula-more">Another oxide</label>
            <select
              id="formula-more"
              value=""
              onChange={(e) => {
                if (e.target.value) setExtra([...extra, e.target.value]);
              }}
            >
              <option value="">Add a field for…</option>
              {others.map((oxide) => (
                <option key={oxide} value={oxide}>
                  {fieldLabel(oxide)}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="formula-paste">
        <label htmlFor="formula-paste">Paste from another app</label>
        <textarea
          id="formula-paste"
          rows={4}
          aria-describedby="formula-paste-hint"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
        />
        <p id="formula-paste-hint" className="hint">
          Oxides and amounts, such as SiO2 3.2 or Al2O3: 0.35, one or several to a line.
        </p>
        <div className="row">
          <button
            type="button"
            disabled={!paste.trim()}
            onClick={() => {
              const read = readPasted(paste);
              if (read.values) {
                setValues(read.values);
                setExtra(read.extra);
                stale();
              }
              setPasteSaid(read.said);
            }}
          >
            Fill in from the pasted text
          </button>
          <button
            type="button"
            onClick={() => {
              setValues({});
              setExtra([]);
              setPasteSaid('');
              stale();
              document.getElementById(fieldId(FIRST_FIELD))?.focus();
            }}
          >
            Clear the formula
          </button>
        </div>
        <p className="hint" role="status">
          {pasteSaid}
        </p>
      </div>

      <div className="details lead-what">
        <div className="detail">
          <label htmlFor="formula-cone">Fired to cone</label>
          <select
            id="formula-cone"
            aria-describedby="formula-cone-hint"
            value={cone}
            onChange={(e) => {
              setCone(e.target.value);
              stale();
            }}
          >
            <option value="">Not said</option>
            {SOLVE_CONES.map((c) => (
              <option key={c.cone} value={c.cone}>
                {c.cone}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="hint" id="formula-cone-hint">
        For the cautions, which judge a glaze by its firing, and the new recipe’s cone.
      </p>

      <h2 className="section-heading">The materials</h2>
      <fieldset className="plain lead-choice">
        <legend>Make it from</legend>
        <label className="check">
          <input
            type="radio"
            name="formula-from"
            checked={from === 'onHand'}
            onChange={() => {
              setFrom('onHand');
              setAvoid([]);
              stale();
            }}
          />
          The materials on hand{list.materials.length ? ` (${list.materials.length})` : ''}, as few as come near
        </label>
        <label className="check">
          <input
            type="radio"
            name="formula-from"
            checked={from === 'every'}
            onChange={() => {
              setFrom('every');
              setAvoid([]);
              stale();
            }}
          />
          Every material, yours and the standard ones, as few as come near
        </label>
      </fieldset>

      {from === 'onHand' && team && (
        <div className="row">
          <label htmlFor={listId}>On hand in</label>
          <select
            id={listId}
            value={chosen ?? ''}
            onChange={(e) => {
              setChosen(e.target.value);
              stale();
            }}
          >
            {readable.map((c) => (
              <option key={c.id} value={c.id}>
                {collectionLabel(c, access, names)}
                {lists.some((l) => l.collectionId === c.id) ? '' : ' (no list yet)'}
              </option>
            ))}
          </select>
        </div>
      )}
      {from === 'every' && (
        <>
          <div className="details lead-what">
            <div className="detail">
              <label htmlFor="formula-region">Materials sold in</label>
              <select
                id="formula-region"
                aria-describedby="formula-region-hint"
                value={region}
                onChange={(e) => {
                  setRegion(e.target.value);
                  stale();
                }}
              >
                {SOLVE_MARKETS.map((m) => (
                  <option key={m.region} value={m.region}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="hint" id="formula-region-hint">
            It chooses among {pool} materials {region ? 'sold there' : 'from every market'} for a glaze’s base, your
            own and the standard ones still made: no colorants, opacifiers or suspenders, none with lead, none that
            dissolves in water and no fluorine source. Where you buy is for this recipe only. Add any others to use
            below.
          </p>
          {leadWanted && (
            <p className="hint">
              The formula has lead, which none of these has: add a material with lead below to use one.
            </p>
          )}
        </>
      )}

      {rows.length > 0 ? (
        <table className="lines match-lines">
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col">In the recipe</th>
              <th scope="col">
                <span className="visually-hidden">Take off</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const mine = added.some((n) => sameName(n, row.name));
              return (
                <tr key={row.name}>
                  <td>
                    {row.name}
                    {row.lead && <span className="hint"> · has lead</span>}
                    {row.unusable && <span className="swap-old">{row.unusable}</span>}
                  </td>
                  <td>
                    <select
                      aria-label={`How the recipe uses ${row.name}`}
                      value={row.use}
                      disabled={!!row.unusable}
                      onChange={(e) => {
                        setUses(new Map(uses).set(row.name, e.target.value as Use));
                        stale();
                      }}
                    >
                      {USES.map(({ use, label }) => (
                        <option key={use} value={use}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    {mine && (
                      <button
                        type="button"
                        className="link"
                        aria-label={`Do not use ${row.name}`}
                        onClick={() => {
                          setAdded(added.filter((n) => !sameName(n, row.name)));
                          stale();
                        }}
                      >
                        <Icon name="x" size={12} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        from === 'onHand' && (
          <p className="hint">
            Nothing on the list yet: add the materials you have below, or make it from every material.
          </p>
        )
      )}
      {from === 'onHand' && rows.some((row) => row.lead) && !leadWanted && (
        <p className="hint">Materials with lead start left out, as the formula has none.</p>
      )}
      <datalist id="formula-materials">
        {library.names.map(({ name: n }) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          addMaterial(adding);
          setAdding('');
        }}
      >
        <label htmlFor="formula-add">Also use</label>
        <input id="formula-add" list="formula-materials" value={adding} onChange={(e) => setAdding(e.target.value)} />
        <button type="submit" disabled={!adding.trim()}>
          <Icon name="plus" />
          Add
        </button>
      </form>
      {from === 'onHand' && (
        <p className="hint">What you add or leave out here is for this recipe only; the list is kept in Settings.</p>
      )}

      <div className="row">
        <button type="button" className="primary" disabled={busy} onClick={() => void run()}>
          {busy ? 'Working it out…' : 'Make the recipe'}
        </button>
      </div>
      {problem && (
        <p role="alert" className="error">
          {problem}
        </p>
      )}

      {made && recipe && (
        <FormulaResult
          made={made}
          library={library}
          avoid={avoid}
          busy={busy}
          onLeaveOut={leaveOut}
          onMustUse={mustUse}
          onAllowAgain={() => {
            setAvoid([]);
            void run({ avoidNow: [] });
          }}
          onAllowMore={(more) => {
            const next = [...uncapped, ...more];
            setUncapped(next);
            void run({ uncappedNow: next });
          }}
        >
          <div className="details lead-what">
            <div className="detail">
              <label htmlFor="formula-name">Name</label>
              <input id="formula-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          </div>
          <div className="row">
            {onOpen && (
              <button type="button" className="primary" disabled={busy} onClick={() => onOpen(recipe)}>
                Open as a new recipe
              </button>
            )}
            {onSaveNew && (
              <button
                type="button"
                disabled={saved || busy}
                onClick={() =>
                  void onSaveNew(recipe)
                    .then(() => setSaved(true))
                    .catch((e) => setProblem(errorText(e)))
                }
              >
                {saved ? 'Saved' : 'Save as a new recipe'}
              </button>
            )}
          </div>
          <p className="hint">
            It is a glaze{made.cone ? ` for cone ${made.cone}` : ''}, its notes naming the formula and how near it came.
            Open it to change its details before saving.
          </p>
        </FormulaResult>
      )}
    </main>
  );
}

/** The first field, to come back to when the formula is cleared. */
const FIRST_FIELD = 'Li2O';

/** The recipe made: its amounts and what each material does, how near it comes oxide by oxide, what could
 * bring it nearer, and what to watch for. */
function FormulaResult({
  made,
  library,
  avoid,
  busy,
  onLeaveOut,
  onMustUse,
  onAllowAgain,
  onAllowMore,
  children
}: {
  made: Made;
  library: MaterialLibrary;
  avoid: string[];
  busy: boolean;
  onLeaveOut: (record: string, line: string) => void;
  onMustUse: (record: string) => void;
  onAllowAgain: () => void;
  onAllowMore: (names: string[]) => void;
  children: ReactNode;
}) {
  const { solved, setup } = made;
  const { report } = solved;
  const lines = solvedLines(solved);
  const lineOf = (record: unknown) => setup.lineOf[String(record)] ?? String(record);
  const use = (line: string) => report.uses.find((u) => lineOf(u.name) === line);
  const recordOf = (line: string) => solved.materials.find((m) => m.line === line)?.name ?? line;
  const leaded = lines.filter((l) => leadNote([{ material: l.material, amount: '1' }], library)).map((l) => l.material);
  const apart = made.from === 'every' && !made.region ? soldApart(solved.materials) : null;
  const scaled = made.kind === 'unity' ? scaledWords(solved.fluxes) : null;
  const watch = [
    ...(apart ? [apart] : []),
    ...(leaded.length ? [`${listOf(leaded)} ${leaded.length === 1 ? 'has' : 'have'} lead.`] : []),
    ...solved.cautions.map(cautionWords),
    SOLVE_AFTER
  ];
  const rows = report.closeness?.oxides ?? [];

  return (
    <section aria-label="The recipe">
      <h2 className="section-heading">The recipe</h2>
      <p role="status" className="hint">
        {[nearSummary(report), scaled].filter(Boolean).join(' ')}
      </p>
      <div className="table-scroll">
        <table className="compare-table">
          <caption>Amounts</caption>
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col" className="num">
                Percent
              </th>
              <th scope="col">What it does</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => {
              const what = use(line.material);
              return (
                <tr key={line.material}>
                  <th scope="row">{line.material}</th>
                  <td className="num">{line.amount}</td>
                  <td>
                    {what && suppliesWords(what.supplies)}
                    {what && !what.needed && (
                      <span className="hint"> The match is nearly as good without it.</span>
                    )}{' '}
                    <button
                      type="button"
                      className="link"
                      disabled={busy}
                      aria-label={`Leave ${line.material} out`}
                      onClick={() => onLeaveOut(recordOf(line.material), line.material)}
                    >
                      Leave out
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length > 0 && (
          <table className="compare-table formula-near">
            <caption>How near it comes, in the unity formula</caption>
            <thead>
              <tr>
                <th scope="col">Oxide</th>
                <th scope="col" className="num">
                  Formula
                </th>
                <th scope="col" className="num">
                  Recipe
                </th>
                <th scope="col" className="num">
                  Difference
                </th>
                <th scope="col">How near</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.oxide} data-verdict={row.verdict}>
                  <th scope="row">{rowLabel(row.oxide)}</th>
                  <td className="num">{row.was.toFixed(3)}</td>
                  <td className="num">{row.now.toFixed(3)}</td>
                  <td className="num">{signed(row.difference)}</td>
                  <td>{VERDICTS[row.verdict]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {report.unreachable.length > 0 && (
        <p className="hint">
          Nothing you chose has {listOf(report.unreachable.map((oxide) => rowLabel(oxide)))}. Add a material with it,
          above, to bring it in.
        </p>
      )}
      {report.capped.map((cap) => {
        const names = cap.members.map(lineOf);
        return (
          <p key={names.join(' ')} className="hint">
            {cap.broken
              ? `${listOf(names)} could not be held to the ${Math.round(cap.most)}% suggested: the recipe has ${Math.round(cap.wouldBe)}%.`
              : `A closer match needs ${Math.round(cap.wouldBe)}% ${listOf(names)}, more than the ${Math.round(cap.most)}% suggested${
                  cap.why ? `: ${recipeWords(cap.why)}` : ''
                }.`}{' '}
            {!cap.broken && (
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={() => onAllowMore(cap.members.map(String))}
              >
                Allow more
              </button>
            )}
          </p>
        );
      })}
      {report.couldHelp.length > 0 && (
        <ul className="plain-list hint" aria-label="Would bring it closer">
          {report.couldHelp.map((help) => (
            <li key={String(help.name)}>
              {lineOf(help.name)} is not used, but would bring it a little closer.{' '}
              <button
                type="button"
                className="link"
                disabled={busy}
                aria-label={`Use ${lineOf(help.name)}`}
                onClick={() => onMustUse(String(help.name))}
              >
                Use it
              </button>
            </li>
          ))}
        </ul>
      )}
      {report.alike.length > 0 && (
        <ul className="plain-list hint" aria-label="Could stand in">
          {report.alike.map((pair) => (
            <li key={`${String(pair.used)} ${String(pair.other)}`}>
              {lineOf(pair.other)} could stand in for {lineOf(pair.used)}, if it is easier to get.
            </li>
          ))}
        </ul>
      )}
      {avoid.length > 0 && (
        <p className="hint">
          Left out: {listOf(avoid)}.{' '}
          <button type="button" className="link" disabled={busy} onClick={onAllowAgain}>
            Allow them again
          </button>
        </p>
      )}
      {report.cutShort && <p className="hint">It ran out of time to try every choice: this is the best it found.</p>}

      <h3 className="section-heading">What to watch for</h3>
      <ul className="plain-list swap-watch" aria-label="What to watch for">
        {watch.map((words) => (
          <li key={words}>{words}</li>
        ))}
      </ul>

      {children}
    </section>
  );
}
