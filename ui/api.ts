// The Rust core's commands (crates/app/src/lib.rs). The UI makes no access decisions: it shows
// what these return.
import { invoke as tauriInvoke, type InvokeArgs, type InvokeOptions } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { BatchSheet } from './batch';
import type { Firing, FiringContent } from './firing';
import type { LimitsContent } from './limits';
import type { Mix, MixContent } from './mix';
import type { OnHandContent } from './onHand';
import type { PricesContent } from './prices';
import type { MaterialContent, RecipeContent } from './chemistry';

/** Calls to the core not answered yet, by when they were made; the development tools show any
 * that take long. */
export const pendingCalls = new Map<number, { command: string; at: number }>();
let nextCall = 0;

function invoke<T>(command: string, args?: InvokeArgs, options?: InvokeOptions): Promise<T> {
  const id = ++nextCall;
  pendingCalls.set(id, { command, at: Date.now() });
  return tauriInvoke<T>(command, args, options).finally(() => pendingCalls.delete(id));
}

export type Platform = 'desktop' | 'ios' | 'android';

export interface VaultStatus {
  exists: boolean;
  unlocked: boolean;
  version: string;
  updatesConfigured: boolean;
  /** True only in `--features review-demo` App Store / Play Store review builds. */
  demoAvailable?: boolean;
  /** What this build runs on (docs/adr/0027-phones.md). */
  platform: Platform;
  /** A team's people, to choose from on the lock screen; empty for a one-person vault. */
  people: Person[];
}

/** What a person may do in a collection (docs/adr/0012-teams-on-one-computer.md, 0004): a built-in
 * role, or "role:" and the id of one an admin made. */
export type Role = 'operator' | 'chemist' | 'tester' | 'formulator' | 'admin' | `role:${string}`;

/** What a role admins make may do besides changing records. Without chemistry it reads recipes'
 * names and details and firings, and may change only firings; managing needs chemistry. */
export interface Capabilities {
  export: boolean;
  print: boolean;
  chemistry: boolean;
  manage: boolean;
}

/** A role an admin made: it changes these kinds, and may do what its capabilities say. */
export interface CustomRole extends Capabilities {
  id: string;
  name: string;
  changes: Kind[];
}

export interface Person {
  id: string;
  name: string;
  admin: boolean;
  /** Added by an admin and not signed in since. */
  mustSetPassword: boolean;
}

export interface Collection {
  id: string;
  name: string;
  /** The person whose private collection it is. */
  owner: string | null;
  role: Role;
  /** The kinds of record this person may make and change here, as the core decides. */
  changes: Kind[];
  /** What else they may do here. Without chemistry, recipes come with no lines or notes. */
  export: boolean;
  print: boolean;
  chemistry: boolean;
  /** Gives and takes away roles here; an admin manages every collection. */
  manage: boolean;
}

/** Who unlocked the vault, whether it is a team's, and what they can open. */
export interface Access {
  team: boolean;
  me: Person;
  collections: Collection[];
}

export interface Grant {
  person: string;
  collection: string;
  role: Role;
}

/** Everyone in a team's vault and their roles, for an admin. */
export interface Team {
  people: Person[];
  grants: Grant[];
}

/** Kept in the vault, per person (crates/core/src/vault.rs). */
export interface Settings {
  autoLock: boolean;
  autoLockMinutes: number;
  /** 0 means no reminder. */
  backupReminderDays: number;
  /** On a phone, keep backups where the phone's own backup takes them (docs/adr/0028-a-phones-own-vault.md). */
  phoneBackups: boolean;
}

/** Kept outside the vault, because they apply before it is unlocked. */
export interface Preferences {
  checkForUpdates: boolean;
}

export interface LastBackup {
  at: number;
  fileName: string;
}

export interface ChosenBackup {
  path: string;
  fileName: string;
  createdAt: number;
  appVersion: string;
  /** For a team's backup, the admins who can restore it. */
  admins: Person[];
}

/** A backup a phone's own vault made of itself (docs/adr/0028-a-phones-own-vault.md). */
export interface OwnBackup {
  at: number;
  fileName: string;
  /** False for one made without its photos, to fit Android's backup. */
  photos: boolean;
  size: number;
}

export interface PhoneBackups {
  /** Whether this vault backs itself up: the setting is on, and in a team the person is an admin. */
  on: boolean;
  last: OwnBackup | null;
  /** What the phone's own backup takes of the app, if it limits it (Android). */
  budget: number | null;
}

/** A backup left on this phone by its own vault, to restore from. */
export interface PhoneBackup extends ChosenBackup {
  photos: boolean;
}

/** A vault that a restore moved aside, beside the vault's files. */
export interface SetAside {
  name: string;
  setAsideAt: number;
}

export interface UpdateInfo {
  version: string;
  notes: string | null;
}

/** Unsaved edits to one record: the revision they started from (none for a new record). */
export interface DraftPart<Content> {
  recordId: string | null;
  revisionId: string | null;
  content: Content;
}

/** Unsaved edits, kept encrypted until they are saved or discarded, so they outlast locking,
 * closing the app or a crash. */
export interface Draft {
  recipe?: DraftPart<RecipeContent>;
  material?: DraftPart<MaterialContent>;
  firing?: DraftPart<FiringContent>;
  mix?: DraftPart<MixContent>;
}

export type RestoreWith =
  | { password: string }
  | { words: string; newPassword: string }
  /** The organization's recovery key, which gives the admin chosen a new password. */
  | { words: string; newPassword: string; organization: true };

export interface RestoreResult {
  setAside: string | null;
  /** After restoring with the organization's recovery key, the admin's new recovery key. */
  recoveryWords: string[] | null;
}

export type Kind = 'recipe' | 'material' | 'batch' | 'firing' | 'mix' | 'limits' | 'prices' | 'onhand';

/** A file kept with a record, such as a firing's photo. */
export interface Attachment {
  id: string;
  recordId: string;
  mediaType: string;
  size: number;
  createdAt: number;
}

/** One saved revision of a record. A list holds each record's newest. */
export interface Revision<Content> {
  recordId: string;
  revisionId: string;
  number: number;
  savedAt: number;
  content: Content;
  /** The revision that deleted its record, with the content it had, to restore (ADR 9). */
  deleted?: boolean;
  collectionId?: string;
  /** The record's other newest revisions, when it was changed in two places at once (ADR 17). */
  forks?: Fork[];
  /** The person who saved it. */
  author?: string;
  /** Who signed it and whether that checks (ADR 19). Only a record's history has it. */
  signed?: Signed;
}

/** A signature over a revision: by whom, in what capacity, and whether it checks. */
export interface Signed {
  by: string;
  /** Saved it; vouched for it, as it was saved before revisions were signed; or moved it. */
  as: 'author' | 'attester' | 'mover';
  /** Good; good but by a key no admin has certified yet; or not matching what it signs. */
  check: SignatureCheck;
}

/** A photo's signature, with who added it: one moved or vouched for is signed by someone else. */
export interface PhotoSigned extends Signed {
  author: string;
}

export type SignatureCheck = 'good' | 'unconfirmed' | 'bad';

/** What the page tells the audit log, which only it knows (ADR 19). */
export type Note =
  | { action: 'opened'; kind: Kind; record: string }
  | { action: 'printed'; kind: Kind; record: string; detail?: string }
  | { action: 'exported'; detail: string };

/** One thing someone did. Ids only: names come from what this person can open. */
export interface AuditEntry {
  seq: number;
  at: number;
  person: string | null;
  action: string;
  kind: Kind | null;
  record: string | null;
  collection: string | null;
  detail: string | null;
  check: SignatureCheck;
}

/** The audit log, newest first, and whether its chain is whole. */
export interface AuditLog {
  entries: AuditEntry[];
  intact: boolean;
}

/** Another newest revision of a record that forked. */
export interface Fork {
  revisionId: string;
  savedAt: number;
  /** That branch deleted the record, on a computer that did not see the other change. */
  deleted: boolean;
}

export type RecipeHead = Revision<RecipeContent>;
export type MaterialHead = Revision<MaterialContent>;

/** What a failed command rejects with: a stable code and a sentence for the person. */
export interface CommandError {
  code: string;
  message: string;
}

/**
 * A recipe as the screens expect it. Someone who reads a collection without its chemistry gets
 * its recipes with no lines or notes (docs/adr/0004-roles-and-collections.md); they are shown as
 * empty, and the screens say why.
 */
function filled<Content>(revision: Revision<Content>): Revision<Content> {
  const content = revision.content as Partial<RecipeContent>;
  if (Array.isArray(content.lines) && typeof content.notes === 'string') return revision;
  return { ...revision, content: { ...content, lines: content.lines ?? [], notes: content.notes ?? '' } as Content };
}

/** Whether this vault syncs with a LAN host, and whether it can serve as one
 * (docs/adr/0022-host-mode.md). */
export interface NetworkStatus {
  replica: boolean;
  /** The host is on this computer. */
  hostHere: boolean;
  hostAddress: string | null;
  /** hostd is installed beside the app. */
  canHost: boolean;
  defaultPort: number;
  /** This computer, as the host knows it. */
  device: string | null;
  /** The host moved here from its file: its store here is the only whole one (ADR 37). */
  hostMovedHere: boolean;
  /** This computer served the vault and stopped, to move the host elsewhere (ADR 37). */
  hostRetired: boolean;
}

export interface SyncReport {
  pulled: number;
  accepted: number;
  refused: number;
}

/** How the background sync stands (docs/adr/0023-client-mode.md), sent as `sync-status`. */
export interface SyncStatus {
  replica: boolean;
  syncing: boolean;
  /** When the last sync worked, in ms since the epoch. */
  lastSynced: number | null;
  error: string | null;
  /** Whether this computer hears from the host now. */
  watching: boolean;
  /** Saved here and not at the host yet. */
  waiting: number;
  /** What the host would not take. */
  refused: number;
  photosWaiting: number;
}

/** A host serving a vault on this network, as it advertises itself. */
export interface FoundHost {
  name: string;
  address: string;
}

export interface Joining {
  /** This computer's key, for the admin to check. */
  fingerprint: string;
  suggestedName: string;
}

/** Someone changing a record on some computer (plan section 3.5). */
export interface Checkout {
  record: string;
  person: string;
  name: string;
  mine: boolean;
  since: number;
  expires: number;
}

export interface PairingCode {
  code: string;
  expiresAt: number;
  /** The same pairing as a QR code for a phone to scan, as SVG. */
  qrSvg: string | null;
}

/** A computer that used a pairing code, for the admin to compare with what it shows. */
export interface PairingComputer {
  device: string;
  name: string;
  fingerprint: string;
}

/** A computer that syncs with the host. */
export interface Device {
  id: string;
  name: string;
  people: string[];
  issuedAt: number;
  revoked: boolean;
  /** Revoked as lost or stolen. */
  lost: boolean;
}

/** The vault's rule for computers that go without reaching the host (docs/adr/0024-offline-limits-and-revocation.md). */
/** One of the backups hostd keeps on the host computer. */
export interface HostBackup {
  name: string;
  madeAt: number;
  bytes: number;
}

export interface OfflinePolicy {
  nagDays: number;
  /** Null: changes never stop. */
  limitDays: number | null;
  byRole: { role: Role; nagDays: number; limitDays: number | null }[];
}

/** How this computer stands against that rule. */
export interface OfflineStatus {
  applies: boolean;
  lastSynced: number | null;
  days: number;
  nagDays: number;
  limitDays: number | null;
  extendedUntil: number | null;
  nag: boolean;
  readOnly: boolean;
  clockBack: boolean;
}

/** A computer revoked; for one lost, its people's new one-time passwords. */
export interface Revoked {
  devices: Device[];
  passwords: [string, string][];
}

export const api = {
  status: () => invoke<VaultStatus>('vault_status'),
  /** Makes the vault, leaves it unlocked, and returns the 24 recovery words. */
  create: (password: string) => invoke<string[]>('create_vault', { password }),
  /** Review builds only: opens a local sample vault (password: `glaze demo`). */
  openDemoVault: () => invoke<void>('open_demo_vault'),
  /** A team's vault needs the person; a one-person vault's is found without. */
  unlock: (password: string, person: string | null = null) => invoke<void>('unlock', { person, password }),
  recover: (words: string, newPassword: string, person: string | null = null) =>
    invoke<void>('recover', { person, words, newPassword }),
  /** Gives an admin a new password with the organization's recovery key; returns their new
   * recovery words. */
  recoverOrganization: (admin: string, words: string, newPassword: string) =>
    invoke<string[]>('recover_organization', { admin, words, newPassword }),
  access: () => invoke<Access>('my_access'),
  team: () => invoke<Team>('team'),
  /** Makes the vault a team's with this person as admin; returns the organization's recovery words. */
  growIntoTeam: (name: string) => invoke<string[]>('grow_into_team', { name }),
  addPerson: (name: string, oneTimePassword: string, roles: [string, Role][]) =>
    invoke<Person>('add_person', { name, oneTimePassword, roles }),
  /** At a first sign-in; returns the person's recovery words. */
  setOwnPassword: (newPassword: string) => invoke<string[]>('set_own_password', { newPassword }),
  /** Null takes the role away. */
  setRole: (person: string, collection: string, role: Role | null) =>
    invoke<void>('set_role', { person, collection, role }),
  removePerson: (person: string) => invoke<void>('remove_person', { person }),
  resetPerson: (person: string, oneTimePassword: string) =>
    invoke<void>('reset_person', { person, oneTimePassword }),
  makeAdmin: (person: string) => invoke<void>('make_admin', { person }),
  /** Returns the organization's new recovery words: the old sheet stops working. */
  takeAdminAway: (person: string) => invoke<string[]>('take_admin_away', { person }),
  newOrganizationRecoveryKey: () => invoke<string[]>('new_organization_recovery_key'),
  /** Removes everyone else and the organization key; returns where the backup made first is. */
  goBackToOnePerson: () => invoke<string>('go_back_to_one_person'),
  createCollection: (name: string) => invoke<Collection>('create_collection', { name }),
  customRoles: () => invoke<CustomRole[]>('custom_roles'),
  createRole: (name: string, changes: Kind[], may: Capabilities) =>
    invoke<CustomRole>('create_role', { name, changes, may }),
  changeRole: (id: string, name: string, changes: Kind[], may: Capabilities) =>
    invoke<void>('change_role', { id, name, changes, may }),
  /** Refused while anyone has the role. */
  deleteRole: (id: string) => invoke<void>('delete_role', { id }),
  renameCollection: (collection: string, name: string) => invoke<void>('rename_collection', { collection, name }),
  lock: () => invoke<void>('lock'),
  changePassword: (current: string, newPassword: string) => invoke<void>('change_password', { current, newPassword }),
  recipes: () => invoke<RecipeHead[]>('list_records', { kind: 'recipe' }).then((list) => list.map(filled)),
  /** A new record goes into `collection`, when one is named. */
  saveRecipe: (parent: string | null, content: RecipeContent, collection: string | null = null) =>
    invoke<RecipeHead>('save_record', { kind: 'recipe', parent, collection, content }),
  materials: () => invoke<MaterialHead[]>('list_records', { kind: 'material' }),
  batchSheets: () => invoke<BatchSheet[]>('list_records', { kind: 'batch' }),
  firings: () => invoke<Firing[]>('list_records', { kind: 'firing' }),
  mixes: () => invoke<Mix[]>('list_records', { kind: 'mix' }),
  limitSets: () => invoke<Revision<LimitsContent>[]>('list_records', { kind: 'limits' }),
  priceLists: () => invoke<Revision<PricesContent>[]>('list_records', { kind: 'prices' }),
  onHandLists: () => invoke<Revision<OnHandContent>[]>('list_records', { kind: 'onhand' }),
  /** Asks for a photo and returns its bytes; empty if cancelled. */
  choosePhoto: () => invoke<ArrayBuffer | number[]>('choose_photo').then((bytes) => new Uint8Array(bytes)),
  addAttachment: (kind: Kind, recordId: string, mediaType: string, bytes: Uint8Array) =>
    invoke<Attachment>('add_attachment', bytes, {
      headers: { kind, 'record-id': recordId, 'media-type': mediaType }
    }),
  attachment: (id: string) =>
    invoke<ArrayBuffer | number[]>('get_attachment', { id }).then((bytes) => new Uint8Array(bytes)),
  /** Who signed an attachment and whether it checks; null for one kept before signing (ADR 19). */
  attachmentSigned: (id: string) => invoke<PhotoSigned | null>('get_attachment_signed', { id }),
  saveMaterial: (parent: string | null, content: MaterialContent, collection: string | null = null) =>
    invoke<MaterialHead>('save_record', { kind: 'material', parent, collection, content }),
  saveRecord: <Content>(kind: Kind, parent: string | null, content: Content, collection: string | null = null) =>
    invoke<Revision<Content>>('save_record', { kind, parent, collection, content }),
  /** Saves several revisions at once, all or none: `[parent, content]` each, as for saveRecord. */
  saveRecords: <Content>(kind: Kind, revisions: [string | null, Content][], collection: string | null = null) =>
    invoke<Revision<Content>[]>('save_records', { kind, collection, revisions }),
  /** Every revision of a record, newest first. */
  history: <Content>(kind: Kind, recordId: string) =>
    invoke<Revision<Content>[]>('record_history', { kind, recordId }).then((list) =>
      kind === 'recipe' ? list.map(filled) : list
    ),
  /** Deletes a record by its newest revision; returns the revision that deleted it. */
  deleteRecord: <Content>(kind: Kind, newest: string) => invoke<Revision<Content>>('delete_record', { kind, newest }),
  /** The deleted records, newest first. */
  deletedRecords: <Content>(kind: Kind) =>
    invoke<Revision<Content>[]>('deleted_records', { kind }).then((list) => (kind === 'recipe' ? list.map(filled) : list)),
  /** Ends a fork: keeps `keep`, one of a record's newest revisions, and sets aside `others`, all the
   * rest of them. Returns the revision that does so. */
  resolveFork: <Content>(kind: Kind, keep: string, others: string[]) =>
    invoke<Revision<Content>>('resolve_fork', { kind, keep, others }),
  /** Moves records, with all their revisions and attachments, to another collection, all or none. */
  moveRecords: (records: [Kind, string][], to: string) => invoke<void>('move_records', { records, to }),
  /** Tells the audit log what the page did. Failing to does not stop the page. */
  note: (note: Note) => invoke<void>('note', { note }),
  /** The audit log, newest first: `limit` entries, or all. For an admin. */
  networkStatus: () => invoke<NetworkStatus>('network_status'),
  syncNow: () => invoke<SyncReport>('sync_now'),
  /** Serves the vault from this computer; the system asks for an administrator. */
  startHosting: (port: number | null, name: string) => invoke<SyncReport>('start_hosting', { port, name }),
  /** Stops serving; unless `anyway`, only after a last sync works. When `moving`, or on a computer
   * the host moved to, the store is kept and this vault stays the host's, to leave and join again. */
  stopHosting: (anyway: boolean, moving: boolean) => invoke<{ kept: boolean }>('stop_hosting', { anyway, moving }),
  startPairing: () => invoke<PairingCode>('start_pairing'),
  waitForPairing: () => invoke<PairingComputer>('wait_for_pairing'),
  approvePairing: (people: string[]) => invoke<void>('approve_pairing', { people }),
  cancelPairing: () => invoke<void>('cancel_pairing'),
  /** Stops waiting for the admin to approve this computer. */
  cancelJoin: () => invoke<void>('cancel_join'),
  devices: () => invoke<Device[]>('devices'),
  syncStatus: () => invoke<SyncStatus>('sync_status'),
  /** The hosts that answer on this network within a few seconds. */
  discoverHosts: () => invoke<FoundHost[]>('discover_hosts'),
  prepareJoin: () => invoke<Joining>('prepare_join'),
  /** Waits until an admin approves this computer, then it holds a locked vault to sign in to. */
  joinVault: (address: string, code: string, name: string, invite: string | null = null) =>
    invoke<void>('join_vault', { address, code, name, invite }),
  /** Removes this computer's copy of the vault. */
  leaveVault: () => invoke<void>('leave_vault'),
  checkouts: () => invoke<Checkout[]>('checkouts'),
  checkOut: (kind: Kind, record: string, takeOver: boolean) =>
    invoke<Checkout[]>('check_out', { kind, record, takeOver }),
  releaseCheckout: (record: string) => invoke<Checkout[]>('release_checkout', { record }),
  offlineStatus: () => invoke<OfflineStatus>('offline_status'),
  extendOffline: (code: string) => invoke<OfflineStatus>('extend_offline', { code }),
  offlinePolicy: () => invoke<OfflinePolicy>('offline_policy'),
  setOfflinePolicy: (policy: OfflinePolicy) => invoke<void>('set_offline_policy', { policy }),
  /** For an admin: a code another computer types to take changes for `days` more. */
  extensionCode: (device: string, days: number) => invoke<string>('extension_code', { device, days }),
  revokeDevice: (device: string, lost: boolean) => invoke<Revoked>('revoke_device', { device, lost }),
  /** On a computer that syncs: photos only when opened, rather than all (the plan's question 9). */
  photosOnDemand: () => invoke<boolean>('photos_on_demand'),
  setPhotosOnDemand: (on: boolean) => invoke<void>('set_photos_on_demand', { on }),
  /** Fetches a photo that has not come yet at the next sync, first. */
  wantPhoto: (id: string) => invoke<void>('want_photo', { id }),
  /** For an admin on a computer that syncs (docs/adr/0025-host-backups-from-the-app.md). */
  hostBackups: () => invoke<HostBackup[]>('host_backups'),
  restoreHostBackup: (name: string) => invoke<void>('restore_host_backup', { name }),
  /** Null if the person cancelled; otherwise when the backup was made. */
  saveHostBackup: (suggestedName: string) => invoke<number | null>('save_host_backup', { suggestedName }),
  restoreHostFromFile: () => invoke<number | null>('restore_host_from_file'),
  /** Null if the person cancelled (docs/adr/0037-moving-the-host.md). A file older than a
   * revocation this computer knows of fails with `host-backup-stale` unless `anyway`. */
  moveHostHere: (port: number | null, name: string, anyway: boolean) =>
    invoke<SyncReport | null>('move_host_here', { port, name, anyway }),
  auditLog: (limit: number | null) => invoke<AuditLog>('audit_log', { limit }),
  /** Removes every revision of a deleted record; returns how many there were. */
  eraseRecord: (kind: Kind, recordId: string) => invoke<number>('erase_record', { kind, recordId }),
  newRecoveryKey: (password: string) => invoke<string[]>('new_recovery_key', { password }),
  settings: () => invoke<Settings>('get_settings'),
  setSettings: (settings: Settings) => invoke<void>('set_settings', { settings }),
  /** Keeps the draft, encrypted, and locks. */
  lockWithDraft: (draft: Draft) => invoke<void>('lock_with_draft', { draft }),
  draft: () => invoke<Draft | null>('get_draft'),
  saveDraft: (draft: Draft) => invoke<void>('save_draft', { draft }),
  clearDraft: () => invoke<void>('clear_draft'),
  lastBackup: () => invoke<LastBackup | null>('last_backup'),
  /** Asks where to save, then backs up. Null if cancelled. */
  backUp: (suggestedName: string) => invoke<LastBackup | null>('back_up', { suggestedName }),
  chooseBackup: () => invoke<ChosenBackup | null>('choose_backup'),
  /** Null on a desktop and on a computer that syncs. */
  phoneBackupStatus: () => invoke<PhoneBackups | null>('phone_backup_status'),
  /** Backs a phone's own vault up if one is due; the core decides. */
  phoneBackUp: () => invoke<OwnBackup | null>('phone_back_up'),
  /** Backups on this phone to restore from, newest first; none on a desktop. */
  phoneBackups: () => invoke<PhoneBackup[]>('phone_backups'),
  /** `person` is the admin restoring a team's backup. */
  restoreBackup: (path: string, using: RestoreWith, person: string | null = null) =>
    invoke<RestoreResult>('restore_backup', { path, person, ...using }),
  /** Asks for a file to import and reads it. Null if cancelled. */
  chooseImport: () => invoke<{ fileName: string; contents: string } | null>('choose_import'),
  setAside: () => invoke<SetAside[]>('set_aside_vaults'),
  /** Locks, and swaps the vault with one set aside; returns where the open one went. */
  bringBack: (name: string) => invoke<{ setAside: string | null }>('bring_back_vault', { name }),
  /** Asks where to save, then writes. The file name, or null if cancelled. */
  saveExport: (suggestedName: string, contents: string) =>
    invoke<string | null>('save_export', { suggestedName, contents }),
  /** Asks where to save a PDF, and saves it; the name saved, or null if cancelled. */
  savePdf: (suggestedName: string, bytes: Uint8Array) =>
    invoke<string | null>('save_pdf', bytes, { headers: { 'suggested-name': encodeURIComponent(suggestedName) } }),
  preferences: () => invoke<Preferences>('get_preferences'),
  setPreferences: (preferences: Preferences) => invoke<void>('set_preferences', { preferences }),
  checkForUpdate: () => invoke<UpdateInfo | null>('check_for_update'),
  /** Downloads, locks the vault, installs and restarts. */
  installUpdate: () => invoke<void>('install_update')
};

/** Hears an event from the core until the returned function is called. `ready`, when given, runs
 * once the listener is registered (or when there is no event system, as in unit tests), so an
 * initial read cannot miss an event that fired before listening began. */
export function onEvent<T>(
  name: 'sync-status' | 'vault-changed' | 'vault-removed',
  handler: (payload: T) => void,
  ready?: () => void
): () => void {
  let stop: (() => unknown) | null = null;
  let stopped = false;
  // The page may be going, with the app's event system: then nothing is left to stop.
  const quietly = (unlisten: () => unknown) => {
    try {
      Promise.resolve(unlisten()).catch(() => {});
    } catch {
      // As above.
    }
  };
  listen<T>(name, (event) => handler(event.payload)).then(
    (unlisten) => {
      if (stopped) {
        quietly(unlisten);
        return;
      }
      stop = unlisten;
      ready?.();
    },
    () => {
      if (!stopped) ready?.();
    }
  );
  return () => {
    stopped = true;
    if (stop) quietly(stop);
  };
}

/** What a sync that brought something sends with `vault-changed`. */
export interface VaultChanged {
  pulled: number;
  fetched: number;
}

export function errorCode(error: unknown): string | null {
  return error && typeof error === 'object' && 'code' in error ? String((error as CommandError).code) : null;
}

export function errorText(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) return String((error as CommandError).message);
  return String(error);
}

export const MIN_PASSWORD_CHARS = 8;
