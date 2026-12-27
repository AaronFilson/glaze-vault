# 41. Recipe tools from the core: what needs a look, swaps across the vault, and matching

Proposed, 2026-12-14, with [the recipe tools plan](../plans/recipe-tools.md); its decisions as
Aaron answered the plan's questions on 2026-12-16, and those stage 1 raised the same day. Adds to
[ADR 15](0015-chemistry-tools.md), [ADR 12](0012-teams-on-one-computer.md) and
[ADR 4](0004-roles-and-collections.md). Stage 1, what needs a look, stage 2, swapping in one recipe,
and stage 3, swapping across the vault, built 2026-12-16; stage 4, matching with what is on hand,
2026-12-17; stage 5, replacing lead, 2026-12-18; stage 6, a recipe from a formula, 2026-12-19.
Reviewed as a whole on 2026-12-20, with what that changed under [The review](#the-review-2026-12-20).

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

- **All six of the plan's stages**, in its order: what needs a look, swapping in one recipe,
  swapping across the vault, matching from what is on hand, replacing lead, and a recipe from a
  formula. Each its own pull request.
- **The core's tools, not copies.** Swaps (`modernMaterials`, `planSuggestion`,
  `suggestAmounts`), matching (`matchFromShelf`), lead (`recipeHasLead`, `leadIn`, `bariumIn`,
  `leadFreeBases`, `replaceLead`), the cone check (`coneFit`) and solving (`solveTarget`) are
  called with the vault's host (`ui/chemistryHost.ts`) and worded with the catalog's English, so a
  recipe gets the same answer here as in Glazecalc.
- **What needs a look is shown first.** Under a recipe's lines, each material the catalog lists
  as discontinued, scarce or historical says so, with the year, and every current substitute its
  record names, with where it is sold and whether it is like for like (the core's `likeForLike`);
  a person's own material of that name is theirs, and nothing is said of it. The formula panel
  says "Contains lead" (a material with lead, with an amount, additions included) or "Contains
  barium" (a glaze past 0.10 BaO, the core's `bariumIn`) in Glazecalc's words. When a glaze's
  chemistry looks like another firing than its cone field (read as `cone` and the field with the
  catalog's `readFiring`; the atmosphere's salt or soda, wood or raku as the firing's process),
  one line under the unity formula says so, "A guide, not a test", with the figures and what to
  expect under **Why**; a range that leans to one end says so too. `coneFit` judges glazes only,
  and a quieter line says why it skips lead, lithium, zinc, ash and process glazes. The recipe
  list has a **Needs a look** filter: an old material, lead, barium, or chemistry that looks
  cooler or hotter than the cone. A material hard to get counts as much as one no longer made.
  Each recipe that needs a look says why under its name in the list, lead and barium first, so
  they stand out among recipes flagged for a scarce kaolin; the reasons are read out with the
  name. The notes print under the recipe's formula. The core's message
  codes are put in English in the vault (`ui/recipeNotes.ts`), as Glazecalc words them; the
  catalog's English covers the chemistry's warnings, not the recipe tools'.
- **Batch sheets carry lead and barium** (adds to ADR 12). A sheet made from a revision with a
  lead material, or a material at least 1% barium oxide, with an amount, says "Contains lead" or
  "Contains barium" for whoever weighs it out, with how to handle the powder (a respirator and
  gloves, clean up wet, no eating, drinking or smoking there), on screen and on paper, without
  naming the line. It is about the powders, so it holds for a body as for a glaze, and a trace of
  barium in a feldspar's analysis does not count. The app works it out from the revision when
  the sheet is made or saved and keeps it in the sheet, since a batch operator cannot open the
  recipe. It says no more about the recipe than that. A sheet saved before has none; whoever may
  change sheets sees it marked in the list until it is saved again.
- **No region setting.** Every substitute and lead-free frit offered is labelled with where the
  catalog says it is sold, and the person chooses; the core is called with no region, so it
  offers every region's. The person's own materials are offered before the catalog's. Replacing
  lead, and a recipe from every material, ask instead, each time (below), as they bring in
  materials the person does not pick one by one.
- **Lead is suggested only in place of raw lead.** Suggestions and shortfall choices never bring
  in a material with lead, as Fit and Choose never do, except that a raw lead material (Litharge,
  Red Lead, White Lead) is offered the lead frit its record names, which is far safer to weigh
  out. That swap says it still has lead, and Replace lead is offered beside it.
- **Bodies are swapped as glazes are.** Clay bodies, slips, engobes and casting slips get the same
  swaps and suggested amounts, with a caution that the chemistry says nothing of how the body
  throws, shrinks or casts.
- **Any material can be swapped for any other.** Besides the catalog's substitutes, a person can
  swap one material for another of their choosing, their own materials included, which also
  serves a new lot. The vault's lookup reports the chosen material as replaced by the chosen one,
  so the core's swaps and suggested amounts work unchanged.
- **Swapping in one recipe** (stage 2) is a view of its own, as Fit is, opened beside Fit or from
  the note on old materials. Each line starts as the core would choose with no region: an old
  material's first current substitute, the rest kept. **Swap gram for gram** is the core's
  `modernMaterials`; **Suggest amounts** is `planSuggestion` then `suggestAmounts`, both in the
  worker Choose uses (`ui/swapRun.ts`, `ui/work.ts`), on the recipe's base lines: additions, and
  materials with nothing once fired, are swapped by name at their own amount. The materials offered
  for a short oxide are those Fit may choose from (none with lead), labelled with where each is
  sold, best first, the first chosen to start with. The result shows the core's report (what each
  material does, what could help, caps it held), its cautions in Glazecalc's English
  (`ui/recipeWords.ts`) and what changed; for a body only the cautions that hold for a body
  (expansion, small amounts), with a caution of its own. A line with lead offers **Replace the lead
  instead…** (stage 5) beside its swap. A mineral as a
  formula ("Soda Feldspar (theoretical)") is not offered for a short oxide: nobody sells it, and the
  core leaves out only the catalog's own records of them, by their source.
- **Across the vault, in one step.** From a material: the recipes that use it, among those the
  person may read with chemistry, each with its suggested amounts worked out in the worker
  Choose uses. Any oxide that comes out short is asked about, recipe by recipe; a recipe whose
  question is not answered is left out. Then one click saves every result as a new revision of
  its recipe. Any result can be looked at first, none has to be; the summary after names every
  recipe changed, to test fire, and the batch sheets left behind.
- **Swapping across the vault** (stage 3) is a view of its own, opened from the note on an old
  material (**Swap Custer Spar in every recipe…**), from a material of the person's own (**Swap it in
  every recipe…**, for a new lot), or from the materials list. A recipe uses the material when a
  line names it by any name that finds the same standard record ("Custer", "Custer Spar"); a
  person's own material only by its own name. Left out, and saying why: a recipe the person may not
  change, one with forks waiting (ADR 17), and the one open with changes not saved, which saving
  would fork. Questions start unanswered; **Every recipe short of …** answers all those it is
  offered for at once, saying how many. The save is the core's `save_records`, all or none. Recipes
  are worked out one at a time in the worker, and **Stop** stops between them.
- **Not fired since its materials changed.** A recipe with a logged firing whose newest revision
  has other materials than the last one fired says so on the recipe until a firing of the new
  revision is logged, and counts in **Needs a look**. A recipe never logged says nothing. It
  holds for any edit, not only a swap, since a swap writes nothing of its own. Materials means the
  lines: a material, its amount or whether it is an addition, in any order; notes and details do
  not count. The revision last fired is read from the recipe's history once and kept. A glaze fired
  on a body counts for the glaze only, as the log keeps no revision of the body.
- **A swap writes nothing in the recipe.** The new revision is the record: the history shows what
  changed and the audit log who saved it.
- **What is on hand is a record of a new kind** (stage 4), `onhand`, kept per collection like
  price lists and shared the same way, holding which materials are on hand by name and not how
  much: `{ "materials": [...] }`, each once, in alphabetical order. A role admins make may be given
  the right to change it with its own tick, **On hand** ([ADR 4](0004-roles-and-collections.md));
  of the built-in roles, formulators and admins change it, and batch operators do not see it.
  It is under the collection's key, not the batch key. Schema 15 changes no table: as with mixes
  (schema 7), it makes a version that does not know the kind refuse the vault instead of failing
  on one.
- **The sync protocol stays at version 1.** A build from before this one meeting an `onhand`
  record in a sync, or a role that names it, cannot read it and the sync fails. No such build is
  in use (Aaron, 2026-12-17: nobody uses the app yet), so no version is spent on it. Once the app
  is released, a new kind needs [ADR 30](0030-protocol-version-ranges.md)'s rule: a version an
  older app is not sent the new kind in, and roles that name it kept from older apps.
- **Matching with what is on hand** (stage 4) is a view of its own, opened beside Fit and Swap, on
  the core's `matchFromShelf` in the worker. Each material on the list may be used, must be used
  or is left out for this match; one with lead starts left out when the recipe has none, so lead
  comes in only as the person chooses. A material Glaze Vault does not know, or one that adds
  nothing once fired, can be listed and says so, and is not used. The recipe's additions are kept
  as they are, as a swap keeps them, and given to the core for the cautions that read them (zinc
  with chrome); those not on hand are named under **What to watch for**. A material on hand that
  is the recipe's own material under another name keeps the recipe's words. The list can be added
  to on the match's view; whoever may change the list saves it there, and for anyone else what
  they add is for that match only. The result is shown and kept as a swap's, and saved as *Name,
  matched*. **Leave out** works for any material the match uses.
- **Replacing lead** (stage 5) is a view of its own, opened from the *Contains lead* note, beside Fit,
  Swap and Match, and from a line with lead in Swap, on the core's `leadFreeBases` and `replaceLead`
  in the worker, as Glazecalc's ADR 11 has it. It asks the cone the glaze is fired to (06 to 6, the
  recipe's own to start with, else 04), how (rebuild the glaze to the lead-free formula for the
  firing, or keep its colour on the frit and the recipe's raw clay, 85 to 15), and which of the three
  best lead-free frits to build on, each with its boron and where it is sold; a rebuild may be given
  materials to try, any of them a must. It is offered for a glaze with lead in its base: lead only in
  an addition is said but kept, as in Glazecalc, and a body is not offered it. The recipe's other
  materials stay as they are, old ones too (the lookup reports none replaced), and its additions,
  and colorants in its base not marked as additions, are kept as they are and given to the core for
  the cautions and the formula they read. Using or saving the result gives the recipe the cone it
  was worked out for when its own says another or none; it is saved as *Name, lead replaced*,
  as the wording never calls a glaze lead-free.
- **Where the rebuild buys is asked each time** (Aaron, 2026-12-18). A rebuild brings in up to four
  materials of the core's choosing beside the frit, so with no region a lead glaze came back with
  a US frit, a calcium borate frit sold only in the UK and a frit sold only in the EU. **Materials
  sold in** (Anywhere, or each market of the catalog's with a lead-free frit to build on) is given
  to the core as its region for that rebuild and its frits, and kept nowhere: no setting, and not
  in the vault. Anywhere is the start; when it brings in materials no one market sells, the result
  says where each is sold and how to keep to one.
- **A recipe from a formula** (stage 6) is **From a formula…** below **New recipe** in the recipe
  list, as Glazecalc's Solve for a target (its ADR 26), on the core's `solveTarget` in the worker.
  The formula is a unity formula (scaled to fluxes of 1, which it says) or an oxide analysis, typed
  in fields grouped as a unity formula's columns, with a field for any other oxide, or pasted from
  another app and read by the catalog's `parseTarget`; potash and soda together are refused in
  Glazecalc's words, as are an oxide it does not know, an amount that is not a number and a formula
  with no flux. A cone, or none, is for the cautions and becomes the recipe's. The result is in
  percent: what each material does, how near each oxide comes (Glazecalc's closeness, **Close**,
  **Off** or **Far**, with KNaO), what could stand in or bring it closer, and the cautions, with
  **Leave out**, **Use it** and **Allow more** working it out again. It is a glaze only: the clay
  hold and the cautions are a glaze's. It opens in the editor as a new recipe not saved yet, where a
  team's collection is chosen, or is saved as one, named as the person names it.
- **What a recipe from a formula is made from** (Aaron, 2026-12-19): the materials on hand, or every
  material. On hand is the collection's On hand list (in a team, the list of the collection chosen),
  each **May use**, **Must use** or left out, one with lead left out to start unless the formula has
  lead; materials added are for that recipe only, and the list is not changed. Every material is
  what Fit may choose from that the core would suggest (`suggestable`: still made, sold where asked,
  no lead, nothing soluble, no fluorine source, no formula-only mineral), the person's own first, with
  **Materials sold in** asked each time as for lead's rebuild, since with no market a test formula
  came back with a UK-only frit, a US frit and pearl ash; any material can still be added. With no
  On hand list it starts from every material.
- **Its notes name the formula** (Aaron, 2026-12-19), as Glazecalc's do: *Made from the unity
  formula K₂O 0.200 · CaO 0.700 · …*, how near it came, and that it matches the fired oxides only.
  A swap writes nothing in the notes, as its revision history is its record, but a recipe made from
  a formula has no earlier revision, so nothing else would keep the formula.
- **Batch sheets say when their recipe has moved on** (adds to ADR 12, where the recipe already
  said so): a sheet made from an older revision says which, and which the recipe is at now, to
  those who may change sheets, in the sheets list and on the sheet. A swap never changes a sheet.
- **Roles:** every tool needs "read chemistry" on the recipe's collection, and saving needs the
  right to change recipes there, as Fit does.

## The review (2026-12-20)

The six stages were reviewed together, and these were settled then, as fixes rather than new choices:

- **The person's own materials reach the core as the catalog's do.** The core's tools find a recipe's
  clay, silica and frits by a record's category, and lead and colorants by its oxides as fields; the
  catalog's records carry both, a person's own neither. The records the tools take now give one of
  their own a category from its kind or class (or raw clay by its analysis, as the core tells it) and
  its oxides as fields, so a rebuild keeps their own clay and builds on their own lead frit.
- **What is worked out belongs to a revision.** A tool for one recipe starts again, and says so, when
  a sync brings a newer revision of it; across the vault, a recipe changed since it was worked out is
  left out of the save rather than saved over, and so is one someone is changing on another computer,
  which the vault would refuse. A material changed elsewhere drops what was worked out.
- **A swap keeps each line in its place**, its amount as typed where it has not changed; a material
  brought in goes after the base.
- **A material is one material, whatever it is called**: on an On hand list, in a match's rows, among
  old materials, and in telling whether a recipe changed since its firing, where a material of the
  person's own is known by every name its history has had.
- **An On hand list saves after the revision it was changed from**, so a change a sync brought
  meanwhile makes a fork to settle; and a collection that got two lists, made on two computers before
  they synced, shows both and keeps them as one when saved. The lists are for those who read the
  chemistry, as the core gives them.
- **Lead and barium are said whatever else is wrong**: beside a formula that cannot be worked out, and
  with additions kept apart, which they count, saying so.

Three things the review found are the core's, and wait on it: its rebuild finds raw clay by category
alone and lead and colorants by fields alone (the vault now supplies both), and its shelf match takes
the last line's amount where a material is on two lines (the vault now merges them first).

## Consequences

- A works can find every recipe at risk before anything changes, and a discontinued material or
  a new lot costs a sitting, not a recipe at a time.
- A swap across the vault can save results nobody looked at. The history keeps each recipe's
  revision before the swap, so a result that fires badly can be found and put back.
- Without a region, the substitutes and frits offered include ones not sold where the works buys;
  the labels say where each is sold. Materials a suggestion brings in are only those the person
  chose when asked, so a swap across the vault adds no material nobody picked.
- A recipe's notes do not say it was swapped; whoever reads only the notes, or a printout, learns
  it from the history.
- The person weighing out a lead or barium glaze is told so, which tells a batch operator a
  little about a recipe they otherwise see only as codes.
- Suggestions follow the catalog's substitutes at its version; advancing the submodule can change
  what is suggested next time, never what was saved.
- A swap across the vault saves many revisions at once; on a host they sync like any edits, and
  a recipe changed elsewhere meanwhile forks as ADR 17 has it.
- The lead, barium and cone notes are not safety tests, and say so.
- A swap from raw lead to a lead frit leaves a lead glaze; it says so, beside the way to replace
  the lead.
- A body's suggested amounts bring back its oxides, not how it works; the caution says a test is
  the only check.
- A glaze with lead in its base can be made without it in a sitting, rebuilt or on a frit's base,
  with what to expect. The result will not match lead's gloss or colour, and having no lead does not
  make a glaze safe with food; both are said every time.
- Replacing lead asks where the materials are bought every time it is opened; a works that always
  buys in one country chooses it each time, the price of having no setting. So does a recipe from
  every material.
- A formula from a paper or another app becomes a recipe in a sitting, from what is on the shelf or
  what can be bought, saying how near it comes. A formula says nothing of which materials a potter
  would choose: the fewest that come near are chosen, and another set may suit as well.
- An On hand list says which materials, not how much: a match can call for more of one than the
  shelf holds.
- A build from before stage 4 cannot sync with a vault that has an On hand list or a role that
  names one. None is in use; after the first release, each new kind of record costs a protocol
  version and a release of speaking both (ADR 30).
- The catalog lists EPK Kaolin as scarce since 2025, and most US glazes use it, so in a US works
  most recipes need a look until their kaolin is swapped or the person keeps EPK as a material
  of their own.
