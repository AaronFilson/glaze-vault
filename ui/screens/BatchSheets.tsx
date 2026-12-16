// Batch sheets (docs/adr/0012-teams-on-one-computer.md): a recipe's lines with its materials named
// by in-house codes, for a batch operator to weigh out without seeing the recipe or its chemistry.
// The core encrypts them with a key a batch operator can hold without holding the recipes'.
import { useEffect, useState } from 'react';
import { api, errorText, type Access, type RecipeHead } from '../api';
import {
  BATCH_UNITS,
  codeProblem,
  knownCodes,
  sheetFrom,
  usableLines,
  type BatchSheet,
  type BatchUnit,
  type CodePair
} from '../batch';
import { amountOf, sameName, type MaterialLibrary } from '../chemistry';
import { Icon } from '../Icon';
import { listOf, sheetHazards } from '../recipeNotes';
import { byCollection, canEdit, may } from '../team';
import { ConfirmNotice } from './Deleted';
import { ForkChoice } from './ForkChoice';
import { CheckoutBar } from './CheckoutBar';
import { BatchTable, HazardNote } from './PrintView';

/**
 * What someone who may change a sheet should know of it (ADR 41): the recipe has moved on since it was
 * made, or it was made before sheets said what has lead or barium and its recipe has some. Nothing when
 * the recipe cannot be read here, or for anyone else.
 */
export function sheetNeeds(
  sheet: BatchSheet,
  recipes: RecipeHead[],
  library: MaterialLibrary
): { behind: { made: number; now: number } | null; unsaid: boolean } {
  const recipe = recipes.find((r) => r.recordId === sheet.content.recipe);
  const made = sheet.content.recipeNumber;
  if (!recipe) return { behind: null, unsaid: false };
  return {
    behind: made !== null && recipe.number !== made ? { made, now: recipe.number } : null,
    unsaid: !sheet.content.contains && sheetHazards(recipe.content.lines, library).length > 0
  };
}

/** The batch sheets this person can open, one at a time, at the size they weigh. */
export function BatchSheets({
  sheets,
  access,
  names,
  recipes = [],
  library,
  current,
  onOpen,
  mixCount,
  onMixes,
  onPrint,
  onDeleted,
  onSaved
}: {
  sheets: BatchSheet[];
  access: Access;
  names: Record<string, string>;
  /** The recipes the sheets were made from, as far as this person may read them. */
  recipes?: RecipeHead[];
  library?: MaterialLibrary;
  current: BatchSheet | null;
  onOpen: (sheet: BatchSheet) => void;
  /** How many mixes the open sheet has. */
  mixCount: number;
  /** Shows the open sheet's mixes, and starts logging another when `logging`. */
  onMixes: (sheet: BatchSheet, logging: boolean) => void;
  onPrint: (size: number, unit: BatchUnit) => void;
  onDeleted: (sheet: BatchSheet) => void;
  /** A fork ended, by the version kept. */
  onSaved: (sheet: BatchSheet) => void;
}) {
  const [size, setSize] = useState('1000');
  const [unit, setUnit] = useState<BatchUnit>('g');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const amount = amountOf(size);
  const ready = Number.isFinite(amount) && amount > 0;
  const needs = (sheet: BatchSheet) =>
    library && canEdit(access, sheet.collectionId, 'batch') ? sheetNeeds(sheet, recipes, library) : null;
  const shownNeeds = current ? needs(current) : null;

  const remove = async () => {
    setConfirming(false);
    try {
      await api.deleteRecord('batch', current!.revisionId);
      onDeleted(current!);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <>
      <nav className="sidebar no-print" aria-label="Batch sheets">
        {sheets.length === 0 ? (
          <p className="hint">No batch sheets yet.</p>
        ) : (
          byCollection(sheets, access, names).map((group) => (
            <section key={group.label}>
              <h2 className="list-heading">
                <Icon name="folder" size={13} />
                {group.label}
              </h2>
              <ul className="list">
                {group.items.map((sheet) => {
                  const need = needs(sheet);
                  const toUpdate = !!need && (!!need.behind || need.unsaid);
                  return (
                    <li key={sheet.recordId}>
                      <button
                        type="button"
                        aria-current={sheet.recordId === current?.recordId}
                        onClick={() => {
                          setError('');
                          setConfirming(false);
                          onOpen(sheet);
                        }}
                      >
                        <span className="entry-icon" aria-hidden="true">
                          <Icon name="clipboard" size={15} />
                        </span>
                        <span className="entry">
                          <span className="entry-name">{sheet.content.name || 'Untitled'}</span>
                          {toUpdate && (
                            <span className="entry-meta warn">
                              {need.unsaid ? 'Does not say what it contains' : 'Its recipe has changed'}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </nav>

      <main className="editor no-print">
        {!current ? (
          <div className="empty">
            <Icon name="clipboard" size={32} />
            <p className="hint">
              {sheets.length
                ? 'Choose a batch sheet to weigh out.'
                : 'A batch sheet is made from a recipe, by someone who may change it: Batch sheet…, below the recipe.'}
            </p>
          </div>
        ) : (
          <>
            <span className="panel-label">
              <Icon name="clipboard" size={13} />
              Batch sheet
            </span>
            <h1>{current.content.name || 'Untitled'}</h1>
            <p className="hint">Saved {new Date(current.savedAt).toLocaleString()}</p>
            {shownNeeds?.unsaid && (
              <p className="notice warning">
                Its recipe has lead or barium, which this sheet does not tell whoever weighs it out: it was made before
                sheets said so. Update it from the recipe: Batch sheet…, below the recipe.
              </p>
            )}
            {shownNeeds?.behind && (
              <p className="notice">
                Made from revision {shownNeeds.behind.made} of its recipe, which is at revision {shownNeeds.behind.now}{' '}
                now. Update it from the recipe to weigh the newest: Batch sheet…, below the recipe.
              </p>
            )}
            {!!current.content.contains?.length && <HazardNote hazards={current.content.contains} />}
            <ForkChoice
              kind="batch"
              head={current}
              name={current.content.name}
              readOnly={!canEdit(access, current.collectionId, 'batch')}
              onResolved={(saved) => (saved.deleted ? onDeleted(current) : onSaved(saved))}
            />
            <div className="row batch-size">
              <label htmlFor="sheet-size">Batch size</label>
              <input
                id="sheet-size"
                inputMode="decimal"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                aria-invalid={!ready}
              />
              <select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value as BatchUnit)}>
                {BATCH_UNITS.map((u) => (
                  <option key={u.unit} value={u.unit}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
            {ready && (
              <section className="panel">
                <BatchTable content={current.content} size={amount} unit={unit} heading="Code" />
                {current.content.notes.trim() && <p className="notes">{current.content.notes}</p>}
              </section>
            )}
            {!ready && current.content.notes.trim() && <p className="notes">{current.content.notes}</p>}
            {confirming && (
              <ConfirmNotice confirm="Delete" onConfirm={() => void remove()} onCancel={() => setConfirming(false)}>
                <p>
                  <strong>Delete the batch sheet {current.content.name || 'Untitled'}?</strong> Nobody can weigh from
                  it any more. Its recipe stays as it is.
                </p>
              </ConfirmNotice>
            )}
            <div className="row">
              {may(access, current.collectionId, 'print') && (
                <button type="button" className="primary" disabled={!ready} onClick={() => onPrint(amount, unit)}>
                  <Icon name="printer" />
                  Print
                </button>
              )}
              {canEdit(access, current.collectionId, 'mix') && (
                <button type="button" onClick={() => onMixes(current, true)}>
                  <Icon name="plus" />
                  Log a mix…
                </button>
              )}
              {mixCount > 0 && (
                <button type="button" onClick={() => onMixes(current, false)}>
                  <Icon name="beaker" />
                  Mixes ({mixCount})
                </button>
              )}
              {canEdit(access, current.collectionId, 'batch') && (
                <button type="button" className="ghost danger end" onClick={() => setConfirming(true)}>
                  <Icon name="trash" />
                  Delete…
                </button>
              )}
            </div>
            {error && <p role="alert" className="error">{error}</p>}
          </>
        )}
      </main>
    </>
  );
}

/** Makes or updates a recipe's batch sheet: a code for each material, a name and notes. */
export function BatchSheetForm({
  recipe,
  sheet,
  sheets,
  recipes,
  library,
  onSaved,
  onCancel
}: {
  recipe: RecipeHead;
  /** For what the sheet tells whoever weighs it out: lead or barium. */
  library: MaterialLibrary;
  /** The recipe's sheet, if it has one. */
  sheet: BatchSheet | null;
  sheets: BatchSheet[];
  recipes: RecipeHead[];
  onSaved: (sheet: BatchSheet) => void;
  onCancel: () => void;
}) {
  const materials = usableLines(recipe.content.lines).map((line) => line.material);
  const hazards = sheetHazards(recipe.content.lines, library);
  const [known, setKnown] = useState<CodePair[] | null>(null);
  const [codes, setCodes] = useState<string[]>(() => materials.map(() => ''));
  const [name, setName] = useState(sheet?.content.name ?? recipe.content.name);
  const [notes, setNotes] = useState(sheet?.content.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // The codes already on sheets, matched to the materials of the recipe revisions they were made
  // from, to fill in the ones this recipe uses.
  useEffect(() => {
    let stale = false;
    (async () => {
      const pairs = await Promise.all(
        sheets.map(async (s) => {
          const head = recipes.find((r) => r.recordId === s.content.recipe);
          if (!head || s.content.recipeNumber === null) return null;
          if (head.number === s.content.recipeNumber) return { recipe: head.content, sheet: s.content };
          const history = await api.history<RecipeHead['content']>('recipe', head.recordId).catch(() => []);
          const made = history.find((r) => r.number === s.content.recipeNumber);
          return made ? { recipe: made.content, sheet: s.content } : null;
        })
      );
      if (stale) return;
      const found = knownCodes(pairs.filter((p) => p !== null));
      setKnown(found);
      setCodes((typed) =>
        materials.map((material, i) => typed[i] || found.find((k) => sameName(k.material, material))?.code || '')
      );
    })().catch((e) => setError(errorText(e)));
    return () => {
      stale = true;
    };
    // Once, when the form opens.
  }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const problem = codeProblem(materials, codes, known ?? []);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const content = sheetFrom(
        recipe,
        codes,
        name.trim() || recipe.content.name,
        notes,
        hazards
      );
      const saved = sheet
        ? await api.saveRecord('batch', sheet.revisionId, content)
        : await api.saveRecord('batch', null, content, recipe.collectionId ?? null);
      onSaved(saved);
    } catch (e) {
      setError(errorText(e));
      setSaving(false);
    }
  };

  return (
    <form className="notice" onSubmit={save}>
      <fieldset>
        <legend>Batch sheet</legend>
        {sheet && <CheckoutBar kind="batch" record={sheet.recordId} readOnly={false} />}
        <p className="hint">
          A batch operator sees the sheet with these codes instead of the materials, and none of the chemistry. They
          still see the amounts.
        </p>
        {hazards.length > 0 && (
          <p className="hint">
            It will say it contains {listOf(hazards)}, without saying which line, so whoever weighs it out can take
            care.
          </p>
        )}
        <label htmlFor="sheet-name">Name on the sheet</label>
        <input id="sheet-name" value={name} onChange={(e) => setName(e.target.value)} />
        <table className="lines">
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col">Code</th>
            </tr>
          </thead>
          <tbody>
            {materials.map((material, i) => (
              <tr key={i}>
                <td>{material}</td>
                <td>
                  <input
                    aria-label={`Code for ${material}`}
                    value={codes[i]}
                    onChange={(e) => setCodes(codes.map((c, j) => (j === i ? e.target.value : c)))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <label htmlFor="sheet-notes">Notes for weighing</label>
        <textarea id="sheet-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </fieldset>
      <div className="row">
        <button type="submit" className="primary" disabled={saving || known === null}>
          {saving ? 'Saving…' : 'Save batch sheet'}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </form>
  );
}
