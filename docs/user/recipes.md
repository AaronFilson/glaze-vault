# Recipes and their chemistry

When your vault is open, your recipes are listed on the left, the recipe you are working on is in
the middle, and its unity formula is on the right. Each scrolls on its own, so the list and the
unity formula stay beside a long recipe. On a narrow window they are stacked instead. Each recipe
in the list shows its type, cone and surface under its name.

The recipe's name, **Save**, **Compare…**, **Print…** and **Delete…** stay at the top of the
middle, with whether it is saved. Its details, materials and notes are each in a panel below.

For more room, the two buttons at the top right beside the gear hide the list and the unity formula,
and show them again (a hidden one's button is tinted). Glaze Vault remembers which are hidden on
this computer.

## Writing a recipe

1. Choose **New recipe**.
2. Give it a name.
3. For each material, start typing its name and choose it from the list, then type its amount.
   Amounts can be grams, pounds, parts or percent: the calculation only uses the proportions.
   Decimals can be written `12.5` or `12,5`.
4. **Add material** adds a line, and the **×** at the end of a line removes it. Under the lines,
   **Total** adds up the base.
5. Put what goes on top of the rest, such as grog, a colorant or a suspender, under
   **Additions**: **Add an addition** adds a line there, and the arrow at the end of a line moves
   it between the base and the additions. See [Additions](#additions).
6. Add any notes: application, results.
7. Choose **Save**, or press ⌘S (Ctrl+S on Windows and Linux).

**From a formula…**, below **New recipe**, makes a glaze from a unity formula or an oxide analysis
instead, from the materials on hand or every material
([A recipe from a formula](chemistry-tools.md#a-recipe-from-a-formula)).

### Details

Under the name are details you can fill in or leave empty, in any recipe:

- **Type:** glaze, clay body, slip, engobe, casting slip or terra sigillata.
- **Cone:** one cone, such as `6` or `04`, or a range, such as `9-10`.
- **Atmosphere:** oxidation, neutral, reduction, salt or soda, wood, or raku.
- **Surface** and **Transparency**, and the **Color** in your own words.
- **Tags:** any words you sort recipes by, separated by commas: `production, celadon, R&D`.
- For a glaze or slip, the **Specific gravity** it is mixed to and its **Ford cup #4** seconds. With
  a gravity, the editor says about how much water that takes per 100 g of dry materials. It
  works out the dry materials' density from each material's: its data sheet's density if
  [your material](materials.md#data-sheets) or a standard clay's data sheet gives one, else its
  class's, else a typical one for standard materials such as zircon (4.65 g/cm³), and 2.6 g/cm³
  for the rest.
  [Firings](firing-log.md) show these beside what was measured. The water is also given as a share
  of the wet slip.
- For a clay body or casting slip:
  - **Body:** terra cotta or red earthenware, white earthenware, stoneware, porcelain,
    flameware, sculpture or raku, or paper clay.
  - **Forming:** throwing, handbuilding, slip casting, pressing, jiggering or jollying,
    extruding, or sculpture.
  - **Absorption aimed for** and **Total shrinkage aimed for**, in percent: from one figure to
    another, or just one end, such as absorption to `2`. The
    [vitrification chart](firing-log.md#vitrification) shades them, and says at which cones the
    body is inside them.
  - **Water to make it workable**, with what it is a share of: grams per 100 g of the dry
    materials, or a percentage of the wet clay. Books use both, so the editor gives the other
    figure too: 21% of the wet clay is 26.6 g per 100 g dry.

They are kept with each revision, printed with the recipe, and go with it in exports.

### Additions

Clay bodies and many glazes are written as a base that adds up to 100, with some materials
added on top: grog, bentonite, a stain, iron oxide. These go in a table of their own, under
**Additions**, below the base's materials, with what they add up to under them. **Add an
addition** adds a line there; the arrow at the end of a line moves it from the base to the
additions (↓) or back (↑).

- The percentages printed and compared are then of the base, so the base adds up to 100 and the
  additions show as their percentage on top.
- A batch sheet weighs the base to the batch size, and the additions on top of it.
- The unity formula counts every line, additions too, as Insight does, unless you keep them
  apart: see [Additions in the unity formula](#additions-in-the-unity-formula).

## Finding a recipe

With more than one recipe, **Search** above the list finds recipes that have every word you
type, in their name, details, tags, materials or notes: `celadon production`, `reduction`,
`^6` or `cone6` for cone 6. **Sort by** orders the list by when each recipe last changed, by
name, or by cone, from the coolest; recipes with no cone come last.

**Needs a look**, under them, shows only the recipes with something in
[What needs a look](#what-needs-a-look): a material no longer made or hard to get, lead or barium,
or chemistry that looks like another firing than the recipe's cone. It counts them, and is there
only while some recipe has something. Each of them says why in the list, under its name: *Lead*,
*Barium*, *Not fired since its materials changed* (see [the firing log](firing-log.md#logging-a-firing)),
*Looks cooler than its cone* or *Looks hotter than its cone*, then any old materials by name, so a
lead glaze stands out among the many with a kaolin that is hard to get.

### Materials

The list has Glazecalc's standard catalog: 184 materials from manufacturers' data sheets and
stoichiometric minerals (for example *Custer Spar*, *G-200 EU Feldspar*, *EPK Kaolin*, *Alberta
Slip* and many frits), plus 41 colorants, opacifiers and suspenders (such as *Chromium Oxide*,
*Rutile* and *Bentonite*). A material's other known names work too: typing *ABSLIP* finds
*Alberta Slip*. Add colorants and suspenders as lines like any other material, under
**Additions** if they go on top of the base.

Where a theoretical mineral and commercial materials share a generic name, the theoretical one is
marked **(theoretical)**—such as *Potash Feldspar (theoretical)* and *Kaolin (theoretical)*—and
bare generic words such as *Kaolin* or *Nepheline Syenite* ask you to pick the specific material
you mean rather than guessing.

To use your supplier's analysis, or a material the list does not have, add
[your own material](materials.md). Yours are marked *Your material* in the list, and one with the
same name as a standard material is used instead of it.

## Reading the unity formula

The panel on the right updates as you type:

- **Fluxes (R₂O and RO)**: the oxides that melt the glaze. They add up to 1.000; that is what
  *unity* means.
- **Stabilizers (R₂O₃)**: mostly alumina, which makes the melt stiff enough to stay on the pot.
- **Glass formers (RO₂)**: mostly silica.

**UMF** and **Seger**, beside the heading, choose how it is laid out. The numbers are the same:

- **UMF** lists each group under its own heading, the R₂O fluxes apart from the RO ones.
- **Seger** sets it out as Hermann Seger wrote it: three columns side by side, the fluxes (RO,
  with R₂O first), the stabilizers (R₂O₃) and the glass formers (RO₂), each amount before its
  oxide (*0.300 K₂O*), and each column's total under a line, the fluxes' being 1.000.

The choice is kept on this computer, for every recipe, and a printed recipe shows the layout
chosen.
- **SiO₂ : Al₂O₃**: the silica to alumina ratio. Higher tends to glossier, lower to matte.
- **Expansion**: calculated thermal expansion, for comparing glazes' fit to a clay body.
- **Loss on ignition**: the share of the raw batch that burns off in the kiln.

Warnings, such as a material's analysis that does not add up to 100%, are listed below. A
material Glaze Vault does not know is named in red instead of a formula. A material with no
oxides, such as CMC gum or a stain with no analysis, is left out of the formula, with a note.

### What needs a look

Glaze Vault reads each recipe against Glazecalc's catalog and says, as Glazecalc does, what may
need a second look. Nothing here changes a recipe.

- **A material no longer made, or hard to get.** Under the lines, a material the catalog lists as
  discontinued, scarce or historical says so, with the year: *Custer Spar has not been made since
  2023*. Below it, what is used in its place now, where each is sold (*the US*, *the UK*, *the EU*,
  *Australia*…), and whether it takes the old one's place **gram for gram** or is **not like for
  like**, so its amount has to be worked out again. Hard to get counts as much as no longer made:
  the catalog has listed EPK Kaolin as scarce since 2025, so most US recipes with it need a look.
  A material of [your own](materials.md) with the same name is yours, and nothing is said of it.
  **Swap materials…**, below the note, puts what is used now in its place
  ([Swapping materials](chemistry-tools.md#swapping-materials)), and **Swap Custer Spar in every
  recipe…** does it in every recipe that uses it
  ([In every recipe at once](chemistry-tools.md#in-every-recipe-at-once)).
- **Contains lead** and **Contains barium**, under the unity formula, with how much: lead whenever a
  material with lead has an amount, barium in a glaze from 0.10 BaO. Only a laboratory leach test of
  the fired piece can tell whether a glaze leaches; a calculation cannot. **Replace lead…**, below
  the note, makes the glaze again without its lead
  ([Replacing lead](chemistry-tools.md#replacing-lead)).
- **The cone.** For a glaze with a cone, one line under the unity formula says when its chemistry
  looks like another firing: *This glaze's chemistry looks more like a low-fire glaze than one for
  cone 6.* **Why** gives the boron, silica and alumina it rests on, and what to expect at that
  firing. It is a guide, not a test: if the glaze has fired well for you at that cone, trust your
  tiles. Lead, lithium, zinc and ash glazes, and those for raku, salt or soda and wood firings, are
  not judged, and a quieter line says why.

Lead, barium and the cone note print with the recipe, under its formula. Lead and barium are said
even when a material in the recipe cannot be read, and count the additions, as the fired ware has
them: with **additions kept apart** from the formula, they say so.

### Additions in the unity formula

A recipe with [additions](#additions) lists them in a section of their own under the formula, with
**Count them in the unity formula**:

- **Ticked**, as it starts: the formula counts them at their weight in the batch, as Insight
  does. A colorant's oxides join the others: cobalt carbonate's CoO is a flux, and red iron
  oxide's Fe₂O₃ a stabilizer.
- **Clear**: the formula is the base's alone, as some calculators and books give it, so it compares
  with them and with limit formulas for clear bases. Under the additions, **What they add, on the
  formula's scale** gives the moles of each oxide they bring, on the same scale as the formula:
  *+0.049 Fe₂O₃* is what counting them would add to the base's 1.000 of fluxes, before the fluxes
  are made to add up to 1 again. A material Glaze Vault does not know, or an amount that is not a
  number, is named there, and the base's formula stands without it.

Like the layout, the choice is kept on this computer for every recipe, and **Compare…**, the
limit formulas below and printing all follow it; the formula says *The base alone, without its
additions* while they are kept apart. Nothing saved changes. A recipe whose lines are all additions
has no base to keep them from, so all of them are counted. A clay body's chemistry follows the same
choice.

### A clay body's chemistry

A recipe whose **Type** is clay body, slip, engobe, casting slip or terra sigillata shows its
chemistry as body formulators read it, on screen and printed:

- **Oxides, fired weight %**: the analysis of the fired body, largest first.
- **Formula with Al₂O₃ = 1**: moles of each oxide per mole of alumina, the way clays and bodies
  are compared. A glaze's unity formula puts the few fluxes a body has at 1 and makes everything
  else look huge.
- **KNaO** and **All fluxes**, as mole percent of every oxide: how much melts the body.
- **Fe₂O₃ + TiO₂**: what colours a fired body most, and how white a porcelain can be.
- **SiO₂ : Al₂O₃**, **Expansion** and **Loss on ignition**, as for a glaze. A body's expansion
  counts every oxide as glass, but a body keeps some of its silica as quartz, and may grow
  cristobalite, which expand far more: use it to compare bodies, not to predict glaze fit.

- **Plastic : non-plastic**: how much of the body is clay, against everything else, the first
  number a body formulator reads. Kaolins, ball clays, fire clays, stoneware and red clays, and
  bentonite and other plasticizers are plastic; calcined clays such as molochite are not. Your
  own materials count by their [class](materials.md#data-sheets); one without a class counts as
  not plastic, and the panel names it.
- **Added silica**: silica, flint or quartz added on its own, as a percentage of the dry
  materials. A porcelain with less than about 20% tends to craze glazes, and the panel says so.

A body, slip or wash with no fluxes at all (such as pure kaolin and silica) still works out its
fired oxide weight %, **Formula with Al₂O₃ = 1**, ratios and loss on ignition. When fluxes are
present, the glaze unity formula is still there too, folded under **Unity formula**.

## Saving and revisions

Every save keeps the recipe as it was before, and adds a new **revision**: nothing you save is
ever overwritten. Under the recipe's name you see when it was saved and its revision number, or
**Unsaved changes**. If you switch to another recipe or lock the vault with unsaved changes, Glaze Vault asks
first: **Save**, **Discard changes**, or **Keep editing**.

Unsaved changes are kept, encrypted, a second after you stop typing. If the vault
[locks by itself](settings.md#locking-by-itself), Glaze Vault is closed, or the computer stops,
they are back in the editor the next time you unlock, with a note: save them, or choose
**Discard changes**. If they are changes to [a material](materials.md), the note's
**Show them** opens it.

To print a recipe or a batch sheet, see [Printing](printing.md).

### Earlier revisions

Once a recipe has been saved more than once, **Earlier revisions**, at the foot of the recipe, lists
them, with when each was saved and, in a shared vault, who saved it (see
[who did what](audit-log.md#who-saved-a-revision)). Choose one to see it as it was, with its unity
formula; you can print it too. It cannot be changed.

- **Use this revision** puts it back in the editor. Saving it adds it as the newest revision, so
  the revisions after it are kept too.
- **Back to the newest** returns to the recipe as it is now.

An earlier revision is worked out with [your materials](materials.md) as they are now, so if you
have changed a material since, its unity formula may differ from what it was.

## Comparing recipes

**Compare…**, beside Save, puts two recipes side by side: each material as a percent of its
batch, their unity formulas (or, when both are clay bodies or slips, their fired oxide weight % and
Al₂O₃ = 1 formulas), the SiO₂ : Al₂O₃ ratio, expansion and loss on ignition, with the change from
the first to the second, plus any differences in their details and notes.

It starts with what you are most likely to want:

- with unsaved changes, the recipe as saved, then your changes;
- otherwise the revision before this one, then this one;
- or, for a recipe saved once, this recipe and another.

Change either side's **Recipe** and **Revision** to compare anything else. While you look at an
[earlier revision](#earlier-revisions), **Compare with the newest** compares the two. Choose
**Done** to go back to the editor; nothing is changed.

## Deleting a recipe

Open it and choose **Delete…**, then **Delete**. It moves to **Deleted**, below the list of
recipes, and is kept there until you restore or erase it. Unsaved changes to it are lost.

Under **Deleted**, choose a recipe to see it as it was. Then:

- **Restore** puts it back in the list, with all its revisions.
- **Erase permanently…** removes it and every revision of it from this vault. It cannot be
  brought back. [Backups](backups.md) made before still have it: to be rid of it everywhere,
  make a new backup afterwards and delete the older ones.
