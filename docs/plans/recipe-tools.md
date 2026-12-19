# Plan: Glazecalc's recipe tools in the vault

Proposed 2026-12-14; Aaron answered [section 6](#6-aarons-answers) on 2026-12-16: all six stages.
The decisions are [ADR 41](../adr/0041-recipe-tools-from-the-core.md). Stage 1 built 2026-12-16,
and Aaron answered the questions it raised for it and stages 2 to 4 the same day; stages 2 and 3
built the same day, stage 4 on 2026-12-17, stage 5 on 2026-12-18 and stage 6 on 2026-12-19.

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
  log already show ([ADR 19](../adr/0019-signatures-and-audit-log.md)). That is the record of a
  swap: nothing is written in the recipe's notes, and **Compare with the newest** shows what
  changed.
- **Respect roles** ([ADR 4](../adr/0004-roles-and-collections.md)). The tools need chemistry
  ("read chemistry" on the collection), and saving needs the right to change recipes there. A
  vault-wide list shows only the recipes the person may read with chemistry; a batch operator
  never sees any of it.
- **Keep batch sheets honest.** A sheet is made from one revision of a recipe and keeps its codes
  ([ADR 12](../adr/0012-teams-on-one-computer.md)). The recipe says when its sheet is behind, but
  the sheets list does not. Once a swap can change many recipes at once, a sheet made from an
  older revision needs to say so there too, to whoever manages sheets, who makes it again; sheets
  are never changed by a swap. And a
  batch operator sees only codes, so a sheet from a recipe with lead or barium needs to say so
  itself, for the person weighing out the powder.
- **Buy locally.** The catalog's substitutes are regional: Custer Spar's are G-200 EU and Mahavir
  in the US, Valentine Clays' potash feldspar in the UK, Imerys' ICE 10 in the EU. The vault keeps
  no region: the core is called with none, which offers every region's, and each substitute and
  frit is labelled with where it is sold, for the person to choose.
- **Stay off the page's thread.** `suggestAmounts` and `matchFromShelf` choose materials as Choose
  does, which can take seconds, so they run in the worker Choose already uses
  (`ui/chooseWorker.ts`), on a meter, one recipe at a time with progress across the vault.

## 3. Stages

Sizes as in the phase 2 plan: S under 500 lines changed, M 500 to 1,500, L 1,500 to 3,000.

| # | Stage | Contents | Useful on its own | Size |
| --- | --- | --- | --- | --- |
| 1 | **What needs looking at** | On a recipe: a note on each line whose material is discontinued, scarce or historical, with the year and every current substitute its record names, with where each is sold, like for like or not (`likeForLike`); "Contains lead" and "Contains barium" under the unity formula, with Glazecalc's words; a cone note when the chemistry looks like another firing than the recipe's cone (`coneFit`, glazes only, read from the cone field with the catalog's firing reader, always "a guide, not a test"). Across the vault: a **Needs a look** filter in the recipe list for recipes with any of these, a material hard to get counting as much as one no longer made, and each saying why under its name in the list (lead and barium first, then the cone, then old materials by name). On a batch sheet: **Made from revision 3; the recipe is at revision 5**, for those who manage sheets; and "Contains lead" or "Contains barium" for whoever weighs it out, without naming the line, worked out from the revision when the sheet is made or saved and kept in the sheet (sheets made before say it once saved again, and the sheets list says which those are to whoever manages sheets). | Every recipe at risk is found, before anything is changed. | M |
| 2 | **Swapping in one recipe** | A **Swap materials** panel beside Fit: the swaps the catalog gives (choosing among a material's substitutes, each labelled with where it is sold), or any material swapped for any other, the person's own included; **Suggest amounts** (`planSuggestion`, then `suggestAmounts` in the worker) asks first about each oxide that comes out short, offering up to three materials, and shows the result as Compare does, with the core's report (what each material does), cautions (limits newly crossed, small amounts) and the list of changes. Lead is never suggested, except that a raw lead material (Litharge, Red Lead, White Lead) is offered the lead frit its record names, marked as still having lead, with Replace lead beside it. Bodies, slips and engobes get the same, with a caution that the chemistry says nothing of how the body throws, shrinks or casts. Into the editor or saved as a new recipe, as Fit's results are. | Custer is gone: this recipe works again. | M |
| 3 | **Swapping across the vault** | From a material (Materials, or a catalog material by name): **Recipes that use it**, each with its suggested amounts worked out in turn; the person answers any shortfall question (a recipe whose question is left unanswered is left out), may look at any result, and saves them all in one step, each as a new revision of its recipe. A summary at the end names the recipes changed, to test fire, those left out, and the batch sheets now behind. A recipe with a logged firing whose materials have changed since says **Not fired since its materials changed** until a firing of its new revision is logged, a reason in **Needs a look**. The same flow for a new lot: swap the old lot's material for the new one. | A discontinued material or a new lot handled for the whole works in one sitting. | M |
| 4 | **Match with what I have** | **On hand**, a record of a new kind kept per collection and shared as price lists are (a schema change), holding which materials are on hand, not how much, and `matchFromShelf` on a recipe: made again from only those materials, as few as come near, raw clay held as Glazecalc holds it. Shown and kept as stage 2's results are. | Recipes from another works, or a book, made with the shop's own materials. | M |
| 5 | **Replacing lead** | Glazecalc's flow: choose one of the lead-free frits (`leadFreeBases`), each labelled with where it is sold, then rebuild the glaze to the lead-free formula for its firing or keep its colour on the frit's 85:15 base with kaolin (`replaceLead`); the result shown and kept as stage 2's. | Old lead glazes made safe to use. | M |
| 6 | **A recipe from a formula** | **New recipe from a formula** in the recipe list: a typed unity formula or oxide analysis and the materials to use, `solveTarget` choosing amounts, saved as a new recipe. Fit keeps doing the same for a recipe that exists. | Formulas from papers and other software made into recipes. | S |

Each stage adds to `docs/user` (the chemistry tools guide, and the batch sheets guide for stage 1)
and to the end-to-end scenarios where a flow is new: stage 1's note and filter, stage 3's
swap across two recipes.

## 4. Risks

- **Identity of the person's own materials.** The core matches materials by `idOf`, which the
  vault's `traitsOf` reader supports for Fit and Choose; swaps and the report must treat a vault
  material and a catalog one of the same name as the vault does today (the person's own first).
- **The catalog's substitutes change.** A substitute list is the catalog's view at its version;
  advancing the submodule can change what is suggested. Suggestions are never saved without a
  person's click, so nothing changes behind them.
- **Many recipes at once.** Forty suggestions take a while; the worker reports progress and can be
  stopped, and anything saved stays saved.
- **Saved without a look.** A swap across the vault saves in one step, so a result nobody opened
  can be wrong in a way the report and cautions did not show. The revision before the swap is
  kept, **Compare with the newest** shows what moved, and the summary names every recipe changed,
  so a glaze that fires badly can be found and put back.
- **Every region's materials.** With no region, the substitutes, frits and shortfall choices
  include materials not sold where the works buys. Each is labelled with where it is sold, and a
  suggestion brings in only materials the person chose when asked.
- **Sheets made before stage 1.** A batch sheet says "Contains lead" only once it is made or saved
  again, so the sheets list names, to whoever manages sheets, those from a recipe with lead or
  barium that do not say so yet.
- **Lead in a suggestion.** A raw lead material swapped for a lead frit keeps lead in the glaze. The
  frit is far safer to weigh out than the raw oxide, the swap says it still has lead, and Replace
  lead is offered beside it; nothing else suggests lead.
- **Bodies.** Suggest amounts brings back a body's oxides, not its plasticity, shrinkage or casting;
  a caution says so, and only a test tells.
- **Teams on a host.** A swap across the vault saves many revisions, which sync as any edits do;
  someone else changing one of the recipes meanwhile makes a fork, which the vault already
  resolves ([ADR 17](../adr/0017-key-epochs-change-log.md)).

## 5. What it does not do

- Change a recipe without a person's click: one click across the vault, with every result there to
  look at first.
- Write a swap into a recipe's notes: the revision history is its record.
- Change batch sheets: their codes and layout are a person's job.
- Say a glaze is safe. The lead and barium notes, like Glazecalc's, say only a leach test of the
  fired piece can tell; the cone note says it is a guide.

## 6. Aaron's answers

Asked with a recommended default for each; answered 2026-12-16.

1. **Which stages.** *All six*, in order (default was 1 to 3, the rest when a customer asks).
2. **Where the vault buys materials.** *No region setting:* every substitute and frit labelled
   with where it is sold, the person choosing (default was one setting for the vault).
3. **What a swap writes in the recipe.** *Nothing:* the revision history is the record (default
   was the dated list of changes at the end of the notes).
4. **Saving across the vault.** *All in one step,* once any shortfall questions are answered
   (default was one by one, with "Save all that asked nothing").
5. **The list of what is on hand.** *A record of a new kind, kept per collection like price lists
   and shared the same way,* a schema change (the default).
6. **Lead and barium on batch sheets.** *Yes:* a sheet from a recipe with lead or barium says so for
   whoever weighs it out, without naming the line (the default). This replaced the question of
   whether to replace lead at all, settled by question 1.
7. **The cone note.** *Glazes only, one line under the unity formula, as Glazecalc words it, with
   "a guide, not a test",* counted in **Needs a look** (the default). `coneFit` judges only glazes
   and skips lead, lithium, zinc and ash glazes, saying why.

Asked once stage 1 was built, also on 2026-12-16:

8. **Materials hard to get.** *They count in **Needs a look**,* as built: EPK Kaolin is now often
   not to be had, though it flags most US recipes.
9. **Why a recipe needs a look.** *Said on each entry in the list,* under its name (default was a
   menu in the filter to choose a reason).
10. **Lead frits in place of raw lead.** *Offered, labelled as still having lead,* with Replace lead
    beside them (the default).
11. **Swaps in bodies.** *The full flow, Suggest amounts included, with a caution* (default was one
    for one only).
12. **Not fired since.** *Said on the recipe and counted in **Needs a look**,* once a recipe with a
    logged firing changes its materials, until the new revision is fired (the default).
13. **What On hand holds.** *Which materials, not how much* (the default).

Asked while building stage 4, on 2026-12-17:

14. **Older apps and the new kind.** A build from before stage 4 cannot read an On hand list, or a
    role that names one, in a sync, and the phones in the stores are such builds. Asked whether the
    right to change On hand should ride on Prices to spare them, Aaron answered that nobody uses
    the app yet, so there is no one to break: On hand has its own tick in the role editor, as the
    plan had it, and the sync protocol stays at version 1. After release, a new kind follows ADR 30.

Asked while building stage 5, on 2026-12-18:

15. **Where a lead rebuild buys.** Rebuilding a lead glaze brings in up to four materials the core
    chooses, and with no region (answer 2) a test glaze came back with a US frit, a UK-only calcium
    borate frit and an EU-only frit. *Asked in the view:* **Materials sold in**, Anywhere to start or
    one of the catalog's markets, for that rebuild only and not kept (the default; the others were
    remembering it on each computer, or labels only).

Asked while building stage 6, on 2026-12-19:

16. **What a recipe from a formula is made from.** Glazecalc's Solve uses the materials on hand and
    any added. The core can choose from every material in a fraction of a second, but with no market
    a test formula came back with a UK-only frit, a US frit and pearl ash. *The materials on hand, or
    every material,* with **Materials sold in** asked for every material as for lead's rebuild (the
    default; the others were on hand and added only, or every material only).
17. **What its notes say.** *The formula it was made from and how near it came,* as Glazecalc's
    notes do (the default; the other was nothing), since a new recipe has no earlier revision to keep
    the formula.

## 7. ADRs to write or change

- **New 41.** [Recipe tools from the core](../adr/0041-recipe-tools-from-the-core.md): what is
  used from `@glazecalc/core`, swaps across the vault in one step, no region setting, the history
  as a swap's record, the on-hand record, batch sheets behind their recipe and carrying lead and
  barium.
- **Change 15** (chemistry tools): point to 41 for swaps, matching, lead and solving.
- **Change 12** (teams): a batch sheet says when its recipe has a newer revision, and whether it
  has lead or barium.
- **Change 4** (roles) with stage 4: the on-hand record as a kind a role may change. Done.

### Critical files

- `ui/chemistry.ts`, `ui/chemistryHost.ts` (the library and the core's host), `ui/choose.ts` and
  `ui/chooseWorker.ts` (the worker), `ui/fit.ts` and `ui/screens/Fit.tsx` (the pattern for a panel
  whose result goes into the editor)
- `ui/screens/AnalysisPanel.tsx` (the notes under the formula), `ui/screens/RecipeEditor.tsx`
  (line notes), `ui/screens/Recipes.tsx` (the filter), `ui/screens/Materials.tsx` (recipes that
  use a material), `ui/screens/BatchSheets.tsx` (behind its recipe, lead and barium)
- `lib/core/recipe/{swaps,suggest,shelf,lead,cone-fit,solve}.ts`, `lib/catalog/firing-text.ts`,
  `lib/catalog/english.ts`
- Stage 4: `crates/core` (a new kind and the schema), `ui/api.ts`, `ui/screens/Prices.tsx` (the
  pattern for a list kept per collection)
