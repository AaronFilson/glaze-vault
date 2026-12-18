// On hand, in Settings beside Prices (docs/adr/0041-recipe-tools-from-the-core.md, stage 4): which
// materials a collection has, not how much, for Match with what I have (Match.tsx).
import { useId, useState } from 'react';
import { api, errorText, type Access, type Revision } from '../api';
import type { MaterialLibrary } from '../chemistry';
import { Icon } from '../Icon';
import { EMPTY_ON_HAND, onHand, unusableWhy, withMaterials, withoutMaterial, type OnHandContent } from '../onHand';
import { canEdit, collectionLabel, editableCollections } from '../team';
import { useOpened } from '../useOpened';
import { CheckoutBar } from './CheckoutBar';
import { ForkChoice } from './ForkChoice';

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
  onSaved: (saved: Revision<OnHandContent>) => void;
}) {
  const id = useId();
  // Collections whose lists this person may read: not those where they only weigh batches.
  const readable = (access?.collections ?? []).filter((c) => c.role !== 'operator');
  const [chosen, setChosen] = useState<string | null>(
    () =>
      lists.find((l) => readable.some((c) => c.id === l.collectionId))?.collectionId ??
      editableCollections(access, 'onhand').find((c) => !c.owner)?.id ??
      readable[0]?.id ??
      null
  );
  if (!access?.team) {
    const list = lists[0] ?? null;
    return <OnHandList list={list} library={library} used={used} canEdit collection={null} onSaved={onSaved} />;
  }
  const list = lists.find((l) => l.collectionId === chosen) ?? null;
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
  library,
  used,
  canEdit,
  collection,
  onSaved
}: {
  list: Revision<OnHandContent> | null;
  library: MaterialLibrary;
  used: string[];
  canEdit: boolean;
  /** Where a new list goes, in a team's vault. */
  collection: string | null;
  onSaved: (saved: Revision<OnHandContent>) => void;
}) {
  const [draft, setDraft] = useState<OnHandContent>(() => list?.content ?? EMPTY_ON_HAND);
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useOpened('onhand', list?.recordId);

  const change = (next: OnHandContent) => {
    setDraft(next);
    setChanged(true);
    setMessage('');
  };
  const save = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      onSaved(await saveOnHand(list, collection, draft));
      setChanged(false);
      setMessage('On hand saved.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  const missing = used.filter((name) => !onHand(draft, name));

  return (
    <div className="on-hand">
      {list && (
        <ForkChoice
          kind="onhand"
          head={list}
          name="This list"
          readOnly={!canEdit}
          onResolved={(saved) => {
            setDraft(saved.content);
            onSaved(saved);
          }}
        />
      )}
      {list && <CheckoutBar kind="onhand" record={list.recordId} readOnly={!canEdit} />}
      <p className="hint">
        Which materials you have, not how much, so a recipe can be made again from only these: <strong>Match with what I
        have</strong>, beside Fit on a recipe.
      </p>
      <OnHandMaterials
        materials={draft.materials}
        library={library}
        onRemove={canEdit ? (name) => change(withoutMaterial(draft, name)) : undefined}
      />
      {canEdit && (
        <>
          <AddOnHand id="on-hand-add" library={library} onAdd={(name) => change(withMaterials(draft, [name]))} />
          {missing.length > 0 && (
            <p>
              <button type="button" className="link" onClick={() => change(withMaterials(draft, missing))}>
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

/** The materials on a list, each with why it cannot be matched with, if so, and a way to take it off. */
function OnHandMaterials({
  materials,
  library,
  onRemove
}: {
  materials: string[];
  library: MaterialLibrary;
  onRemove?: (name: string) => void;
}) {
  if (!materials.length) return <p className="hint">Nothing on the list yet.</p>;
  return (
    <ul className="plain-list on-hand-list" aria-label="On hand">
      {materials.map((name) => {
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
                onClick={() => onRemove(name)}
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
  onAdd
}: {
  id: string;
  library: MaterialLibrary;
  onAdd: (name: string) => void;
}) {
  const [adding, setAdding] = useState('');
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault();
        if (!adding.trim()) return;
        onAdd(adding);
        setAdding('');
      }}
    >
      <label htmlFor={id}>Add a material</label>
      <input id={id} list={`${id}-materials`} value={adding} onChange={(e) => setAdding(e.target.value)} />
      <button type="submit" disabled={!adding.trim()}>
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
