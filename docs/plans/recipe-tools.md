# Plan: Glazecalc's recipe tools in the vault

Proposed 2026-12-14, awaiting Aaron's answers to [section 6](#6-open-questions-for-aaron). The
decisions it would record are [ADR 41](../adr/0041-recipe-tools-from-the-core.md).

## 1. Why

`@glazecalc/core` ([ADR 2](../adr/0002-chemistry-copy.md)) holds the recipe tools Glazecalc's
recipe page offers, written, tested and worded in `@glazecalc/catalog`. The vault uses its
arithmetic (unity formulas, bodies, `fitAmounts`, `selectMaterials`) but none of these:

| Tool | Core | Glazecalc | In the vault now |
| --- | --- | --- | --- |
| Materials no longer made, swapped for what replaces them, amounts worked out again with the fewest changes, and a choice asked when an oxide comes out short | `modernMaterials`, `planSuggestion`, `suggestAmounts` (`recipe/swaps.ts`, `recipe/suggest.ts`) | ADR 10, ADR 12, "Try modern materials", "Suggest amounts" | Nothing: a discontinued material is just a name |
| A recipe made again from only the materials on hand | `matchFromShelf` (`recipe/shelf.ts`) | ADR 12, "Match with what I have" | Fit can bring materials in, but always keeps the recipe's own |
| Lead and barium named, and lead replaced on a lead-free frit | `recipeHasLead`, `leadIn`, `bariumIn`, `leadFreeBases`, `replaceLead` (`recipe/lead.ts`) | ADR 11, "Contains lead", "Replace lead" | Nothing |
| The chemistry checked against the cone the recipe states | `coneFit` (`recipe/cone-fit.ts`) | ADR 21, ADR 22 | Nothing: a cone 08 glaze typed as cone 8 goes unnoticed |
| A recipe from a typed formula or analysis, from nothing | `solveTarget` (`recipe/solve.ts`) | ADR 26, "Target & Solve" | Mostly there: Fit takes a typed or limit-set target and Choose picks materials, but only for a recipe that exists |

The vault's customers are the people these tools were made for, only with more recipes at stake.
37 of the catalog's 184 standard materials are not current, among them materials in many
working recipes: Custer Spar and G-200 Feldspar are discontinued, EPK Kaolin and Gerstley Borate
scarce. A works that has kept its recipes for years has old lead and barium glazes, recipes
copied with the wrong cone, and every few months a new lot or a new supplier whose analysis
differs from the last.

## 2. What is different in a vault

Glazecalc's tools work on the one recipe open in the page. In the vault they also need to:

- **Work across the vault.** "Which of our recipes use a material that is no longer made?" and
  "Custer is gone: what do our 40 recipes with it become?" are the questions a works asks. One
  recipe at a time is the first step, not the whole job.
- **Treat the person's own materials as first class.** A swap can be to one of the vault's own
  materials, not only to a catalog substitute, and the same arithmetic serves a new lot: the old
  lot's material swapped for the new lot's, amounts worked out to bring the unity formula back.
  The core decides swaps from a lookup (`find`) and the record's `status` and `substitutes`; a
  lookup that reports the chosen material as replaced by the chosen substitute gives this with
  no change to the core.
- **Keep revisions.** Nothing changes until it is saved, as with Fit ([ADR 15](../adr/0015-chemistry-tools.md)):
  a result goes into the editor as unsaved changes, or is saved as a new recipe. Across the vault,
  each recipe changed is saved as a new revision of that recipe, which the history and the audit
  log already show ([ADR 19](../adr/0019-signatures-and-audit-log.md)).
- **Respect roles** ([ADR 4](../adr/0004-roles-and-collections.md)). The tools need chemistry
  ("read chemistry" on the collection), and saving needs the right to change recipes there. A
  vault-wide list shows only the recipes the person may read with chemistry; a batch operator
  never sees any of it.
- **Keep batch sheets honest.** A sheet is made from one revision of a recipe and keeps its codes
  ([ADR 12](../adr/0012-teams-on-one-computer.md)). Today nothing says when the recipe has moved
  on. Once a swap can change many recipes at once, a sheet made from an older revision needs to
  say so to whoever manages sheets, who makes it again; sheets are never changed by a swap.
- **Buy locally.** The catalog's substitutes are regional: Custer Spar's are G-200 EU and Mahavir
  in the US, Valentine Clays' potash feldspar in the UK, Imerys' ICE 10 in the EU. The vault has no
  region yet; it needs one, set once.
- **Stay off the page's thread.** `suggestAmounts` and `matchFromShelf` choose materials as Choose
  does, which can take seconds, so they run in the worker Choose already uses
  (`ui/chooseWorker.ts`), on a meter, one recipe at a time with progress across the vault.

## 3. Stages

Sizes as in the phase 2 plan: S under 500 lines changed, M 500 to 1,500, L 1,500 to 3,000.

| # | Stage | Contents | Useful on its own | Size |
| --- | --- | --- | --- | --- |
| 1 | **What needs looking at** | On a recipe: a note on each line whose material is discontinued, scarce or historical, with the year and what replaces it (`modernMaterials`' swaps, like for like or not); "Contains lead" and "Contains barium" under the unity formula, with Glazecalc's words; a cone note when the chemistry looks like another firing than the recipe's cone (`coneFit`, glazes only, read from the cone field with the catalog's firing reader, always "a guide, not a test"). Across the vault: a **Needs a look** filter in the recipe list for recipes with any of these. On a batch sheet: **Made from revision 3; the recipe is at revision 5**, for those who manage sheets. | Every recipe at risk is found, before anything is changed. | M |
| 2 | **Swapping in one recipe** | A **Swap materials** panel beside Fit: the swaps the catalog gives (choosing among a material's substitutes, the region's first), or any material swapped for any other, the person's own included; **Suggest amounts** (`planSuggestion`, then `suggestAmounts` in the worker) asks first about each oxide that comes out short, offering up to three materials, and shows the result as Compare does, with the core's report (what each material does), cautions (limits newly crossed, small amounts) and the list of changes. Into the editor or saved as a new recipe, as Fit's results are. | Custer is gone: this recipe works again. | M |
| 3 | **Swapping across the vault** | From a material (Materials, or a catalog material by name): **Recipes that use it**, each with its suggested amounts worked out in turn; the person goes through them, answers any shortfall question, and saves each as a new revision, or saves at once all those that asked nothing. A summary at the end names the recipes changed and the batch sheets now behind. The same flow for a new lot: swap the old lot's material for the new one. | A discontinued material or a new lot handled for the whole works in one sitting. | M |
| 4 | **Match with what I have** | A list of what is on hand (question 5) and `matchFromShelf` on a recipe: made again from only those materials, as few as come near, raw clay held as Glazecalc holds it. Shown and kept as stage 2's results are. | Recipes from another works, or a book, made with the shop's own materials. | M |
| 5 | **Replacing lead** | Glazecalc's flow: choose one of the region's lead-free frits (`leadFreeBases`), then rebuild the glaze to the lead-free formula for its firing or keep its colour on the frit's 85:15 base with kaolin (`replaceLead`); the result shown and kept as stage 2's. | Old lead glazes made safe to use. | M |
| 6 | **A recipe from a formula** | **New recipe from a formula** in the recipe list: a typed unity formula or oxide analysis and the materials to use, `solveTarget` choosing amounts, saved as a new recipe. Fit keeps doing the same for a recipe that exists. | Formulas from papers and other software made into recipes. | S |

Each stage adds to `docs/user` (the chemistry tools guide, and the batch sheets guide for stage 1)
and to the end-to-end scenarios where a flow is new: stage 1's note and filter, stage 3's
swap across two recipes.

## 4. Risks

- **Identity of the person's own materials.** The core matches materials by `idOf`, which the
  vault's `traitsOf` reader supports for Fit and Choose; swaps and the report must treat a vault
  material and a catalog one of the same name as the vault does today (the person's own first).
- **The catalog's substitutes change.** A substitute list is the catalog's view at its version;
  advancing the submodule can change what is suggested. Suggestions are never saved without the
  person, so nothing changes behind them.
- **Many recipes at once.** Forty suggestions take a while; the worker reports progress and can be
  stopped, and anything saved stays saved.
- **Teams on a host.** A swap across the vault saves many revisions, which sync as any edits do;
  someone else changing one of the recipes meanwhile makes a fork, which the vault already
  resolves ([ADR 17](../adr/0017-key-epochs-change-log.md)).

## 5. What it does not do

- Change a recipe without the person seeing the result first.
- Change batch sheets: their codes and layout are a person's job.
- Say a glaze is safe. The lead and barium notes, like Glazecalc's, say only a leach test of the
  fired piece can tell; the cone note says it is a guide.

## 6. Open questions for Aaron

Each has a recommended default, which ADR 41 records until Aaron answers.

1. **Which stages, and in what order.** *Default: 1, 2 and 3 now, in that order; 4 to 6 when a
   customer asks.* Stage 1 is the cheapest and shows the size of the problem in a real vault.
2. **Where the vault buys materials** (the region for substitutes and frits). *Default: one
   setting for the vault, "Where you buy materials", in Settings (an admin's in a team), blank
   until set; blank means no regional preference. The person's own materials are always offered
   first.*
3. **What a swap writes in the recipe.** *Default: the list of changes (the core's `changes`:
   which material replaced which, and which amounts moved) is added to the end of the recipe's
   notes with the date, in the editor, where the person can edit it before saving.* The
   alternative is nothing in the recipe, the revision history alone saying what changed.
4. **Saving across the vault.** *Default: one by one, with "Save all that asked nothing" for the
   rest, never without a click.* The alternative, saving everything in one step, is faster for a
   large works but saves results nobody looked at.
5. **The list of what is on hand** (stage 4). *Default: a record of a new kind, kept per
   collection like price lists and shared the same way (schema change).* The alternatives: the
   price list's materials as the list (no new kind, but a price is not stock), or a list kept on
   each computer.
6. **Lead.** *Default: the lead and barium notes in stage 1, as safety; replacing lead (stage 5)
   only if a customer has lead glazes to replace.*
7. **The cone note.** *Default: glazes only, one line under the unity formula, as Glazecalc words
   it, with "a guide, not a test".* `coneFit` judges only glazes and skips lead, lithium, zinc and
   ash glazes, saying why.

## 7. ADRs to write or change

- **New 41.** [Recipe tools from the core](../adr/0041-recipe-tools-from-the-core.md): what is
  used from `@glazecalc/core`, swaps across the vault, the region setting, what a swap writes,
  batch sheets behind their recipe.
- **Change 15** (chemistry tools): point to 41 for swaps, matching and lead.
- **Change 12** (teams): a batch sheet says when its recipe has a newer revision.
- **docs/follow-ups.md:** stages left for later, once Aaron chooses.

### Critical files

- `ui/chemistry.ts`, `ui/chemistryHost.ts` (the library and the core's host), `ui/choose.ts` and
  `ui/chooseWorker.ts` (the worker), `ui/fit.ts` and `ui/screens/Fit.tsx` (the pattern for a panel
  whose result goes into the editor)
- `ui/screens/AnalysisPanel.tsx` (the notes under the formula), `ui/screens/RecipeEditor.tsx`
  (line notes), `ui/screens/Recipes.tsx` (the filter), `ui/screens/Materials.tsx` (recipes that
  use a material), `ui/screens/BatchSheets.tsx` (behind its recipe)
- `lib/core/recipe/{swaps,suggest,shelf,lead,cone-fit,solve}.ts`, `lib/catalog/firing-text.ts`,
  `lib/catalog/english.ts`
- For question 5 only: `crates/core` (a new kind and the schema), `ui/api.ts`
