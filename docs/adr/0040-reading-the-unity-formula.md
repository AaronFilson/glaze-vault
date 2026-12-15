# 40. Reading the unity formula: UMF or Seger, and additions counted or apart

Proposed, 2026-12-14. Amends [ADR 13](0013-recipe-details-and-additions.md) on additions.

## Context

With the chemistry shared with Glazecalc through `@glazecalc/core` and `@glazecalc/catalog`
([ADR 2](0002-chemistry-copy.md)), the vault's unity formula is Glazecalc's to the last digit, but
it read in only one way: four tables, one per group (R₂O, RO, R₂O₃, RO₂), with every line of the
recipe counted. Potters learn it two ways. Many books and calculators list the groups (UMF);
others, after Hermann Seger, set the fluxes, stabilizers and glass formers side by side, the
amount before each oxide, and read the columns' totals. And calculators differ on colorants:
Insight counts every line ("what is in the bucket is what melts", as ADR 13 chose), while
Glazecalc (unless "count colorants and additives" is ticked) and many books give the base's formula
with colorants and opacifiers apart, which is what limit formulas for clear bases are written
against.

The editor marked an addition with an **Added** checkbox on its line, in one table with the base,
so a recipe's base and what goes on top were hard to tell apart at a glance, unlike Glazecalc's
editor, which gives colorants and additives a section of their own.

## Decision

- **UMF or Seger** (`ui/formulaView.ts`, `ui/screens/AnalysisPanel.tsx`): two buttons beside the
  Unity formula heading. UMF is the tables by group, as before. Seger is one table of three
  columns, RO (R₂O first, then RO), R₂O₃ and RO₂, each cell "0.300 K₂O", and each column's total
  in its foot, the fluxes' being 1.000 (`segerColumns` in `ui/chemistry.ts`). The numbers are the
  same either way.
- **Additions counted or kept apart:** under the formula, a recipe with additions lists them with
  **Count them in the unity formula**. Ticked, as ADR 13 had it, they count at their weight in the
  batch. Clear, the formula is the base's alone, and the additions show **What they add, on the
  formula's scale**: each oxide's moles from the additions, times the ratio of the base's formula
  to its moles. The core's formula is its moles scaled (by the fluxes, or by the colorants when
  they are most of them), so one oxide gives the ratio for all; a colorant flux kept apart at *x*
  is *x / (1 + x)* counted, which the tests check. With no base, every line is counted, as ADR 13
  says. A material that is unknown or an amount that is not a number among the additions is named
  there, and no longer stops the base's formula.
- **A way of reading, kept on this computer:** both choices are stored like the appearance
  ([ADR 39](0039-workbench-look.md)), in `localStorage`, not in the recipe or the vault, and apply
  to every recipe. Glazecalc saves "count additives" with each recipe; here nothing saved changes,
  a recipe's numbers never hang on a flag a reader cannot see, and two people on a team can read
  the same recipe each their own way. The screen says which: *The base alone, without its
  additions*, and Compare's caption *Unity formula, without additions*. The recipe's formula,
  Compare, the limit formulas below it and the printed recipe follow the choice; Fit and Blend keep
  counting every line, as their own results do.
- **Additions in a section of their own** in the editor: the base's materials, with their total,
  then **Additions**, on top of the base, with theirs. **Add material** and **Add an addition**
  add a line to each; an arrow on each line moves it to the other (the line keeps its place in the
  recipe, so nothing about saving, exports or batch sheets changes). Inputs are named by their place
  in their table: *Material 2*, *Addition 1*, *Amount of addition 1*.
- **On paper** the formula prints in the layout chosen, without the buttons or the checkbox.

## Consequences

- One computer can show a recipe's formula without its colorants while another counts them; the
  words on screen and paper say which.
- The e2e scenario that marked a line **Added** now moves it to the additions, and expects it as
  *Addition 1*.
- A percent analysis or mole % view, as other calculators offer, would be a third layout in the
  same place.
