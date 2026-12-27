// Match with what I have (docs/adr/0041-recipe-tools-from-the-core.md, stage 4): a recipe made again
// from only the materials on hand, as few as come near its fired oxides (the core's matchFromShelf, in
// the worker). The list can be added to here, and saved by whoever may change it; others' additions are
// for this match only. As Fit's and Swap's, the result goes into the editor or is saved as a recipe.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ShelfMatch } from '@glazecalc/core/recipe';
import { errorText, type Access, type Revision } from '../api';
import * as choose from '../choose';
import type { MaterialLibrary, RecipeContent, RecipeLine } from '../chemistry';
import { useFormulaView } from '../formulaView';
import { Icon } from '../Icon';
import { matchRows, setUpMatch, type MatchSetup, type Use } from '../match';
import { onHand, onHandListFor, withMaterials, withoutMaterial, type OnHandContent } from '../onHand';
import { leadNote, listOf } from '../recipeNotes';
import { problemWords, swappedLines } from '../swap';
import type { SwapRecord } from '../swapRun';
import { canEdit, collectionLabel } from '../team';
import { AddOnHand, focusAfterTaking, listsIn, onHandReadable, useOnHandList } from './OnHand';
import { SwapResult } from './Swap';
import { StartedAgain, useHeadingFocus, useStaleOn } from './ToolView';

/** A match worked out: its lines, and what the core said of them. */
interface Matched {
  setup: MatchSetup;
  lines: RecipeLine[];
  match: ShelfMatch<SwapRecord>;
}

const USES: { use: Use; label: string }[] = [
  { use: 'may', label: 'May use' },
  { use: 'must', label: 'Must use' },
  { use: 'out', label: 'Leave out' }
];

export function Match({
  recipe,
  library,
  lists,
  collection,
  access,
  names,
  onListSaved,
  onUse,
  onSaveNew,
  onClose,
  restarted = false
}: {
  recipe: RecipeContent;
  library: MaterialLibrary;
  /** The On hand lists this person can open, newest first. */
  lists: Revision<OnHandContent>[];
  /** The recipe's collection, whose list it is matched with first. */
  collection: string | null;
  access: Access | null;
  /** Collections' names, in a team's vault. */
  names: Record<string, string>;
  onListSaved: (saved: Revision<OnHandContent>, gone: string[]) => void;
  /** Puts the matched lines in the editor as unsaved changes; absent when the recipe may not change. */
  onUse?: (lines: RecipeLine[]) => void;
  /** Saves the matched recipe as a new one; absent when the person may not make recipes. */
  onSaveNew?: (content: RecipeContent) => Promise<void>;
  onClose: () => void;
  /** It started again with a newer revision of its recipe, which a sync brought (Recipes.tsx). */
  restarted?: boolean;
}) {
  const heading = useHeadingFocus();
  const listId = useId();
  const team = !!access?.team;
  const readable = onHandReadable(access);
  const [chosen, setChosen] = useState<string | null>(() =>
    team ? (onHandListFor(lists, collection)?.collectionId ?? collection ?? readable[0]?.id ?? null) : null
  );
  const { list, others } = listsIn(lists, team, chosen);
  const editable = !team || canEdit(access, chosen, 'onhand');
  const onList = useOnHandList({ list, others, library, collection: team ? chosen : null, onSaved: onListSaved });
  const { draft, changed } = onList;
  const table = useRef<HTMLTableElement>(null);
  const [uses, setUses] = useState<Map<string, Use>>(() => new Map());
  const [uncapped, setUncapped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [matched, setMatched] = useState<Matched | null>(null);
  const [saved, setSaved] = useState(false);
  const { additions } = useFormulaView();
  /** Counts the runs, so one that comes back after its inputs changed, or the screen closed, is dropped. */
  const runs = useRef(0);
  useEffect(() => () => void (runs.current += 1), []);

  const rows = useMemo(() => matchRows(draft.materials, recipe, library, uses), [draft, recipe, library, uses]);
  const recipeLead = useMemo(() => !!leadNote(recipe.lines, library), [recipe.lines, library]);
  const notOnList = useMemo(
    () => [
      ...new Set(recipe.lines.map((l) => l.material.trim()).filter((name) => name && !onHand(draft, name, library)))
    ],
    [recipe.lines, draft, library]
  );

  /** Anything changed drops what was worked out. */
  const stale = () => {
    runs.current += 1;
    setBusy(false);
    setMatched(null);
    setProblem('');
    setSaved(false);
  };
  // A material changed elsewhere, or a list, drops what was worked out from the old.
  useStaleOn([library, lists.map((l) => l.revisionId).join(' ')], stale);
  const changeList = (next: OnHandContent) => {
    onList.change(next);
    stale();
  };
  const setUse = (name: string, use: Use) => {
    setUses(new Map(uses).set(name, use));
    stale();
  };

  const run = async (rowsNow = rows, uncappedNow = uncapped) => {
    stale();
    const setup = setUpMatch(recipe, rowsNow, library);
    if ('problem' in setup) {
      setProblem(setup.problem);
      return;
    }
    const mine = ++runs.current;
    setBusy(true);
    try {
      const outcome = await choose.swap({ step: 'match', job: setup.job, uncapped: uncappedNow });
      if (mine !== runs.current) return;
      setBusy(false);
      if ('problem' in outcome) setProblem(problemWords(outcome.problem));
      else if ('match' in outcome) {
        setMatched({ setup, lines: swappedLines(setup, outcome.match.materials), match: outcome.match });
      }
    } catch (e) {
      if (mine === runs.current) {
        setBusy(false);
        setProblem(errorText(e));
      }
    }
  };


  const matchedLead = matched
    ? matched.match.materials.filter((m) => leadNote([{ material: m.line, amount: '1' }], library)).map((m) => m.line)
    : [];
  const notOnHand = matched?.setup.notOnHand ?? [];
  const watchFirst = [
    ...(matchedLead.length && !recipeLead ? [`${listOf(matchedLead)} ${matchedLead.length === 1 ? 'has' : 'have'} lead.`] : []),
    ...(notOnHand.length
      ? [`Not on hand, and kept as ${notOnHand.length === 1 ? 'it is' : 'they are'}: ${listOf(notOnHand)}.`]
      : [])
  ];
  const usable = rows.some((row) => row.use !== 'out');

  return (
    <main className="settings compare swap match no-print">
      <div className="row">
        <h1 ref={heading} tabIndex={-1}>Match {recipe.name || 'Untitled'} with what is on hand</h1>
        <button type="button" className="end" onClick={onClose}>
          Done
        </button>
      </div>
      {restarted && <StartedAgain />}
      <p className="hint">
        The match uses only the materials on hand, as few as it can, to come as near this recipe’s fired oxides as they
        allow. Nothing changes until you use or save the result.
      </p>

      {team && (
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

      <h2 className="section-heading">On hand</h2>
      {onList.together && <p className="notice">{onList.together}</p>}
      {rows.length ? (
        <table className="lines match-lines" ref={table}>
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col">In the match</th>
              {editable && (
                <th scope="col">
                  <span className="visually-hidden">Take off</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.name}>
                <td>
                  {row.name}
                  {row.lead && <span className="hint"> · has lead</span>}
                  {row.unusable && <span className="swap-old">{row.unusable}</span>}
                </td>
                <td>
                  <select
                    aria-label={`How the match uses ${row.name}`}
                    value={row.use}
                    disabled={!!row.unusable}
                    onChange={(e) => setUse(row.name, e.target.value as Use)}
                  >
                    {USES.map(({ use, label }) => (
                      <option key={use} value={use}>
                        {label}
                      </option>
                    ))}
                  </select>
                </td>
                {editable && (
                  <td>
                    <button
                      type="button"
                      className="link"
                      aria-label={`Take ${row.name} off the list`}
                      disabled={onList.saving}
                      onClick={() => {
                        changeList(withoutMaterial(draft, row.name, library));
                        focusAfterTaking(table.current, index, 'match-add');
                      }}
                    >
                      <Icon name="x" size={12} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="hint">Nothing on the list yet: add the materials you have.</p>
      )}
      {rows.some((row) => row.lead) && !recipeLead && (
        <p className="hint">Materials with lead start left out, as this recipe has none.</p>
      )}
      <AddOnHand
        id="match-add"
        library={library}
        disabled={onList.saving}
        onAdd={(name) => changeList(withMaterials(draft, [name], library))}
      />
      {notOnList.length > 0 && (
        <p>
          <button
            type="button"
            className="link"
            disabled={onList.saving}
            onClick={() => changeList(withMaterials(draft, notOnList, library))}
          >
            Add the materials in this recipe
          </button>{' '}
          <span className="hint">({listOf(notOnList)} not on the list)</span>
        </p>
      )}
      {changed &&
        (editable ? (
          <div className="row">
            <button type="button" disabled={onList.saving} onClick={() => void onList.save()}>
              <Icon name="save" />
              {onList.saving ? 'Saving…' : 'Save the list'}
            </button>
            <span className="hint" role="status">
              {onList.message || 'The match uses the list as it is here, saved or not.'}
            </span>
          </div>
        ) : (
          <p className="hint">You may not change this list: what you add here is for this match only.</p>
        ))}
      {!changed && onList.message && (
        <p className="hint" role="status">
          {onList.message}
        </p>
      )}
      {onList.error && (
        <p role="alert" className="error">
          {onList.error}
        </p>
      )}

      <div className="row">
        <button type="button" className="primary" disabled={!usable || busy} onClick={() => void run()}>
          {busy ? 'Working it out…' : 'Match'}
        </button>
      </div>
      {problem && (
        <p role="alert" className="error">
          {problem}
        </p>
      )}

      {matched && (
        <SwapResult
          kind="match"
          recipe={recipe}
          library={library}
          additions={additions}
          swapped={{ setup: matched.setup, lines: matched.lines, suggestion: matched.match }}
          watchFirst={watchFirst}
          saved={saved}
          busy={busy}
          onLeaveOut={(_, line) => {
            const name = matched.setup.rowOf[line] ?? line;
            const next = new Map(uses).set(name, 'out' as Use);
            setUses(next);
            void run(matchRows(draft.materials, recipe, library, next));
          }}
          onAllowMore={(more) => {
            const next = [...uncapped, ...more];
            setUncapped(next);
            void run(rows, next);
          }}
          onUse={onUse && (() => onUse(matched.lines))}
          onSaveNew={
            onSaveNew &&
            (() =>
              void onSaveNew({ ...recipe, name: `${recipe.name || 'Untitled'}, matched`, lines: matched.lines })
                .then(() => setSaved(true))
                .catch((e) => setProblem(errorText(e))))
          }
        />
      )}
    </main>
  );
}
