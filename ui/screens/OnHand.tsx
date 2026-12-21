// On hand, in Settings beside Prices (docs/adr/0041-recipe-tools-from-the-core.md, stage 4): which
// materials a collection has, not how much, for Match with what I have (Match.tsx).
import { useEffect, useId, useRef, useState } from 'react';
import { api, errorText, type Access, type Revision } from '../api';
import type { MaterialLibrary } from '../chemistry';
import { Icon } from '../Icon';
import { EMPTY_ON_HAND, onHand, unusableWhy, withMaterials, withoutMaterial, type OnHandContent } from '../onHand';
import { canEdit, collectionLabel, editableCollections } from '../team';
import { useOpened } from '../useOpened';
import { CheckoutBar } from './CheckoutBar';
import { ForkChoice } from './ForkChoice';

/** The collections whose On hand lists this person reads: those whose chemistry they read, as the core
 * gives a list only to them, not to batch operators or a role without chemistry. */
export function onHandReadable(access: Access | null) {
  return (access?.collections ?? []).filter((c) => c.chemistry);
}

/** Saves a list: a new revision of the one there is, or a new list in `collection`. */
export function saveOnHand(
  list: Revision<OnHandContent> | null,
  collection: string | null,
  content: OnHandContent
): Promise<Revision<OnHandContent>> {
  return list
    ? api.saveRecord<OnHandContent>('onhand', list.revisionId, content)
    : api.saveRecord<OnHandContent>('onhand', null, content, collection);
}

/** A collection's list, and any others it has: two computers may each make its first before they sync. */
export function listsIn<List extends { collectionId?: string }>(
  lists: List[],
  team: boolean,
  collection: string | null
): { list: List | null; others: List[] } {
  const mine = team ? lists.filter((l) => l.collectionId === collection) : lists;
  return { list: mine[0] ?? null, others: mine.slice(1) };
}

/**
 * A list as it is edited, in Settings or beside a match. It starts from the newest revision, with every
 * material of any other list of the collection taken into it, which saving keeps as one list. A newer
 * revision a sync brings is shown at once while nothing here is unsaved; with changes, saving goes after
 * the revision they started from, so a change made elsewhere meanwhile makes a fork to settle (ForkChoice)
 * rather than being lost. Choosing another collection starts again from its list.
 */
export function useOnHandList({
  list,
  others,
  library,
  collection,
  onSaved
}: {
  list: Revision<OnHandContent> | null;
  others: Revision<OnHandContent>[];
  library: MaterialLibrary;
  collection: string | null;
  /** The list saved, and the records of the others, deleted as taken into it. */
  onSaved: (saved: Revision<OnHandContent>, gone: string[]) => void;
}) {
  const merged = () =>
    withMaterials(
      list?.content ?? EMPTY_ON_HAND,
      others.flatMap((other) => other.content.materials),
      library
    );
  const seen = `${collection ?? ''}|${list?.revisionId ?? ''}|${others.map((o) => o.revisionId).join(' ')}`;
  const [from, setFrom] = useState({ seen, collection, base: list });
  const [draft, setDraft] = useState<OnHandContent>(merged);
  const [edited, setEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (seen === from.seen || (edited && collection === from.collection)) return;
    setFrom({ seen, collection, base: list });
    setDraft(merged());
    setEdited(false);
    setMessage('');
    setError('');
  }, [seen, edited]);

  const change = (next: OnHandContent) => {
    if (saving) return;
    setDraft(next);
    setEdited(true);
    setMessage('');
  };
  const save = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const saved = await saveOnHand(from.base, collection, draft);
      for (const other of others) await api.deleteRecord('onhand', other.revisionId);
      setFrom({ seen: `${collection ?? ''}|${saved.revisionId}|`, collection, base: saved });
      setEdited(false);
      onSaved(
        saved,
        others.map((other) => other.recordId)
      );
      setMessage(others.length ? 'On hand saved, as one list.' : 'On hand saved.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  return {
    draft,
    change,
    /** Unsaved: changed here, or lists to keep as one. */
    changed: edited || others.length > 0,
    saving,
    save,
    message,
    error,
    /** What to say of other lists taken into this one, if any. */
    together: others.length
      ? `This collection has ${others.length + 1} On hand lists, made on different computers before they synced. This shows every material on them, and saving keeps them as one list.`
      : ''
  };
}

/** Settings: the On hand lists. A one-person vault has one; in a team's, each collection may have its
 * own, and a recipe is matched with its collection's, or the newest the person can open. */
export function OnHandLists({
  lists,
  access,
  names,
  library,
  used,
  onSaved
}: {
  lists: Revision<OnHandContent>[];
  access: Access | null;
  names: Record<string, string>;
  library: MaterialLibrary;
  /** The materials the person's recipes use, to add at once. */
  used: string[];
  onSaved: (saved: Revision<OnHandContent>, gone: string[]) => void;
}) {
  const id = useId();
  const readable = onHandReadable(access);
  const [chosen, setChosen] = useState<string | null>(
    () =>
      lists.find((l) => readable.some((c) => c.id === l.collectionId))?.collectionId ??
      editableCollections(access, 'onhand').find((c) => !c.owner)?.id ??
      readable[0]?.id ??
      null
  );
  if (!access?.team) {
    const { list, others } = listsIn(lists, false, null);
    return (
      <OnHandList
        list={list}
        others={others}
        library={library}
        used={used}
        canEdit
        collection={null}
        onSaved={onSaved}
      />
    );
  }
  if (!readable.length) {
    return <p className="hint">You do not read the chemistry of any collection, so no On hand list.</p>;
  }
  const { list, others } = listsIn(lists, true, chosen);
  const editable = canEdit(access, chosen, 'onhand');
  return (
    <>
      <div className="row">
        <label htmlFor={id}>On hand in</label>
        <select id={id} value={chosen ?? ''} onChange={(e) => setChosen(e.target.value)}>
          {readable.map((collection) => (
            <option key={collection.id} value={collection.id}>
              {collectionLabel(collection, access, names)}
              {lists.some((l) => l.collectionId === collection.id) ? '' : ' (no list yet)'}
            </option>
          ))}
        </select>
      </div>
      <p className="hint">
        A recipe is matched with its own collection’s list, or, where that has none, with the newest list you can open.
      </p>
      {list || editable ? (
        <OnHandList
          key={chosen ?? 'none'}
          list={list}
          others={others}
          library={library}
          used={used}
          canEdit={editable}
          collection={chosen}
          onSaved={onSaved}
        />
      ) : (
        <p className="hint">This collection has no On hand list of its own.</p>
      )}
    </>
  );
}

/** One list: its materials, each to take off, and a way to add more. */
export function OnHandList({
  list,
  others = [],
  library,
  used,
  canEdit,
  collection,
  onSaved
}: {
  list: Revision<OnHandContent> | null;
  /** The collection's other lists, taken into this one. */
  others?: Revision<OnHandContent>[];
  library: MaterialLibrary;
  used: string[];
  canEdit: boolean;
  /** Where a new list goes, in a team's vault. */
  collection: string | null;
  onSaved: (saved: Revision<OnHandContent>, gone: string[]) => void;
}) {
  const { draft, change, changed, saving, save, message, error, together } = useOnHandList({
    list,
    others,
    library,
    collection,
    onSaved
  });
  useOpened('onhand', list?.recordId);
  const missing = used.filter((name) => !onHand(draft, name, library));

  return (
    <div className="on-hand">
      {list && (
        <ForkChoice
          kind="onhand"
          head={list}
          name="This list"
          readOnly={!canEdit}
          onResolved={(saved) => onSaved(saved, [])}
        />
      )}
      {list && <CheckoutBar kind="onhand" record={list.recordId} readOnly={!canEdit} />}
      <p className="hint">
        Which materials you have, not how much, so a recipe can be made again from only these: <strong>Match with what I
        have</strong>, beside Fit on a recipe.
      </p>
      {together && <p className="notice">{together}</p>}
      <OnHandMaterials
        materials={draft.materials}
        library={library}
        addId="on-hand-add"
        onRemove={canEdit && !saving ? (name) => change(withoutMaterial(draft, name)) : undefined}
      />
      {canEdit && (
        <>
          <AddOnHand
            id="on-hand-add"
            library={library}
            disabled={saving}
            onAdd={(name) => change(withMaterials(draft, [name], library))}
          />
          {missing.length > 0 && (
            <p>
              <button
                type="button"
                className="link"
                disabled={saving}
                onClick={() => change(withMaterials(draft, missing, library))}
              >
                Add the materials your recipes use ({missing.length} not on it)
              </button>{' '}
              <span className="hint">then take off those you do not have.</span>
            </p>
          )}
          <div className="row">
            <button type="button" className="primary" disabled={saving || !changed} onClick={() => void save()}>
              <Icon name="save" />
              {saving ? 'Saving…' : 'Save On hand'}
            </button>
            {message && (
              <span className="hint" role="status">
                {message}
              </span>
            )}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}

/** After a material is taken off a list, the keyboard's place: the next one's button, or the one
 * before, or with none left, the field to add one (`addId`). */
export function focusAfterTaking(within: HTMLElement | null, index: number, addId: string) {
  setTimeout(() => {
    const buttons = within?.querySelectorAll<HTMLButtonElement>('button[aria-label^="Take "]');
    const next = buttons?.[index] ?? buttons?.[index - 1] ?? document.getElementById(addId);
    next?.focus();
  });
}

/** The materials on a list, each with why it cannot be matched with, if so, and a way to take it off. */
function OnHandMaterials({
  materials,
  library,
  addId,
  onRemove
}: {
  materials: string[];
  library: MaterialLibrary;
  /** The field to add a material, where the keyboard goes when the last is taken off. */
  addId: string;
  onRemove?: (name: string) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  if (!materials.length) return <p className="hint">Nothing on the list yet.</p>;
  return (
    <ul className="plain-list on-hand-list" aria-label="On hand" ref={list}>
      {materials.map((name, index) => {
        const why = unusableWhy(library, name);
        return (
          <li key={name}>
            {name}
            {why && <span className="hint"> · {why}</span>}
            {onRemove && (
              <button
                type="button"
                className="link"
                aria-label={`Take ${name} off the list`}
                onClick={() => {
                  onRemove(name);
                  focusAfterTaking(list.current, index, addId);
                }}
              >
                <Icon name="x" size={12} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A material to add to a list, typed or chosen from every material Glaze Vault knows. */
export function AddOnHand({
  id,
  library,
  disabled = false,
  onAdd
}: {
  id: string;
  library: MaterialLibrary;
  /** While the list is being saved, so nothing is added that the save leaves out. */
  disabled?: boolean;
  onAdd: (name: string) => void;
}) {
  const [adding, setAdding] = useState('');
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled || !adding.trim()) return;
        onAdd(adding);
        setAdding('');
      }}
    >
      <label htmlFor={id}>Add a material</label>
      <input
        id={id}
        list={`${id}-materials`}
        value={adding}
        disabled={disabled}
        onChange={(e) => setAdding(e.target.value)}
      />
      <button type="submit" disabled={disabled || !adding.trim()}>
        <Icon name="plus" />
        Add to the list
      </button>
      <datalist id={`${id}-materials`}>
        {library.names.map(({ name }) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </form>
  );
}
