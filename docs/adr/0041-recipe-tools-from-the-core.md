# 41. Recipe tools from the core: what needs a look, swaps across the vault, and matching

Proposed, 2026-12-14, with [the recipe tools plan](../plans/recipe-tools.md). Its decisions are
the plan's defaults until Aaron answers the plan's questions. Adds to
[ADR 15](0015-chemistry-tools.md) and [ADR 12](0012-teams-on-one-computer.md).

## Context

`@glazecalc/core` ([ADR 2](0002-chemistry-copy.md)) carries Glazecalc's recipe tools, worded in
`@glazecalc/catalog`: swapping materials that are no longer made and working the amounts out
again with the fewest changes (Glazecalc's ADRs 10 and 12), matching a recipe from the materials
on hand (12), replacing lead (11), checking the chemistry against the stated cone (21, 22) and
solving for a typed target (26). The vault uses the core's arithmetic for unity formulas, bodies,
Fit and Choose, and none of these.

A vault holds a works' recipes, so the questions are the vault's: which recipes use a material
the catalog lists as discontinued, scarce or historical (37 of its 184 materials, Custer Spar,
G-200 Feldspar, EPK Kaolin and Gerstley Borate among them), what each becomes with what replaces
it, the same when a new lot's analysis differs, and which old recipes have lead or barium or the
wrong cone. Glazecalc answers them for one recipe on a page.

## Decision

- **The core's tools, not copies.** Swaps (`modernMaterials`, `planSuggestion`,
  `suggestAmounts`), matching (`matchFromShelf`), lead (`recipeHasLead`, `leadIn`, `bariumIn`,
  `leadFreeBases`, `replaceLead`), the cone check (`coneFit`) and solving (`solveTarget`) are
  called with the vault's host (`ui/chemistryHost.ts`) and worded with the catalog's English, so a
  recipe gets the same answer here as in Glazecalc.
- **What needs a look is shown first.** A recipe line whose material is not current says so, with
  the year and what replaces it; the formula panel says "Contains lead" or "Contains barium" as
  Glazecalc does, and when a glaze's chemistry looks like another firing than its cone field
  (read with the catalog's firing reader), says that, as a guide and not a test. The recipe list
  has a **Needs a look** filter for recipes with any of these.
- **Any material can be swapped for any other.** Besides the catalog's substitutes, a person can
  swap one material for another of their choosing, their own materials included, which also
  serves a new lot. The vault's lookup reports the chosen material as replaced by the chosen one,
  so the core's swaps and suggested amounts work unchanged.
- **Across the vault, one recipe at a time.** From a material: the recipes that use it, among
  those the person may read with chemistry, each with its suggested amounts worked out in the
  worker Choose uses; any oxide that comes out short is asked about, recipe by recipe. Each
  recipe changed is saved as a new revision of it, one by one or all those that asked nothing
  at once, never without a click. Nothing is saved without being shown.
- **What a swap writes:** the core's list of changes, dated, at the end of the recipe's notes,
  in the editor before saving, where it can be edited.
- **Where the vault buys materials:** one setting for the vault, in Settings (an admin's in a
  team), choosing among the catalog's regions; blank means no regional preference. The person's
  own materials are offered before the catalog's.
- **Batch sheets say when their recipe has moved on** (adds to ADR 12): a sheet made from an
  older revision says which, and which the recipe is at now, to those who may change sheets. A
  swap never changes a sheet; the summary after a swap across the vault names the sheets left
  behind.
- **Roles:** every tool needs "read chemistry" on the recipe's collection, and saving needs the
  right to change recipes there, as Fit does.
- **Later, when asked:** matching from what is on hand, kept as a record of a new kind per
  collection like price lists; replacing lead; a new recipe from a typed formula or analysis.

## Consequences

- A works can find every recipe at risk before anything changes, and a discontinued material or
  a new lot costs a sitting, not a recipe at a time.
- Suggestions follow the catalog's substitutes at its version; advancing the submodule can change
  what is suggested next time, never what was saved.
- A swap across the vault saves many revisions at once; on a host they sync like any edits, and
  a recipe changed elsewhere meanwhile forks as ADR 17 has it.
- The lead, barium and cone notes are not safety tests, and say so.
