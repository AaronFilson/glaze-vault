// Development only: the app in an ordinary browser, with sample records and a fake core, to look at
// and screenshot its screens without building the Tauri app or making a vault. Run `npm run dev:ui`
// and open http://localhost:1420/ui/preview/. Nothing here is built into the app (vite.config.ts
// builds index.html only).
//
// What the page shows comes from its address:
//   ?screen=open|unlock|setup   the open vault (the default), the lock screen or the first run
//   &team=1                     a team's vault, signed in as its admin, with collections and people
//   &platform=ios|android       a phone's screens
//   &replica=1                  a computer that syncs with a host, for the bar's sync status
//   &empty=1                    a vault with nothing in it yet
//   &update=1                   an update ready to install, as its notice shows
//   &backup=due                 the backup reminder
//   &palette=tenmoku            another glaze's colors (Settings > Appearance), &density=compact
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { mockIPC } from '@tauri-apps/api/mocks';
import type { Access, MaterialHead, Person, RecipeHead, Revision, Settings, VaultStatus } from '../api';
import { App } from '../App';
import { applyAppearance, loadAppearance } from '../appearance';
import type { BatchSheet } from '../batch';
import type { Firing } from '../firing';
import type { LimitsContent } from '../limits';
import type { Mix } from '../mix';
import '../styles.css';

const params = new URLSearchParams(location.search);
const team = params.get('team') === '1';
const empty = params.get('empty') === '1';
const platform = (params.get('platform') ?? 'desktop') as VaultStatus['platform'];
const screen = params.get('screen') ?? 'open';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
let made = 0;
function revision<Content>(content: Content, daysAgo: number, number = 1, collectionId = 'studio'): Revision<Content> {
  made += 1;
  return {
    recordId: `record-${made}`,
    revisionId: `revision-${made}`,
    number,
    savedAt: now - daysAgo * DAY,
    content,
    ...(team ? { collectionId } : {})
  } as Revision<Content>;
}

const clear: RecipeHead = revision(
  {
    name: 'Cone 6 Clear Gloss',
    type: 'glaze',
    cone: '6',
    atmosphere: 'oxidation',
    surface: 'glossy',
    transparency: 'transparent',
    tags: ['clear', 'liner'],
    lines: [
      { material: 'Ferro Frit 3124', amount: '32' },
      { material: 'Nepheline Syenite A270', amount: '24' },
      { material: 'EPK Kaolin', amount: '14' },
      { material: 'Whiting', amount: '8' },
      { material: 'Silica', amount: '22' }
    ],
    notes: 'Liner glaze for cone 6 oxidation. Sieved through 80 mesh.'
  },
  1,
  4
);
const shino: RecipeHead = revision(
  {
    name: 'Cone 6 Shino',
    type: 'glaze',
    cone: '6',
    atmosphere: 'oxidation',
    surface: 'satin',
    transparency: 'semi-opaque',
    color: 'Warm amber',
    tags: ['shino'],
    lines: [
      { material: 'Nepheline Syenite A270', amount: '58' },
      { material: 'EPK Kaolin', amount: '24' },
      { material: 'G-200 Feldspar', amount: '12' },
      { material: 'Silica', amount: '6' },
      { material: 'Red Iron Oxide (theoretical)', amount: '1.5', addition: true }
    ],
    notes: 'Warm satin shino.'
  },
  3,
  2
);
const porcelain: RecipeHead = revision(
  {
    name: 'Cone 6 Porcelain Body',
    type: 'clay body',
    cone: '6',
    atmosphere: 'oxidation',
    bodyClass: 'porcelain',
    forming: 'throwing',
    absorptionMin: '0',
    absorptionMax: '1.5',
    shrinkageMin: '11',
    shrinkageMax: '14',
    water: '24',
    tags: ['porcelain'],
    lines: [
      { material: 'Grolleg China Clay', amount: '50' },
      { material: 'Nepheline Syenite A270', amount: '25' },
      { material: 'Silica', amount: '25' }
    ],
    notes: 'Translucent porcelain for thrown work.'
  },
  6,
  3,
  'research'
);
const blue: RecipeHead = revision(
  {
    name: 'Floating Blue',
    type: 'glaze',
    cone: '6',
    atmosphere: 'oxidation',
    surface: 'glossy',
    color: 'Variegated blue',
    tags: ['blue', 'layering'],
    lines: [
      { material: 'Gerstley Borate', amount: '27' },
      { material: 'Talc', amount: '11' },
      { material: 'Custer Spar', amount: '20' },
      { material: 'Silica', amount: '42' },
      { material: 'Red Iron Oxide (theoretical)', amount: '2', addition: true },
      { material: 'Cobalt Carbonate (theoretical)', amount: '1', addition: true }
    ],
    notes: ''
  },
  12
);
const matte: RecipeHead = revision(
  {
    name: 'Satin Matte White',
    type: 'glaze',
    cone: '6',
    atmosphere: 'oxidation',
    surface: 'matte',
    transparency: 'opaque',
    tags: ['white'],
    lines: [
      { material: 'Custer Spar', amount: '24' },
      { material: 'Dolomite', amount: '20' },
      { material: 'Whiting', amount: '4' },
      { material: 'EPK Kaolin', amount: '26' },
      { material: 'Silica', amount: '26' },
      { material: 'Zircopax Plus', amount: '8', addition: true }
    ],
    notes: ''
  },
  30,
  1,
  'research'
);
const recipes: RecipeHead[] = empty ? [] : [clear, shino, porcelain, blue, matte];

const grolleg: MaterialHead = revision(
  {
    name: 'Studio Grolleg Lot 2026',
    category: 'material',
    basis: 'analysis',
    class: 'kaolin',
    oxides: [
      { oxide: 'SiO2', percent: '48.0' },
      { oxide: 'Al2O3', percent: '37.0' },
      { oxide: 'Fe2O3', percent: '0.6' },
      { oxide: 'K2O', percent: '1.8' }
    ],
    loi: '12.2',
    notes: 'Supplier lot analysis.'
  } as MaterialHead['content'],
  9
);
const materials: MaterialHead[] = empty ? [] : [grolleg];

const firings: Firing[] = empty
  ? []
  : [
      revision(
        {
          recipe: porcelain.recordId,
          recipeNumber: porcelain.number,
          recipeName: porcelain.content.name,
          firedOn: '2026-12-08',
          cone: '6',
          atmosphere: 'oxidation',
          kiln: 'Studio Electric',
          bar: {
            mark: '100',
            dry: '94.5',
            fired: '87.0',
            firedWeight: '48.2',
            soakedWeight: '48.6',
            suspendedWeight: '28.9'
          },
          notes: 'Test bar: vitrified, clean white surface.',
          photos: []
        },
        5
      ),
      revision(
        {
          recipe: clear.recordId,
          recipeNumber: clear.number,
          recipeName: clear.content.name,
          firedOn: '2026-12-02',
          cone: '6',
          atmosphere: 'oxidation',
          kiln: 'Studio Electric',
          surface: 'glossy',
          flaws: ['pinholed'],
          notes: 'A few pinholes on the inside of the bowl.',
          photos: []
        },
        11
      )
    ];

const mixes: Mix[] = empty
  ? []
  : [
      revision(
        {
          sheet: null,
          sheetNumber: null,
          recipe: clear.recordId,
          recipeNumber: clear.number,
          name: clear.content.name,
          mixedOn: '2026-12-10',
          size: '2000',
          unit: 'g',
          water: '1500',
          notes: '2 kg test bucket; SG 1.46.'
        },
        3
      )
    ];

const sheets: BatchSheet[] =
  team && !empty
    ? [revision({ ...clear.content, recipe: clear.recordId, recipeNumber: clear.number }, 2)]
    : [];

const limits: Revision<LimitsContent>[] = [];

const people: Person[] = team
  ? [
      { id: 'me', name: 'Aaron', admin: true, mustSetPassword: false },
      { id: 'p2', name: 'Morgan', admin: false, mustSetPassword: false },
      { id: 'p3', name: 'Sam', admin: false, mustSetPassword: false }
    ]
  : [];

const everything = ['recipe', 'material', 'batch', 'firing', 'mix', 'limits', 'prices'] as const;
const access: Access = team
  ? {
      team: true,
      me: people[0],
      collections: [
        { id: 'studio', name: 'Studio', owner: null, role: 'admin', changes: [...everything], export: true, print: true, chemistry: true, manage: true },
        { id: 'research', name: 'Research', owner: null, role: 'admin', changes: [...everything], export: true, print: true, chemistry: true, manage: true }
      ]
    }
  : {
      team: false,
      me: { id: 'me', name: '', admin: false, mustSetPassword: false },
      collections: [{ id: 'studio', name: '', owner: null, role: 'admin', changes: [...everything], export: true, print: true, chemistry: true, manage: true }]
    };

const settings: Settings = { autoLock: true, autoLockMinutes: 15, backupReminderDays: 30, phoneBackups: true };
const status: VaultStatus = {
  exists: screen !== 'setup',
  unlocked: screen === 'open',
  version: '0.2.0',
  updatesConfigured: params.get('update') === '1',
  platform,
  people
};

const byKind: Record<string, unknown[]> = {
  recipe: recipes,
  material: materials,
  firing: firings,
  mix: mixes,
  batch: sheets,
  limits,
  prices: []
};

let saved = 0;
mockIPC(
  (cmd, args) => {
    const a = (args ?? {}) as Record<string, unknown>;
    switch (cmd) {
      case 'vault_status':
        return status;
      case 'unlock':
        status.unlocked = true;
        return null;
      case 'lock':
        status.unlocked = false;
        return null;
      case 'my_access':
        return access;
      case 'team':
        return {
          people,
          grants: people.flatMap((p) =>
            access.collections.map((c) => ({ person: p.id, collection: c.id, role: p.admin ? 'admin' : 'chemist' }))
          )
        };
      case 'list_records':
        return byKind[a.kind as string] ?? [];
      case 'deleted_records':
        return [];
      case 'record_history': {
        const head = [...recipes, ...materials].find((r) => r.recordId === a.recordId);
        return head ? Array.from({ length: head.number }, (_, i) => ({ ...head, number: head.number - i, revisionId: `${head.revisionId}-${i}`, savedAt: head.savedAt - i * 3 * DAY })) : [];
      }
      case 'save_record': {
        saved += 1;
        return { recordId: `saved-${saved}`, revisionId: `saved-revision-${saved}`, number: 1, savedAt: Date.now(), content: a.content };
      }
      case 'get_settings':
        return settings;
      case 'get_preferences':
        return { checkForUpdates: true };
      case 'check_for_update':
        return params.get('update') === '1' ? { version: '0.3.0', notes: '', date: null } : null;
      case 'last_backup':
        return params.get('backup') === 'due' ? { at: now - 45 * DAY, fileName: 'recipes.gvbackup' } : { at: now - 2 * DAY, fileName: 'recipes.gvbackup' };
      case 'get_draft':
        return null;
      case 'network_status':
        return {
          replica: params.get('replica') === '1',
          hostHere: false,
          hostAddress: null,
          canHost: true,
          defaultPort: 47917,
          device: null,
          hostMovedHere: false,
          hostRetired: false
        };
      case 'sync_status':
        return {
          replica: params.get('replica') === '1',
          syncing: false,
          lastSynced: now - 4 * 60 * 1000,
          error: null,
          watching: true,
          waiting: 0,
          refused: 0,
          photosWaiting: 0
        };
      case 'prepare_join':
        return { fingerprint: 'K7QF-2M9X-PL4D', suggestedName: 'Studio laptop' };
      case 'discover_hosts':
        return [{ name: 'Studio Mac', address: '192.168.1.20:47917' }];
      case 'host_backups':
        return [];
      case 'offline_policy':
        return { nagDays: 14, limitDays: null, byRole: [] };
      case 'checkouts':
        return [];
      case 'custom_roles':
        return [];
      case 'set_aside_vaults':
        return [];
      case 'offline_status':
        return null;
      case 'phone_backup_status':
        return null;
      case 'phone_backups':
        return [];
      case 'photos_on_demand':
        return false;
      case 'devices':
        return [];
      case 'audit_log':
        return { entries: [], verified: true, problem: null };
      default:
        return null;
    }
  },
  { shouldMockEvents: true }
);

// As ui/main.tsx does; &palette= and &density= try one without opening Settings.
const appearance = loadAppearance();
applyAppearance({
  ...appearance,
  ...(params.get('palette') ? { palette: params.get('palette') as typeof appearance.palette } : {}),
  ...(params.get('density') ? { density: params.get('density') as typeof appearance.density } : {})
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
