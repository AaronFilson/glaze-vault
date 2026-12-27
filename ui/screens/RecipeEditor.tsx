import { useState, type Dispatch, type SetStateAction } from 'react';
import type { RecipeHead } from '../api';
import { bodyMakeup, isBody, otherBasis } from '../body';
import { numberOf, type Analysis, type MaterialLibrary, type RecipeContent, type RecipeLine } from '../chemistry';
import { Icon, type IconName } from '../Icon';
import { recipeDensity } from '../materialData';
import {
  ATMOSPHERES,
  BODY_CLASSES,
  FORMINGS,
  isFormed,
  matchesSearch,
  parseTags,
  RECIPE_ORDERS,
  sortRecipes,
  type RecipeOrder,
  RECIPE_TYPES,
  sameDetails,
  SURFACES,
  TRANSPARENCIES,
  WATER_BASES,
  type RecipeDetails,
  type WaterBasis
} from '../recipeFields';
import type { RecipeNotes } from '../recipeNotes';
import { isSlip, waterPer100 } from '../slip';
import type { Editor } from '../useEditor';
import { useMedia } from '../useMedia';
import { SAVE_KEYS, useSaveShortcut } from '../useSaveShortcut';
import { AnalysisPanel } from './AnalysisPanel';
import { DeletedList, DeletedNotice } from './Deleted';
import { EditorHead, SaveStatus } from './EditorHead';
import { CheckoutBar } from './CheckoutBar';
import { ForkNotice } from './ForkNotice';
import { OldMaterials } from './OldMaterials';
import { RevisionHistory, ViewingNotice } from './RevisionHistory';

export const EMPTY_RECIPE: RecipeContent = { name: '', lines: [{ material: '', amount: '' }], notes: '' };

/** Compares by value: the core hands content back with its keys in another order. */
export function sameRecipe(a: RecipeContent, b: RecipeContent): boolean {
  return (
    a.name === b.name &&
    a.notes === b.notes &&
    sameDetails(a, b) &&
    a.lines.length === b.lines.length &&
    a.lines.every(
      (line, i) =>
        line.material === b.lines[i].material &&
        line.amount === b.lines[i].amount &&
        !!line.addition === !!b.lines[i].addition
    )
  );
}

/** The recipe list, an editor for one, and its unity formula. */
/** The list's search and whether it shows only the recipes that need a look. */
export interface ListFilter {
  value: { search: string; onlyLook: boolean };
  onChange: Dispatch<SetStateAction<ListFilter['value']>>;
}

export const NO_FILTER: ListFilter['value'] = { search: '', onlyLook: false };

/** What the Needs a look filter keeps, shown on hover or focus and read out with it. */
const NEEDS_LOOK_WHY =
  'A material no longer made or hard to get, lead or barium, materials changed since its last firing, or chemistry that looks like another firing than the cone';

export function RecipeEditor({
  recipes,
  deleted,
  editor,
  library,
  analysis,
  saving,
  error,
  onOpen,
  onSave,
  printButton,
  onUseRevision,
  onOpenDeleted,
  onDelete,
  onRestore,
  onErase,
  onKeepVersion,
  onCompare,
  onCompareFork,
  readOnly = false,
  canCreate = true,
  groups,
  newIn,
  batchSheet,
  limits,
  notes = null,
  needsLook,
  onSwap,
  onSwapAcross,
  onReplaceLead,
  onFromFormula,
  withoutChemistry = false,
  listFilter
}: {
  recipes: RecipeHead[];
  deleted: RecipeHead[];
  editor: Editor<RecipeContent>;
  library: MaterialLibrary;
  analysis: Analysis;
  saving: boolean;
  error: string;
  onOpen: (recipe: RecipeHead | null) => void;
  onSave: () => void;
  /** Beside Save: printing the recipe, or a batch sheet of it, when the person may. */
  printButton?: React.ReactNode;
  onUseRevision: () => void;
  onOpenDeleted: (recipe: RecipeHead) => void;
  onDelete: () => void;
  onRestore: () => void;
  onErase: () => void;
  /** Ends a fork of the record shown by keeping one of its newest revisions (ADR 17). */
  onKeepVersion: (revisionId: string) => void;
  /** Opens Compare: from here when nothing is said, or with an earlier revision. Missing when
   * there is nothing to compare with. */
  onCompare?: (revisionNumber?: number) => void;
  /** Opens Compare with the version shown and another newest one of a fork. */
  onCompareFork?: (revisionId: string) => void;
  /** The person may read this recipe but not change it (a team's vault, ADR 12). */
  readOnly?: boolean;
  /** Whether the person may make recipes in any collection. */
  canCreate?: boolean;
  /** In a team's vault, the list in groups by collection. */
  groups?: { label: string; items: RecipeHead[] }[];
  /** For a new recipe in a team's vault, where it will be saved. */
  newIn?: React.ReactNode;
  /** Below the recipe: its batch sheet, in a team's vault. */
  batchSheet?: React.ReactNode;
  /** Below the unity formula: comparing it with a limit formula. */
  limits?: React.ReactNode;
  /** What needs a look in the recipe shown: old materials under its lines, and lead, barium and the
   * cone check under its formula (ADR 41). */
  notes?: RecipeNotes | null;
  /** The recipes in the list that need a look, and why, for its filter and their entries. */
  needsLook?: ReadonlyMap<string, string[]>;
  /** Opens Swap materials, from the note on materials no longer made (ADR 41). */
  onSwap?: () => void;
  /** Opens swapping a material in every recipe that uses it, from the same note. */
  onSwapAcross?: (material: string) => void;
  /** Opens Replace lead, from the note that the recipe contains lead; absent when it has none to replace. */
  onReplaceLead?: () => void;
  /** Opens New recipe from a formula (ADR 41), for whoever may make recipes. */
  onFromFormula?: () => void;
  /** This person reads the recipe's collection without its chemistry: no lines, notes or
   * unity formula to show. */
  withoutChemistry?: boolean;
  /** The list's search and Needs a look filter, kept by the screen so they outlast a tool's view. */
  listFilter?: ListFilter;
}) {
  const { current, draft, setDraft, changed, viewing } = editor;
  const shown = viewing?.content ?? draft;
  const [ownFilter, setOwnFilter] = useState<ListFilter['value']>(NO_FILTER);
  const { search, onlyLook } = listFilter?.value ?? ownFilter;
  const setFilter = listFilter?.onChange ?? setOwnFilter;
  const setSearch = (search: string) => setFilter((f) => ({ ...f, search }));
  const setOnlyLook = (onlyLook: boolean) => setFilter((f) => ({ ...f, onlyLook }));
  const [order, setOrder] = useState<RecipeOrder>(savedOrder);
  const looking = onlyLook && !!needsLook;
  const found = (list: RecipeHead[]) =>
    sortRecipes(
      list.filter((r) => matchesSearch(r.content, search) && (!looking || needsLook.has(r.recordId))),
      order
    );
  const shownGroups = groups?.map((group) => ({ ...group, items: found(group.items) })).filter((g) => g.items.length);
  const shownRecipes = found(recipes);

  const setLine = (index: number, line: RecipeLine) =>
    setDraft({ ...draft, lines: draft.lines.map((l, i) => (i === index ? line : l)) });

  const removeLine = (index: number) => setDraft({ ...draft, lines: draft.lines.filter((_, i) => i !== index) });
  const addLine = (addition: boolean) =>
    setDraft({ ...draft, lines: [...draft.lines, { material: '', amount: '', ...(addition ? { addition } : {}) }] });
  /** Into the additions or back into the base, keeping its place among the lines. */
  const moveLine = (index: number) => {
    const { addition, ...rest } = draft.lines[index];
    setLine(index, addition ? rest : { ...rest, addition: true });
  };
  const rows = shown.lines.map((line, index) => ({ line, index }));
  const baseRows = rows.filter(({ line }) => !line.addition);
  const addedRows = rows.filter(({ line }) => line.addition);
  const addAddition = (
    <button
      type="button"
      className="add-line"
      data-tip="Colorants, opacifiers or grog, on top of the base"
      onClick={() => addLine(true)}
    >
      <Icon name="plus" />
      Add an addition
    </button>
  );

  const totals = lineTotals(shown.lines);
  const locked = !!viewing || readOnly;
  // In one column the unity formula is far below: a line of it stays at the top (Glazecalc's peek).
  const oneColumn = useMedia('(max-width: 900px)');
  const peek = oneColumn && !withoutChemistry && analysis?.result ? analysis.result : null;
  useSaveShortcut(!readOnly && changed && !saving && !viewing ? onSave : null);

  return (
    <>
      <nav className="sidebar no-print" aria-label="Recipes">
        {canCreate && (
          <button type="button" className="primary" onClick={() => onOpen(null)}>
            <Icon name="plus" />
            New recipe
          </button>
        )}
        {canCreate && onFromFormula && (
          <button type="button" className="from-formula" onClick={onFromFormula}>
            <Icon name="target" />
            From a formula…
          </button>
        )}
        {(recipes.length > 1 || search) && (
          <div className="find">
            <input
              type="search"
              aria-label="Search recipes"
              placeholder="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="Sort by"
              value={order}
              onChange={(e) => {
                const next = e.target.value as RecipeOrder;
                setOrder(next);
                try {
                  localStorage.setItem(ORDER_KEY, next);
                } catch {
                  // Remembering the order is a convenience.
                }
              }}
            >
              {RECIPE_ORDERS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {/* Once ticked it stays, so the list it filters can always be had back. */}
        {needsLook && ((recipes.length > 1 && needsLook.size > 0) || onlyLook) && (
          <>
            <label className="check needs-look" data-tip={NEEDS_LOOK_WHY} data-tip-side="right" data-tip-wrap="">
              <input
                type="checkbox"
                checked={onlyLook}
                aria-describedby="needs-look-why"
                onChange={(e) => setOnlyLook(e.target.checked)}
              />
              Needs a look ({needsLook.size})
            </label>
            <span className="visually-hidden" id="needs-look-why">
              {NEEDS_LOOK_WHY}
            </span>
          </>
        )}
        {recipes.length === 0 ? (
          <p className="hint">No recipes yet.</p>
        ) : !shownRecipes.length ? (
          <p className="hint">
            {looking
              ? search.trim()
                ? `No recipe that needs a look has ${search.trim()}.`
                : 'No recipe needs a look.'
              : `No recipe has ${search.trim()}.`}
          </p>
        ) : shownGroups ? (
          shownGroups.map((group) => (
            <section key={group.label}>
              <h2 className="list-heading">
                <Icon name="folder" size={13} />
                {group.label}
              </h2>
              <RecipeList recipes={group.items} current={current} needsLook={needsLook} onOpen={onOpen} />
            </section>
          ))
        ) : (
          <RecipeList recipes={shownRecipes} current={current} needsLook={needsLook} onOpen={onOpen} />
        )}
        <DeletedList deleted={deleted} nameOf={(c) => c.name} viewing={viewing} onOpen={onOpenDeleted} />
      </nav>

      <main className="editor no-print">
        <EditorHead
          actions={
            <>
              {!readOnly && (
                <button
                  type="button"
                  className="primary"
                  data-tip={`Save (${SAVE_KEYS})`}
                  disabled={!changed || saving || !!viewing}
                  onClick={onSave}
                >
                  <Icon name="save" />
                  {saving ? 'Saving…' : 'Save'}
                </button>
              )}
              {onCompare && !viewing && (
                <button type="button" onClick={() => onCompare()}>
                  <Icon name="compare" />
                  Compare…
                </button>
              )}
              {printButton}
              {current && !viewing && !readOnly && (
                <button type="button" className="ghost danger" onClick={onDelete}>
                  <Icon name="trash" />
                  Delete…
                </button>
              )}
            </>
          }
          status={!viewing && <SaveStatus current={current} changed={changed} />}
        >
          <label htmlFor="name">
            <Icon name={kindIcon(shown.type)} size={13} />
            Recipe name
          </label>
          <input
            id="name"
            className="title"
            value={shown.name}
            placeholder="Untitled"
            disabled={locked}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </EditorHead>
        {peek && (
          <div className="peek">
            <span>
              {peek.siAlRatio !== null && `SiO₂ : Al₂O₃ ${peek.siAlRatio.toFixed(2)}`}
              {peek.siAlRatio !== null && peek.expansion !== null && ' · '}
              {peek.expansion !== null && `Expansion ${peek.expansion.toFixed(2)}`}
            </span>
            <button
              type="button"
              className="ghost"
              onClick={() => document.querySelector('.analysis')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              <Icon name="chevronDown" />
              {isBody(shown.type) ? 'Chemistry' : 'Formula'}
            </button>
          </div>
        )}
        {error && <p role="alert" className="error">{error}</p>}
        {viewing?.deleted && (
          <DeletedNotice deleted={viewing} name={viewing.content.name} onRestore={onRestore} onErase={onErase} />
        )}
        {viewing && !viewing.deleted && current && (
          <ViewingNotice
            viewing={viewing}
            newest={current}
            onUse={onUseRevision}
            onBack={() => editor.setViewing(null)}
            onCompare={onCompare && (() => onCompare(viewing.number))}
          />
        )}
        {current && !viewing && (
          <ForkNotice
            head={current}
            name={current.content.name}
            readOnly={readOnly}
            onKeep={onKeepVersion}
            onCompare={onCompareFork}
          />
        )}
        {current && !viewing && <CheckoutBar kind="recipe" record={current.recordId} readOnly={readOnly} />}
        {withoutChemistry && current ? (
          <p className="hint" role="status">
            You see this recipe’s name and details, and its firings, but not its materials, amounts or notes. An admin
            can change what you may do.
          </p>
        ) : (
          readOnly &&
          current &&
          !viewing && (
            <p className="hint" role="status">
              You can read this recipe, but not change it. An admin can change what you may do.
            </p>
          )
        )}
        {!current && !viewing && newIn}
        <section className="panel" aria-labelledby="recipe-details-heading">
          <h2 className="panel-title" id="recipe-details-heading">
            <Icon name="sliders" />
            Details
          </h2>
          <fieldset className="plain" disabled={locked}>
            <DetailsFields shown={shown} library={library} onChange={(change) => setDraft({ ...draft, ...change })} />
          </fieldset>
        </section>
        {!withoutChemistry && (
          <>
            <section className="panel" aria-labelledby="recipe-materials-heading">
              <h2 className="panel-title" id="recipe-materials-heading">
                <Icon name="flask" />
                Materials
              </h2>
              <fieldset className="plain" disabled={locked}>
                <LinesTable
                  rows={baseRows}
                  kind="material"
                  total={totals?.base}
                  onLine={setLine}
                  onRemove={removeLine}
                  onMove={moveLine}
                />
                <datalist id="materials">
                  {library.names.map(({ name, yours }) => (
                    <option key={name} value={name} label={yours ? 'Your material' : undefined} />
                  ))}
                </datalist>
                <div className="line-buttons">
                  <button type="button" className="add-line" onClick={() => addLine(false)}>
                    <Icon name="plus" />
                    Add material
                  </button>
                  {!addedRows.length && addAddition}
                </div>
                {addedRows.length > 0 && (
                  <section className="additions" aria-labelledby="recipe-additions-heading">
                    <h3 id="recipe-additions-heading">
                      Additions{' '}
                      <span className="hint">on top of the base, which adds up to 100</span>
                    </h3>
                    <LinesTable
                      rows={addedRows}
                      kind="addition"
                      total={totals?.added}
                      onLine={setLine}
                      onRemove={removeLine}
                      onMove={moveLine}
                    />
                    <div className="line-buttons">{addAddition}</div>
                  </section>
                )}
              </fieldset>
              {/* Outside the fieldset: swapping makes a new recipe or changes others, for whoever may read
                  this one. */}
              {notes && <OldMaterials old={notes.old} onSwap={onSwap} onSwapAcross={onSwapAcross} />}
            </section>
            <fieldset className="plain" disabled={locked}>
              <section className="panel">
                <label htmlFor="notes" className="panel-label">
                  <Icon name="notes" size={13} />
                  Notes
                </label>
                <textarea
                  id="notes"
                  rows={4}
                  value={shown.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                />
              </section>
            </fieldset>
          </>
        )}
        {batchSheet}
        {current && <RevisionHistory kind="recipe" current={current} viewing={viewing} onView={editor.setViewing} />}
      </main>

      {!withoutChemistry && (
        <aside className="analysis no-print" aria-label={isBody(shown.type) ? 'Chemistry' : 'Unity formula'}>
          <div className="panel">
            <AnalysisPanel
              analysis={analysis}
              body={isBody(shown.type)}
              makeup={isBody(shown.type) ? bodyMakeup(shown.lines, library.own) : null}
              bodyClass={shown.bodyClass}
              notes={notes}
              onReplaceLead={onReplaceLead}
            />
          </div>
          {limits && <div className="panel">{limits}</div>}
        </aside>
      )}
    </>
  );
}

/**
 * The base's lines or the additions', in a table of their own. Each is named by its place in its
 * table (Material 2, Addition 1), and moves to the other table with its button.
 */
function LinesTable({
  rows,
  kind,
  total,
  onLine,
  onRemove,
  onMove
}: {
  rows: { line: RecipeLine; index: number }[];
  kind: 'material' | 'addition';
  /** What the table's amounts add up to, once one is typed. */
  total?: string;
  onLine: (index: number, line: RecipeLine) => void;
  onRemove: (index: number) => void;
  onMove: (index: number) => void;
}) {
  if (!rows.length) return null;
  const base = kind === 'material';
  return (
    <table className={base ? 'lines' : 'lines added-lines'}>
      <thead>
        <tr>
          <th scope="col">{base ? 'Material' : 'Addition'}</th>
          <th scope="col" className={base ? 'num' : 'num help'} data-tip={base ? undefined : 'A percent of the base'}>
            Amount
          </th>
          <th scope="col">
            <span className="visually-hidden">Move or remove</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ line, index }, i) => {
          const n = i + 1;
          return (
            <tr key={index}>
              <td>
                <input
                  aria-label={base ? `Material ${n}` : `Addition ${n}`}
                  list="materials"
                  value={line.material}
                  onChange={(e) => onLine(index, { ...line, material: e.target.value })}
                />
              </td>
              <td className="num">
                <input
                  aria-label={base ? `Amount ${n}` : `Amount of addition ${n}`}
                  inputMode="decimal"
                  value={line.amount}
                  onChange={(e) => onLine(index, { ...line, amount: e.target.value })}
                />
              </td>
              <td className="line-actions">
                <button
                  type="button"
                  className="ghost icon-only small move-line"
                  aria-label={base ? `Move material ${n} to additions` : `Move addition ${n} to the base`}
                  data-tip={base ? 'Move to additions' : 'Move to the base'}
                  data-tip-side="left"
                  onClick={() => onMove(index)}
                >
                  <Icon name={base ? 'arrowDown' : 'arrowUp'} />
                </button>
                <button
                  type="button"
                  className="ghost icon-only small remove-line"
                  aria-label={base ? `Remove material ${n}` : `Remove addition ${n}`}
                  data-tip="Remove"
                  data-tip-side="left"
                  onClick={() => onRemove(index)}
                >
                  <Icon name="x" />
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
      {total && (
        <tfoot>
          <tr>
            <th scope="row">{base ? 'Total' : 'Added'}</th>
            <td className="num">{total}</td>
            <td />
          </tr>
        </tfoot>
      )}
    </table>
  );
}

/** What a recipe's lines add up to: the base, and what is added on top. Null until an amount is
 * typed. */
function lineTotals(lines: RecipeLine[]): { base: string; added: string } | null {
  let base = 0;
  let added = 0;
  let any = false;
  for (const line of lines) {
    const amount = numberOf(line.amount);
    if (amount === null) continue;
    any = true;
    if (line.addition) added += amount;
    else base += amount;
  }
  const shown = (value: number) => String(Math.round(value * 1000) / 1000);
  return any ? { base: shown(base), added: added ? shown(added) : '' } : null;
}

/** A recipe's kind as an icon: a drop of glaze, a block of clay, or the chemist's flask. */
export function kindIcon(type: RecipeContent['type']): IconName {
  if (!type) return 'flask';
  return isBody(type) && !isSlip(type) ? 'brick' : 'droplet';
}

function RecipeList({
  recipes,
  current,
  needsLook,
  onOpen
}: {
  recipes: RecipeHead[];
  current: RecipeHead | null;
  needsLook?: ReadonlyMap<string, string[]>;
  onOpen: (recipe: RecipeHead) => void;
}) {
  return (
    <ul className="list">
      {recipes.map((head) => {
        const name = head.content.name || 'Untitled';
        const meta = recipeMeta(head.content);
        // Why it needs a look, read out with its name (ADR 41).
        const why = needsLook?.get(head.recordId)?.join(' · ');
        const whyId = `needs-look-${head.recordId}`;
        return (
          <li key={head.recordId}>
            <button
              type="button"
              aria-label={name}
              aria-describedby={why ? whyId : undefined}
              aria-current={head.recordId === current?.recordId}
              onClick={() => onOpen(head)}
            >
              <span className="entry-icon" aria-hidden="true">
                <Icon name={kindIcon(head.content.type)} size={15} />
              </span>
              <span className="entry">
                <span className="entry-name">{name}</span>
                {meta && <span className="entry-meta">{meta}</span>}
                {why && (
                  <span id={whyId} className="entry-meta entry-look" title={`Needs a look: ${why}`}>
                    <Icon name="alert" size={11} />
                    {why}
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Under a recipe's name in the list: what it is, its cone and surface. */
function recipeMeta(content: RecipeContent): string {
  const type = RECIPE_TYPES.find((t) => t.value === content.type)?.label;
  const surface = SURFACES.find((t) => t.value === content.surface)?.label;
  return [type, content.cone && `cone ${content.cone}`, surface].filter(Boolean).join(' · ');
}

const ORDER_KEY = 'glaze-vault.recipe-order';

function savedOrder(): RecipeOrder {
  try {
    const saved = localStorage.getItem(ORDER_KEY);
    if (RECIPE_ORDERS.some((o) => o.value === saved)) return saved as RecipeOrder;
  } catch {
    // Not available: the default.
  }
  return 'changed';
}

const choices = <Value extends string>(options: { value: Value; label: string }[]) => (
  <>
    <option value="">—</option>
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </>
);

/** A recipe's optional details: what it is, how it is fired, how it looks, tags, for a slip or
 * glaze the gravity and viscosity it is mixed to, and for a body its class, forming, targets and
 * water. */
function DetailsFields({
  shown,
  library,
  onChange
}: {
  shown: RecipeContent;
  library: MaterialLibrary;
  onChange: (change: Partial<RecipeDetails>) => void;
}) {
  // Tags are typed as text, so a comma can be typed before the next tag.
  const [tagText, setTagText] = useState(() => (shown.tags ?? []).join(', '));
  const tags = shown.tags ?? [];
  const typed = parseTags(tagText);
  const tagsShown =
    typed.length === tags.length && typed.every((tag, i) => tag === tags[i]) ? tagText : tags.join(', ');
  const mixed = !!shown.gravity || !!shown.viscosity || shown.type === 'glaze' || isSlip(shown.type);
  const solids = recipeDensity(shown.lines, library.own);
  const water = waterPer100(shown.gravity ?? '', solids.density);
  const formed =
    isFormed(shown.type) ||
    !!(shown.bodyClass || shown.forming || shown.absorptionMin || shown.absorptionMax) ||
    !!(shown.shrinkageMin || shown.shrinkageMax || shown.water);
  const otherWater = otherBasis(shown);
  /** A target's two ends, each optional. */
  const range = (id: string, label: string, min: 'absorptionMin' | 'shrinkageMin', max: 'absorptionMax' | 'shrinkageMax') => (
    <div className="detail wide">
      <span className="label" id={`${id}-label`}>
        {label}
      </span>
      <div className="row tight" role="group" aria-labelledby={`${id}-label`}>
        <input
          aria-label={`${label}, from`}
          inputMode="decimal"
          value={shown[min] ?? ''}
          onChange={(e) => onChange({ [min]: e.target.value || undefined })}
        />
        <span aria-hidden="true">to</span>
        <input
          aria-label={`${label}, to`}
          inputMode="decimal"
          value={shown[max] ?? ''}
          onChange={(e) => onChange({ [max]: e.target.value || undefined })}
        />
      </div>
    </div>
  );
  const select = <Value extends string>(
    id: string,
    label: string,
    options: { value: Value; label: string }[],
    value: Value | undefined,
    set: (value: Value | undefined) => void
  ) => (
    <div className="detail">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value ?? ''} onChange={(e) => set((e.target.value as Value) || undefined)}>
        {choices(options)}
      </select>
    </div>
  );
  return (
    <div className="details">
      {select('recipe-type', 'Type', RECIPE_TYPES, shown.type, (type) => onChange({ type }))}
      <div className="detail narrow">
        <label htmlFor="recipe-cone">Cone</label>
        <input
          id="recipe-cone"
          value={shown.cone ?? ''}
          placeholder="6, or 9-10"
          onChange={(e) => onChange({ cone: e.target.value || undefined })}
        />
      </div>
      {select('recipe-atmosphere', 'Atmosphere', ATMOSPHERES, shown.atmosphere, (atmosphere) =>
        onChange({ atmosphere })
      )}
      {select('recipe-surface', 'Surface', SURFACES, shown.surface, (surface) => onChange({ surface }))}
      {select('recipe-transparency', 'Transparency', TRANSPARENCIES, shown.transparency, (transparency) =>
        onChange({ transparency })
      )}
      <div className="detail">
        <label htmlFor="recipe-color">Color</label>
        <input
          id="recipe-color"
          value={shown.color ?? ''}
          onChange={(e) => onChange({ color: e.target.value || undefined })}
        />
      </div>
      <div className="detail wide">
        <label htmlFor="recipe-tags">Tags</label>
        <input
          id="recipe-tags"
          value={tagsShown}
          placeholder="Separated by commas"
          onChange={(e) => {
            setTagText(e.target.value);
            const next = parseTags(e.target.value);
            onChange({ tags: next.length ? next : undefined });
          }}
        />
      </div>
      {mixed && (
        <>
          <div className="detail narrow">
            <label htmlFor="recipe-gravity">Specific gravity</label>
            <input
              id="recipe-gravity"
              inputMode="decimal"
              value={shown.gravity ?? ''}
              placeholder="1.78"
              aria-describedby={water === null ? undefined : 'recipe-water'}
              onChange={(e) => onChange({ gravity: e.target.value || undefined })}
            />
            {water !== null && (
              <span id="recipe-water" className="hint">
                About {Math.round(water)} g water per 100 g dry ({Math.round((100 * water) / (100 + water))}% of the
                wet weight), with solids of {solids.density.toFixed(2)} g/cm³
                {solids.worked ? ' from its materials' : ''}
              </span>
            )}
          </div>
          <div className="detail narrow">
            <label htmlFor="recipe-viscosity">Ford cup #4, s</label>
            <input
              id="recipe-viscosity"
              inputMode="decimal"
              value={shown.viscosity ?? ''}
              onChange={(e) => onChange({ viscosity: e.target.value || undefined })}
            />
          </div>
        </>
      )}
      {formed && (
        <>
          {select('recipe-body-class', 'Body', BODY_CLASSES, shown.bodyClass, (bodyClass) => onChange({ bodyClass }))}
          {(shown.type !== 'casting slip' || shown.forming) &&
            select('recipe-forming', 'Forming', FORMINGS, shown.forming, (forming) => onChange({ forming }))}
          {range('recipe-absorption', 'Absorption aimed for, %', 'absorptionMin', 'absorptionMax')}
          {range('recipe-shrinkage', 'Total shrinkage aimed for, %', 'shrinkageMin', 'shrinkageMax')}
          <div className="detail wide">
            <label htmlFor="recipe-body-water">Water to make it workable</label>
            <div className="row tight">
              <input
                id="recipe-body-water"
                inputMode="decimal"
                value={shown.water ?? ''}
                aria-describedby={otherWater === null ? undefined : 'recipe-body-water-other'}
                onChange={(e) => onChange({ water: e.target.value || undefined })}
              />
              <select
                aria-label="What the water is a share of"
                value={shown.waterBasis ?? 'dry'}
                onChange={(e) => onChange({ waterBasis: e.target.value === 'wet' ? ('wet' as WaterBasis) : undefined })}
              >
                {WATER_BASES.map((basis) => (
                  <option key={basis.value} value={basis.value}>
                    {basis.label}
                  </option>
                ))}
              </select>
            </div>
            {otherWater !== null && (
              <span id="recipe-body-water-other" className="hint">
                {shown.waterBasis === 'wet'
                  ? `That is ${otherWater.toFixed(1)} g per 100 g dry`
                  : `That is ${otherWater.toFixed(1)}% of the wet clay`}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
