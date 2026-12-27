# Blends, limits and costs

## Line blends

A line blend mixes two recipes in steps, from all of the first to all of the second, to test what
lies between them: a clear and a matte, a glaze with and without a colorant.

1. Open a recipe and choose **Blend…** below it.
2. Choose the **Second recipe**, how many **Steps** (3 to 11), and how much each test weighs.
3. Each column is a step, such as **75 : 25**: three parts of the first recipe to one of the second,
   each recipe's base counted as 100 parts, with its additions on top. Below the parts are each
   step's unity formula, SiO₂ : Al₂O₃ and expansion.
4. **Save 75 : 25** keeps a step as a recipe of its own, named after both, such as
   *Clear 75 · Matte 25*. **Print the weights…** prints a sheet of what to weigh for each test.

## Triaxial blends

A triaxial mixes three recipes over a triangle: each corner is all of one, and every point between
is a mixture, so one set of tiles shows how two changes interact, such as a matte, a clear and a
colorant.

1. Choose **Blend…** below a recipe, then **Triaxial of three**.
2. Choose the **Second recipe** and **Third recipe**, and the **Steps along a side**: 4 makes 15
   tests, 5 makes 21.
3. The triangle numbers each test: 1 is all of the first recipe, at the top; the bottom corners are
   all of the second and of the third. Each column below is a test, with its shares, such as
   *50 : 25 : 25*, its parts, and its unity formula.
4. **Save 7** keeps a test as a recipe, named after the recipes in it, such as
   *Clear 50 · Rutile 50*. **Print the weights…** prints the triangle with what to weigh for each.

### Blends of bodies

When every recipe in a blend is a clay body, slip or other
[body](recipes.md#a-clay-bodys-chemistry), each step is shown as a body instead of by its unity
formula: its oxides as fired weight %, its **Plastic : non-plastic** and **Added silica**, and its
formula with Al₂O₃ = 1 with KNaO. A step saved from bodies of one type is saved as that type.

### Bar labels

A blend is usually fired at several cones, a set of tiles or bars at each. Under **Bar labels**,
give a **Name on the labels**, such as *LB 12*, and the **Cones**, such as *4, 5, 6*, then choose
**Print 15 bar labels…**. Each label has the name and test number, the test's shares with each
recipe by its letter (A is the first recipe, B the second, C the third), such as *A 50 · B 50*,
its cone, and a space to copy the mark you put on the bar. The labels go cone by cone; the top of
the sheet says which recipe each letter is. With no cones, there is one label for each test, with
its cone left blank to write in.

Labels name no materials. They are offered where the weights may be printed.

## Limit formulas

A limit formula is a range of each oxide, in the unity formula, that a kind of glaze usually falls
in. Below a recipe's unity formula, **Compare with** shows where the recipe falls in a set, and
names any oxide **Above** or **Below** its range. KNaO is K₂O and Na₂O together.

Glaze Vault has one set: **Cone 6 (Digitalfire)**, Tony Hansen's
[limit formula](https://digitalfire.com/glossary/limit+formula) for cone 6. Sets are guides from
experience, not rules: published ones disagree, and a good glaze can be outside one.

To make your own, from a book or your own tests, open **Settings** › **Limit formulas**, and choose
**New limit formula**, or **Copy** a built-in set to change it. Give it a name and its source, an
oxide on each line with **At least** and **At most** (either can be empty), and **Save limit
formula**. In a [shared vault](sharing.md) your sets are shared like recipes.

## Fitting a recipe to a formula

**Fit to a formula…**, below the limit formula, works out new amounts for a recipe's materials so
that its unity formula comes as near a target as they allow, changing the recipe as little as
that does. To make a new recipe from a formula, with no recipe to start from, see
[A recipe from a formula](#a-recipe-from-a-formula).

1. Choose the target: **Move it into a limit formula**, which brings each oxide outside the set
   just inside it, or **A unity formula I give**, which starts from the recipe's own to change.
2. Under **Materials**, clear **May change** for any the fit should leave alone. Additions, such as
   a colorant, are left alone unless you tick them. **Also try** brings in a material the recipe
   does not have, such as Talc for magnesia.
3. **Fit**. The amounts and the unity formula are shown now, as the target, and fitted. If the
   materials cannot reach the limits, it says which oxides are still outside: try another material.
4. **Use these amounts** puts them in the editor as unsaved changes, to look over and **Save** as a
   new revision; **Save as a new recipe** keeps them as *Name, fitted*.

The fit uses Glazecalc's chemistry. It keeps the batch about its size, and leaves out a material it
brings in but does not use.

### Letting it choose materials

Tick **Let it choose other materials too** before **Fit**, and it looks through your raw materials
and frits and the standard ones for the fewest that bring the recipe near the target, up to the
number under **New materials, at most** (3 unless you change it). It never brings in a colorant,
a stain or a material with lead. Choosing takes a few seconds.

The amounts then say **What it is for**: the share of each oxide a material supplies, such as
*most of the B₂O₃*. Below the status, it names materials that could stand in for one it used, and
any oxide of the target that nothing has. **Leave out** beside a material it brought in puts it
under **Not to use**; **Fit** again to choose without it, and **(use again)** to take it back.

## Swapping materials

**Swap materials…**, below **Fit to a formula…**, or under a recipe's lines where a material is no
longer made or hard to get ([What needs a look](recipes.md#what-needs-a-look)), puts one material in
another's place, and can work out amounts that bring the recipe's fired oxides back.

1. Under **Swaps**, each line says **In its place**. A material the catalog lists as no longer made
   or hard to get starts with the first it names to use instead, such as *G-200 EU Feldspar* for
   Custer Spar; the list has the rest, each with where it is sold, whether it is **gram for gram**,
   and, for raw lead, that its frit **still has lead**, with **Replace the lead instead…** beside it
   ([Replacing lead](#replacing-lead)). **Another material…** takes any material,
   yours or the catalog's, such as a new lot of your own for the old one, and says whether it is like
   for like. **Keep it** leaves a line as it is. **Also try** offers a material to bring in if it
   helps.
2. **Swap gram for gram** puts each in the old one's place at the same amount. **Suggest amounts**
   works out new amounts with Glazecalc's chemistry, keeping the recipe's other materials and
   changing it as little as it can.
3. When a swap leaves an oxide well short, such as the soda Custer Spar gave, it asks first: up to
   three materials that could bring it back, each with how much of the oxide it has and where it is
   sold, or **Leave it out**. Then **Work it out**.
4. The result shows the amounts now and swapped, with what each material does, the unity formula
   before and after (for a clay body, its fired oxides in percent), what changed, and **What to watch
   for**: limits newly crossed, an amount too small to weigh well, a frit that still has lead.
   **Leave out** beside a material it brought in works it out again without it.
5. **Use the swapped recipe** puts it in the editor as unsaved changes, to look over and **Save** as
   a new revision; **Save as a new recipe** keeps it as *Name, swapped*. Each line stays in its
   place, with its amount as you typed it where it has not changed, and a material brought in comes
   after the base. The recipe's history is the record of the swap: nothing is written in its notes.

Additions, such as a colorant, are swapped at their own amount and left out of the sums. A clay body,
slip or engobe is swapped the same way, but the chemistry says nothing of how it throws, dries,
shrinks or casts, and it says so: test it before making it in quantity. Nothing with lead is
suggested to bring an oxide back, nor a mineral as a formula, such as *Soda Feldspar (theoretical)*,
which nobody sells.

In a vault that syncs, if a newer revision of the recipe comes from another computer while **Fit**,
**Swap**, **Match** or **Replace lead** is open, it starts again from the new one and says so, so
nothing worked out from the old one is used or saved over it. A material changed elsewhere drops
what was worked out, and keeps what you chose.

### In every recipe at once

When a material is gone, or a new lot comes in, every recipe that uses it can be swapped in one
sitting. Choose **Swap Custer Spar in every recipe…** under a recipe's note on old materials,
**Swap it in every recipe…** under **Used in** on one of [your materials](materials.md), or
**In every recipe…** in the list of materials to choose any.

1. **Material to swap out** and **In its place** work as on one recipe. Below them, **Recipes that
   use** it lists every recipe that names it, under any of its names (*Custer* and *Custer Spar*),
   among those whose chemistry you read. Untick any to leave out. A recipe you may not change, one
   with two versions waiting to be settled, the one open with changes not saved, or, in a vault that
   syncs, one someone is changing on another computer is left out, and says why.
2. Choose **Suggest amounts for each**, or **Gram for gram**, and **Work them out**. Each recipe is
   worked out in turn, saying how far it has got; **Stop** stops after the one it is on.
3. A recipe that leaves an oxide short asks, as on one recipe, under **Bring back what … gave**.
   Nothing is chosen to start with. To answer them all at once, choose under **Every recipe short of
   soda (Na₂O)** and **Answer them all**: each material says how many of the recipes it is offered
   for, and answers only those. Then **Work out the answered**. A recipe whose question is not
   answered is left out when you save.
4. **Look** beside a recipe shows its result, as on one recipe; none has to be looked at.
5. **Save** saves every recipe worked out, each as a new revision, all at once or, if anything goes
   wrong, none. It then lists the recipes to test fire, those left out and why, and the
   [batch sheets](sharing.md) now made from an earlier revision of their recipe, to make again once
   the recipe has been fired. A recipe that a sync changed after it was worked out is left out, not
   saved over: **Work them out** again for it.

Each recipe keeps its earlier revisions: **Compare** shows what the swap changed, and the
[firing log](firing-log.md) says which have not been fired since.

## Matching with what is on hand

**Match with what I have…**, below **Swap materials…**, makes a recipe again from only the materials
you have on hand, as few of them as come near its fired oxides: a recipe from a book or another
works, made with what is on your own shelf.

### The On hand list

**Settings** › **On hand** lists which materials you have, not how much. Type each under **Add a
material** and **Add to the list**, or choose **Add the materials your recipes use** and take off (×) those you
do not have, then **Save On hand**. A material Glaze Vault does not know, or one that adds nothing
once fired, such as CMC gum, can be on the list, but says so, and no match uses it.

In a [shared vault](sharing.md), each collection can have a list of its own: choose it under **On
hand in**. A recipe is matched with its own collection's list, or, where that has none, with the
newest list you can open. Formulators and admins may change a list, and a role of your own may be
given **On hand**; batch operators, and roles that do not read the chemistry, do not see the lists.

A material is on the list once, by whatever name it was first given: *Quartz* is Silica. If two
computers each made a collection's first list before they synced, the collection shows every material
on both, and saving keeps them as one list. A list a sync changes while you have it open shows the
change at once, unless you have changed it too; then saving makes two versions to keep one of, as a
recipe's does.

### Matching

1. Under **On hand**, each material says how the match uses it, under **In the match**: **May
   use**, **Must use** to keep it in, or **Leave out** for this match. A material with lead starts
   left out when the recipe has none.
2. **Add a material** adds to the list there and then, and **Add the materials in this recipe**
   adds those the recipe has that the list lacks. If you may change the list, **Save the list**
   keeps it; if not, what you add is for this match only. The match uses the list as it is on the
   screen, saved or not.
3. **Match** works it out with Glazecalc's chemistry. The result shows, as a swap's does, the
   amounts now and matched, what each material does, the unity formula before and after, what
   changed and **What to watch for**. **Leave out** beside any material it uses works it out again
   without it. Raw clay is held to a fifth of the batch, or the recipe's own share if more, so the
   glaze does not shrink and crawl; **Allow more** lets it go further.
4. **Use the matched recipe** puts it in the editor as unsaved changes, to look over and **Save**
   as a new revision; **Save as a new recipe** keeps it as *Name, matched*.

Additions, such as a colorant or a stain, are kept as they are, and **What to watch for** names
those not on hand. The match is of the fired oxides only, so test a small batch first. A clay
body is matched the same way, and says, as a swap does, that the chemistry tells nothing of how it
throws or shrinks.

## Replacing lead

**Replace lead…**, below the *Contains lead* note and beside **Match with what I have…**, makes an
old lead glaze again without its lead, as Glazecalc does. Nothing lead-free gives lead oxide, so a
swap cannot bring it back: the lead's work goes to boron and other fluxes instead, on a lead-free
frit you choose. It is offered for a glaze with lead in its base; lead only in an addition is said,
but kept.

1. **Fired to cone**, from 06 to 6, starts at the recipe's own cone, or 04. It sets how much boron
   the glaze needs.
2. **Materials sold in** is where you buy: **Anywhere**, or a country whose suppliers the catalog
   knows. The frits offered, and the materials a rebuild brings in, are those sold there. It is for
   this rebuild only, and is not kept.
3. **How**: **Rebuild the glaze** keeps its silica and alumina, with boron and other fluxes for the
   lead, aiming at the lead-free formula for the firing. **Keep the colour on a lead-free base** puts
   the frit and the recipe's clay (or a kaolin), 85 to 15, in place of the base, with the recipe's
   colorants, as potters usually converted.
4. **Lead-free frit to build on** offers the best three, each with its boron and where it is sold.
5. A rebuild picks up to four materials beside the frit. **Also try** offers others you have; tick
   **Must use** to keep one in.
6. **Replace lead** works it out. The result shows, as a swap's does, the amounts now and replaced,
   the unity formula before and after, what changed and **What to watch for**: colours that need
   lead (Naples yellow, chrome reds), copper turning bluer, an iron honey glaze less warm, a rise in
   expansion that may craze, and, when **Anywhere** brought in materials from different countries,
   where each is sold. **Leave out** beside a material a rebuild brought in works it out again
   without it, and stays left out when you change anything else, until **Allow them again**; the
   kaolin a rebuild must have, when the recipe has no clay of its own, is not offered. **Allow
   more** lifts a cap, such as raw whiting's 5% at low fire.
7. **Use the recipe without lead** puts it in the editor as unsaved changes; **Save as a new recipe**
   keeps it as *Name, lead replaced*. Either gives the recipe the cone it was worked out for, when
   its own says another or none.

Additions and colorants are kept as they are, whether or not their line is marked as an addition.
Your own materials count as the catalog's do: a clay of your own, by its class or its analysis, is
the clay the rebuild keeps, and a frit of your own with lead is the lead it replaces.
The new glaze will not match lead's gloss, clarity or colour exactly, so test a small batch on your
own clay. Having no lead does not by itself make a glaze safe with food: that depends on the whole
formula and the firing.

## A recipe from a formula

**From a formula…**, below **New recipe** in the recipe list, makes a new glaze from a unity formula
or an oxide analysis, one from a book, a paper or another app, as Glazecalc's Solve for a target
does. It uses as few of the materials you choose as come near the formula, and says how near.

1. **The formula is** a unity formula (moles, the fluxes adding up to 1) or an oxide analysis
   (percent by weight of the fired glaze). Type each oxide in its field: fluxes, then alumina, boron
   and iron, then silica and the others. **Another oxide** adds a field for one not shown, such as
   lead or tin. Under the fields, what the fluxes add up to; a unity formula whose fluxes do not
   come to 1 is scaled to 1.
2. Or paste it under **Paste from another app**, such as `SiO2 3.2` or `Al2O3: 0.35`, one or several
   to a line, or a row of oxides over a row of numbers as a spreadsheet copies them, and choose
   **Fill in from the pasted text**. Potash and soda together (KNaO) are refused: give them apart.
   Loss on ignition is left out.
3. **Fired to cone** is for the cautions, which judge a glaze by its firing, and becomes the new
   recipe's cone. It can be left **Not said**.
4. **Make it from** **The materials on hand**, your On hand list, or, in a shared vault, the list of
   the collection you choose under **On hand in**; or **Every material**, yours and the standard ones
   still made for a glaze's base, with no colorants, opacifiers or suspenders, and none that has lead,
   dissolves in water or brings fluorine. With every material,
   **Materials sold in** is where you buy, **Anywhere** to start, for this recipe only. With no On hand
   list, it starts from every material.
5. Each material on hand **May use**, **Must use** or is left out; one with lead starts left out
   unless the formula has lead. **Also use** adds any other material, your own included, for this
   recipe only; the list in Settings stays as it is.
6. **Make the recipe** works it out. The recipe comes in percent, with what each material does;
   **How near it comes** puts the formula and the recipe side by side, oxide by oxide, each
   **Close**, **Off** or **Far**. **Leave out** works it out again without a material, **Use it** brings
   in one that would bring it closer, and **Allow more** lifts a cap, such as raw clay's 20%. **What
   to watch for** gives the cautions for the firing and, with **Anywhere**, where each material is
   sold when no one country sells them all.
7. Give it a **Name**, then **Open as a new recipe** to see it in the editor, not saved yet, or
   **Save as a new recipe**. Its notes name the formula it was made from and how near it came.

A formula says nothing of which materials a potter would choose, so another set may come as near:
**Could stand in** names some. It matches the fired oxides only: test a small batch first.

## Costs

Open **Settings** › **Prices**. Choose the currency as you write it (`$`, `€`, `SEK`) and whether
prices are per kilogram or per pound, then type each material and what it costs you, dry, and
**Save prices**.

Each recipe then shows, below its unity formula, what a kilogram or pound of its dry batch costs,
additions included. Materials with no price are left out, and named. A printed batch sheet
(**Print…** › **A batch sheet for weighing out**) has a cost column and the batch's total.

In a [shared vault](sharing.md), each collection can have prices of its own: choose it under
**Prices for**. A recipe is costed by its own collection's prices, or, where that has none, by
the newest list you can open. Batch operators do not see prices.
