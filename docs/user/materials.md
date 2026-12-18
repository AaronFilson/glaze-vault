# Your own materials

The standard list's analyses are typical ones. Your feldspar, clay or frit comes from one supplier
and one lot, and its data sheet may differ: a material of your own makes every recipe use your
numbers. You can also add a colorant, stain or additive the list does not have.

Your materials are encrypted in your vault like your recipes, and are in your backups.

## Adding a material

1. Choose **Materials** at the top of the window, then **New material**.
2. Give it a name. If it is the same as a standard material's, such as *Custer Spar*, or
   another name one is known by, such as *Quartz* for Silica, your recipes use yours instead
   wherever they use that name; the panel on the right says so. To keep both, give yours another
   name, such as *Custer Spar, lot 7*, and use that name in recipes.
3. Choose its **Kind**: raw material, frit, colorant or stain, or another additive. This only sorts
   the list.
4. Enter the analysis from the data sheet: each oxide and its percent of the raw material, and the
   **Loss on ignition**. **Add oxide** adds a line, and **×** removes one. The **Total** should
   come to about 100. An amount that is not a number, such as *4.5%*, is pointed out on the right,
   and recipes that use the material show it instead of a unity formula.
5. Add notes, such as the supplier, the lot and the data sheet's date.
6. Choose **Save**.

To start from a standard material, type its name under **Start from a standard material** and
choose **Copy its analysis**. Its analysis and kind are copied in—along with its **Class** and
primary **Data sheet** figures for standard clays that have them—and its name too if yours has
none yet. Then change what your data sheet says differently.

Names are matched ignoring capitals, spaces, punctuation and accents, so *Spar, lot 7* and
*spar lot7* are the same material. Names in other alphabets, such as Cyrillic or Japanese, work
too.

The panel on the right shows the material's own unity formula, warns if the analysis does not
add up to 100, and lists the recipes that use it.

## A material as a formula

A material whose makeup is a chemical formula rather than an analysis, such as a theoretical
kaolin (Al₂O₃·2SiO₂·2H₂O) or a pure carbonate, can be entered as one. Set **Given as** to
**A formula**, and give the moles of each oxide, with the water (H₂O), carbon dioxide (CO₂) or
sulfur (SO₃) that burns off. For kaolin: Al₂O₃ 1, SiO₂ 2, H₂O 2. The formula weight and the loss
on ignition are worked out for you.

Switching **Given as** back keeps both: the one it is set to is the one used.

## Data sheets

For clays most of all, a supplier's data sheet says more than the analysis. Give a material a
**Class** (such as ball clay, kaolin, fire clay, stoneware or red clay, bentonite or plasticizer,
calcined clay or chamotte, kyanite, pyrophyllite or refractory, feldspar, or grog), and fill in
any of the **Data sheet** values below it; all are optional:

- **Fired at cone**, and the **Drying shrinkage**, **Firing shrinkage**, **Total shrinkage** and
  **Absorption** at it.
- **Water of plasticity**, **Finer than 2 µm**, **Finer than 1 µm**, **Particle size** in the
  sheet's words (such as *0.5% on 325 mesh*) and **Dry strength** with its unit.
- **Density of the solids**, in g/cm³, which works out the water a slip takes at a
  [specific gravity](recipes.md#details). With none, the class's typical density is used.

The data sheet opens by itself for a clay, or once anything is in it. It goes with the material
in Glaze Vault's JSON export.

## Comparing materials

When a clay is discontinued or changes, its substitute is matched first on what it does, not on
its chemistry: shrinkage, absorption, plasticity and particle size. To put materials side by side:

1. Open the material to replace, and choose **Compare…** above the list.
2. Tick the materials to compare it with. The first one ticked is the first column, and every
   number in the other columns shows how far it is from the first's, such as *3.1 −1.1*.
3. **Data sheets** shows each one's class, cone and data sheet values, in that order. If the sheets
   give their firing shrinkage and absorption at different cones, a note says so: those values are
   not like for like until you fire bars of each at the same cones.
4. **Analysis** shows each one's oxides as weight % of the raw material, with its loss on ignition.
   A material given as a formula is worked out as weight %.

Choose **Done** to go back to the material you had open.

## Colorants and stains with no analysis

A commercial stain's makeup is often secret. Save it with no oxides: recipes can use it, it is
part of the batch when you [print a batch sheet](printing.md), and it is left out of the unity
formula, with a note saying so. The standard CMC gum and silicon carbide work the same way.

## Changing a material

Open it, change it, and save. Like a recipe, every save adds a revision and keeps the one before:
see [earlier revisions](recipes.md#earlier-revisions).

Recipes use a material by its name. If you rename one that recipes use, the panel on the right
lists them, with **Also rename it in these recipes when saving**, which is ticked. Saving then
changes the name in each of them too, as a new revision of each. Untick it to leave them as they
are: they will then not find the material by its old name.

A recipe's earlier revisions are worked out with your materials as they are now.

For a new lot, add it as a material of its own, such as *Grolleg, lot 5*, then open the old lot and
choose **Swap it in every recipe…** under **Used in**: each recipe can have its amounts worked out
again to bring its fired oxides back
([In every recipe at once](chemistry-tools.md#in-every-recipe-at-once)).

## Deleting a material

Delete, restore and erase a material as you would [a recipe](recipes.md#deleting-a-recipe).
Before deleting, Glaze Vault says how many recipes use it. They are not changed: they use the
standard material of the same name instead, if there is one, or show it as unknown, until you
restore it.

To add many materials at once, such as from a supplier's data sheets in a spreadsheet, see
[Importing](importing.md).
