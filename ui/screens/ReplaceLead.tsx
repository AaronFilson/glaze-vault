// Replace lead (docs/adr/0041-recipe-tools-from-the-core.md, stage 5), as Glazecalc's flow: choose the
// firing, how, where the materials are bought and which lead-free frit to build on, then rebuild the glaze
// to the lead-free formula for its firing, or keep its colour on the frit's 85:15 base with kaolin (the
// core's leadFreeBases and replaceLead, in the worker). As Swap's, the result goes into the editor or is
// saved as a recipe of its own.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BaseChoice, LeadMode, Replacement } from '@glazecalc/core/recipe';
import { errorText } from '../api';
import * as choose from '../choose';
import { isProblem, sameName, type MaterialLibrary, type RecipeContent, type RecipeLine } from '../chemistry';
import { HOST } from '../chemistryHost';
import { useFormulaView } from '../formulaView';
import { Icon } from '../Icon';
import {
  colourClay,
  coneChange,
  LEAD_AFTER,
  LEAD_CONES,
  leadHow,
  setUpLead,
  soldApart,
  startingCone,
  whereSold,
  type LeadSetup
} from '../lead';
import { leadNote, listOf, marketsWords } from '../recipeNotes';
import { offeredRecords, problemWords, recordOf, swappedLines } from '../swap';
import type { LeadAnswers, SwapRecord } from '../swapRun';
import { SwapResult } from './Swap';

/** A replacement worked out: what it was worked out with, its lines, and what the core said of them. */
interface Replaced {
  setup: LeadSetup;
  lines: RecipeLine[];
  replacement: Replacement<SwapRecord>;
  answers: LeadAnswers;
  cone: string;
  base: string;
}

/** A material the person added for the rebuild to consider, and whether it must be used. */
interface Tried {
  name: string;
  must: boolean;
}

const idOf = (record: SwapRecord): unknown => (HOST.idOf ? HOST.idOf(record) : record.name);

export function ReplaceLead({
  recipe,
  library,
  onUse,
  onSaveNew,
  onClose
}: {
  recipe: RecipeContent;
  library: MaterialLibrary;
  /** Puts the new lines in the editor as unsaved changes, with the cone when it changes; absent when the
   * recipe may not change. */
  onUse?: (lines: RecipeLine[], cone?: string) => void;
  /** Saves the new recipe as a new one; absent when the person may not make recipes. */
  onSaveNew?: (content: RecipeContent) => Promise<void>;
  onClose: () => void;
}) {
  const [cone, setCone] = useState(() => startingCone(recipe));
  const [mode, setMode] = useState<LeadMode>('rebuild');
  const [region, setRegion] = useState('');
  /** The frits found, with what they were found for: frits found for other choices are not shown. */
  const [found, setFound] = useState<{ setup: unknown; mode: LeadMode; bases: BaseChoice[] } | null>(null);
  const [base, setBase] = useState('');
  const [tries, setTries] = useState<Tried[]>([]);
  const [trying, setTrying] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [replaced, setReplaced] = useState<Replaced | null>(null);
  const [saved, setSaved] = useState(false);
  const { additions } = useFormulaView();
  /** Count the runs, so one that comes back after its inputs changed, or the screen closed, is dropped. */
  const runs = useRef(0);
  const findings = useRef(0);
  useEffect(
    () => () => {
      runs.current += 1;
      findings.current += 1;
    },
    []
  );

  const standard = useMemo(() => offeredRecords(library), [library]);
  const markets = useMemo(() => whereSold(standard), [standard]);
  const setup = useMemo(
    () => setUpLead(recipe, library, { region, cone, standard }),
    [recipe, library, region, cone, standard]
  );
  const clay = useMemo(() => ('problem' in setup ? null : colourClay(setup.job)), [setup]);
  const names = useMemo(
    () => [...library.names.filter((n) => n.yours), ...library.names.filter((n) => !n.yours)].map((n) => n.name),
    [library]
  );

  // The frits to build on, best first, found again for each firing, way and market; null while looking.
  const bases = found && found.setup === setup && found.mode === mode ? found.bases : null;
  useEffect(() => {
    const mine = ++findings.current;
    const done = (list: BaseChoice[]) => setFound({ setup, mode, bases: list });
    if ('problem' in setup) {
      done([]);
      return;
    }
    choose
      .swap({ step: 'bases', job: setup.job, mode })
      .then((outcome) => {
        if (mine !== findings.current) return;
        if ('bases' in outcome) {
          done(outcome.bases);
          setBase((now) => (outcome.bases.some((b) => b.id === now) ? now : String(outcome.bases[0]?.id ?? '')));
        } else {
          done([]);
          if ('problem' in outcome) setProblem(problemWords(outcome.problem));
        }
      })
      .catch((e) => {
        if (mine !== findings.current) return;
        done([]);
        setProblem(errorText(e));
      });
  }, [setup, mode]);

  /** Anything changed drops what was worked out. */
  const stale = () => {
    runs.current += 1;
    setBusy(false);
    setReplaced(null);
    setProblem('');
    setSaved(false);
  };

  const regionsOf = (id: unknown) => standard.find((r) => idOf(r) === id)?.region ?? [];

  const replace = async (again?: Pick<LeadAnswers, 'tries' | 'avoid' | 'uncapped'>) => {
    stale();
    if ('problem' in setup) {
      setProblem(setup.problem);
      return;
    }
    const chosen = bases?.find((b) => String(b.id) === base);
    if (!chosen) return;
    let more = again;
    if (!more) {
      const tried: LeadAnswers['tries'] = [];
      for (const t of mode === 'rebuild' ? tries : []) {
        const record = recordOf(library, t.name);
        if (isProblem(record)) {
          setProblem(record.problem);
          return;
        }
        if (record) tried.push({ material: record, must: t.must });
      }
      more = { tries: tried, avoid: [], uncapped: [] };
    }
    const answers: LeadAnswers = { mode, base, ...more };
    const mine = ++runs.current;
    setBusy(true);
    try {
      const outcome = await choose.swap({ step: 'lead', job: setup.job, answers });
      if (mine !== runs.current) return;
      setBusy(false);
      if ('problem' in outcome) setProblem(problemWords(outcome.problem));
      else if ('replacement' in outcome) {
        setReplaced({
          setup,
          lines: swappedLines(setup, outcome.replacement.materials),
          replacement: outcome.replacement,
          answers,
          cone,
          base: String(chosen.name)
        });
      }
    } catch (e) {
      if (mine === runs.current) {
        setBusy(false);
        setProblem(errorText(e));
      }
    }
  };

  const addTry = (name: string) => {
    if (!name.trim() || tries.some((t) => sameName(t.name, name))) return;
    setTries([...tries, { name: name.trim(), must: false }]);
    stale();
  };

  // The cone it was worked out for, when the recipe says another or none: using or saving it says this one.
  const newCone = replaced ? coneChange(recipe, replaced.cone) : undefined;
  const result = replaced && resultWords(recipe, library, replaced, newCone);

  return (
    <main className="settings compare swap replace-lead no-print">
      <div className="row">
        <h1>Replace the lead in {recipe.name || 'Untitled'}</h1>
        <button type="button" className="end" onClick={onClose}>
          Done
        </button>
      </div>
      <p className="hint">
        Rebuilds the glaze without lead on a lead-free frit, or carries its colours onto the frit’s own base. Only a
        test firing shows how it looks and fits your clay. Nothing changes until you use or save the result.
      </p>

      <div className="details lead-what">
        <div className="detail">
          <label htmlFor="lead-cone">Fired to cone</label>
          <select
            id="lead-cone"
            value={cone}
            onChange={(e) => {
              setCone(e.target.value);
              stale();
            }}
          >
            {LEAD_CONES.map((c) => (
              <option key={c.cone} value={c.cone}>
                {c.cone}
              </option>
            ))}
          </select>
        </div>
        <div className="detail">
          <label htmlFor="lead-region">Materials sold in</label>
          <select
            id="lead-region"
            aria-describedby="lead-region-hint"
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              stale();
            }}
          >
            {markets.map((w) => (
              <option key={w.region} value={w.region}>
                {w.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="hint" id="lead-region-hint">
        Where you buy: the frits offered and the materials a rebuild adds are those sold there, for this rebuild only.
      </p>

      <fieldset className="plain lead-choice">
        <legend>How</legend>
        <label className="check">
          <input
            type="radio"
            name="lead-mode"
            checked={mode === 'rebuild'}
            onChange={() => {
              setMode('rebuild');
              stale();
            }}
          />
          Rebuild the glaze: keep its silica and alumina, with boron and other fluxes for the lead
        </label>
        <label className="check">
          <input
            type="radio"
            name="lead-mode"
            checked={mode === 'colour'}
            onChange={() => {
              setMode('colour');
              stale();
            }}
          />
          Keep the colour on a lead-free base: the frit and {clay ?? 'kaolin'}, 85 to 15, with the recipe’s colorants
        </label>
      </fieldset>

      <fieldset className="plain lead-choice">
        <legend>Lead-free frit to build on, best first</legend>
        {bases === null ? (
          <p className="hint" role="status">
            Finding the frits…
          </p>
        ) : bases.length ? (
          bases.map((choice) => {
            const regions = regionsOf(choice.id);
            return (
              <label key={String(choice.id)} className="check">
                <input
                  type="radio"
                  name="lead-base"
                  checked={base === String(choice.id)}
                  onChange={() => {
                    setBase(String(choice.id));
                    stale();
                  }}
                />
                <span>
                  {String(choice.name)}{' '}
                  <span className="hint">
                    ({choice.boron}% boron, B₂O₃){regions.length > 0 && ` · sold in ${marketsWords(regions)}`}
                  </span>
                </span>
              </label>
            );
          })
        ) : (
          <p className="hint">No lead-free frit {region ? 'sold there ' : ''}is among the materials.</p>
        )}
      </fieldset>

      {mode === 'rebuild' && (
        <>
          <datalist id="lead-materials">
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
            <label htmlFor="lead-try">Also try</label>
            <input id="lead-try" list="lead-materials" value={trying} onChange={(e) => setTrying(e.target.value)} />
            <button type="submit" disabled={!trying.trim()}>
              Add
            </button>
          </form>
          <p className="hint">
            The rebuild picks up to four materials beside the frit. Add any others you have or would like it to
            consider; tick Must use to keep one in.
          </p>
          {tries.length > 0 && (
            <ul className="plain-list lead-tries" aria-label="To try">
              {tries.map((t) => (
                <li key={t.name}>
                  {t.name}{' '}
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={t.must}
                      onChange={(e) => {
                        setTries(tries.map((x) => (x.name === t.name ? { ...x, must: e.target.checked } : x)));
                        stale();
                      }}
                    />
                    Must use
                  </label>{' '}
                  <button
                    type="button"
                    className="link"
                    aria-label={`Do not try ${t.name}`}
                    onClick={() => {
                      setTries(tries.filter((x) => x.name !== t.name));
                      stale();
                    }}
                  >
                    <Icon name="x" size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <div className="row">
        <button
          type="button"
          className="primary"
          disabled={busy || !bases?.length || !base || 'problem' in setup}
          onClick={() => void replace()}
        >
          {busy ? 'Working it out…' : 'Replace lead'}
        </button>
      </div>
      {'problem' in setup && (
        <p role="alert" className="error">
          {setup.problem}
        </p>
      )}
      {problem && (
        <p role="alert" className="error">
          {problem}
        </p>
      )}

      {replaced && result && (
        <SwapResult
          kind="lead"
          recipe={recipe}
          library={library}
          additions={additions}
          swapped={{ setup: replaced.setup, lines: replaced.lines, suggestion: replaced.replacement }}
          summary={result.how}
          watchFirst={result.first}
          watchLast={LEAD_AFTER}
          fixed={[replaced.base]}
          saved={saved}
          busy={busy}
          onLeaveOut={(name, line) => {
            const a = replaced.answers;
            void replace({
              tries: a.tries.filter((t) => t.material.name !== name && t.material.line !== line),
              avoid: [...a.avoid, name],
              uncapped: a.uncapped
            });
          }}
          onAllowMore={(more) => {
            const a = replaced.answers;
            void replace({ tries: a.tries, avoid: a.avoid, uncapped: [...a.uncapped, ...more] });
          }}
          onUse={onUse && (() => onUse(replaced.lines, newCone))}
          onSaveNew={
            onSaveNew &&
            (() =>
              void onSaveNew({
                ...recipe,
                name: `${recipe.name || 'Untitled'}, lead replaced`,
                lines: replaced.lines,
                ...(newCone ? { cone: newCone } : {})
              })
                .then(() => setSaved(true))
                .catch((e) => setProblem(errorText(e))))
          }
        />
      )}
    </main>
  );
}

/** What a replacement says: what was done, then first under What to watch for, materials from different
 * markets, lead kept in an addition, and the cone it sets. */
function resultWords(recipe: RecipeContent, library: MaterialLibrary, replaced: Replaced, cone: string | undefined) {
  const { replacement, answers, setup } = replaced;
  const known = new Set(setup.job.lines.map(idOf));
  const brought = replacement.materials.filter((m) => !known.has(idOf(m)));
  const clay = replacement.materials.find((m) => !sameName(m.line, replaced.base))?.line ?? null;
  const leaded = setup.kept.filter((line) => leadNote([line], library)).map((line) => line.material.trim());
  const apart = answers.mode === 'rebuild' ? soldApart(brought) : null;
  const was = recipe.cone?.trim();
  const first = [
    ...(apart ? [apart] : []),
    ...(leaded.length
      ? [`Lead stays in ${listOf(leaded)}, kept as ${leaded.length === 1 ? 'it is' : 'they are'} with the additions.`]
      : []),
    ...(cone ? [`Using or saving it sets the recipe’s cone to ${cone}${was ? `, from ${was}` : ''}.`] : [])
  ];
  return { how: leadHow(answers.mode, replaced.cone, replaced.base, clay), first };
}
