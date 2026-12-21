import { readFileSync, writeFileSync } from 'node:fs';
import { fileIn, quote, readable, recipeLines, type Scenario } from './helpers.ts';

export const bodiesFiringsAndToolsScenarios: Scenario[] = [
  {
    name: 'Guard unsaved changes when switching recipes',
    async run(app) {
      await app.run(
        'click "Leach 4321"',
        'type "Notes" "Testing unsaved guard"',
        'click "Tenmoku"',
        'expect "Leach 4321 has changes that are not saved."',
        'click "Keep editing"',
        'expect "[textbox \\"Notes\\" = \\"Testing unsaved guard\\"]"',
        'click "Tenmoku"',
        'click "Discard changes"',
        'expect "[button \\"Tenmoku\\" (current)]"'
      );
    }
  },
  {
    name: 'Give recipes details and additions, then find them',
    async run(app) {
      await app.run(
        'click "Leach 4321"',
        'select "Type" "Glaze"',
        'type "Cone" "10"',
        'select "Atmosphere" "Reduction"',
        'select "Surface" "Satin"',
        'type "Tags" "base, production"',
        'click "Save"',
        'expect "[button \\"Save\\" (disabled)]" 10000',
        'click "New recipe"',
        'type "Recipe name" "Iron slip"',
        'select "Type" "Slip"',
        'type "Cone" "04-1"',
        ...recipeLines([
          ['EPK', '60'],
          ['Silica', '40'],
          ['Red Iron Oxide', '5']
        ]),
        'click "Move material 3 to additions"',
        'click "Save"',
        'expect "revision 1"',
        'type "Search recipes" "production"',
        'expect "[button \\"Leach 4321\\""',
        'expect not "[button \\"Iron slip\\""',
        'type "Search recipes" "^04"',
        'expect "[button \\"Iron slip\\""',
        'expect not "[button \\"Leach 4321\\""',
        'type "Search recipes" "nothing like this"',
        'expect "No recipe has nothing like this."',
        'type "Search recipes" ""',
        'select "Sort by" "Cone"',
        'expect "[button \\"Leach 4321\\""',
        'click "Iron slip"',
        'expect "[textbox \\"Addition 1\\" = \\"Red Iron Oxide\\"]"'
      );
    }
  },
  {
    name: 'Log a firing with a test bar and a photo',
    async run(app) {
      const photo = fileIn(app, 'tile.png');
      writeFileSync(
        photo,
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          'base64'
        )
      );
      await app.run(
        'click "Iron slip"',
        'click "Log a firing…"',
        'expect "# Iron slip"',
        'type "Cone" "04"',
        'select "Atmosphere" "Oxidation"',
        'check "Crazed"',
        'type "Dry length, mm" "95"',
        'type "Fired length, mm" "90"',
        'expect "| Total shrinkage | 10.0% |"',
        'click "Save"',
        'expect "revision 1" 10000',
        `pick ${quote(photo)}`,
        'click "Add photo…"',
        'expect "[image \\"Photo 1\\"]" 20000',
        'type "Caption for photo 1" "Front of the tile"',
        'click "Save"',
        'expect "revision 3" 10000',
        'expect "[image \\"Front of the tile\\"]"',
        'click "Recipes"',
        'expect "Firings (1)"'
      );
    }
  },
  {
    name: 'Copy clay data sheets, compare clays, formulate a clay body and zero-flux slip, and plot vitrification',
    async run(app) {
      await app.run(
        'click "Materials"',
        'click "New material"',
        'type "Material name" "Grolleg, lot 4"',
        'type "Start from a standard material" "Grolleg China Clay"',
        'click "Copy its analysis"',
        'expect "[select \\"Class\\" = \\"Kaolin\\"]"',
        'click "Save"',
        'expect "[button \\"Grolleg, lot 4\\" (current)]"',
        'click "New material"',
        'type "Material name" "OM-4, lot 2"',
        'type "Start from a standard material" "OM-4 Ball Clay"',
        'click "Copy its analysis"',
        'expect "[select \\"Class\\" = \\"Ball clay\\"]"',
        'click "Save"',
        'expect "[button \\"OM-4, lot 2\\" (current)]"',
        'click "Compare…"',
        'expect "# Compare materials"',
        'check "Grolleg, lot 4"',
        'expect "Data sheets"',
        'expect "Analysis, weight % of the raw material"',
        'click "Done"',
        'click "Recipes"',
        // Clay body with targets, water conversion, low-silica porcelain caution, and multi-cone vitrification curve.
        'click "New recipe"',
        'type "Recipe name" "Studio Porcelain"',
        'select "Type" "Clay body"',
        'select "Body" "Porcelain"',
        'select "Forming" "Throwing"',
        'type "Absorption aimed for, %, to" "1"',
        'type "Water to make it workable" "21"',
        'select "What the water is a share of" "% of the wet clay"',
        'expect "That is 26.6 g per 100 g dry"',
        ...recipeLines([
          ['EPK Kaolin', '50'],
          ['Custer Spar', '35'],
          ['Silica', '15']
        ]),
        'expect "Oxides, fired weight %"',
        'expect "Formula with Al₂O₃ = 1"',
        'expect "Plastic : non-plastic\\n  50 : 50"',
        'expect "tend to craze glazes"',
        'click "Save"',
        'expect "revision 1"',
        'click "Log a firing…"',
        'type "Cone" "5"',
        'type "Length between marks, mm" "100"',
        'type "Dry length, mm" "94"',
        'type "Fired length, mm" "89"',
        'type "Fired weight, g" "50"',
        'type "Weight after soaking, g" "51"',
        'click "Save"',
        'expect "revision 1" 10000',
        'click "Log a firing"',
        'type "Cone" "6"',
        'type "Length between marks, mm" "100"',
        'type "Dry length, mm" "94"',
        'type "Fired length, mm" "88"',
        'type "Fired weight, g" "50"',
        'type "Weight after soaking, g" "50.25"',
        'click "Save"',
        'expect "revision 1" 10000',
        'click "Recipes"',
        'click "Studio Porcelain"',
        'click "Firings (2)"',
        'expect "Inside the targets at cone 6."',
        'click "Recipes"',
        // Zero-flux slip with specific gravity water calculation and slip mix ageing steps.
        'click "New recipe"',
        'type "Recipe name" "Kiln Wash"',
        'select "Type" "Slip"',
        'type "Specific gravity" "1.45"',
        ...recipeLines([
          ['Kaolin (theoretical)', '50'],
          ['Silica', '50']
        ]),
        'expect "g water per 100 g dry"',
        'expect "Formula with Al₂O₃ = 1"',
        'expect "All fluxes\\n  0.0 mol%"',
        'expect not "Unknown material"',
        'click "Save"',
        'expect "revision 1"',
        'click "Log a mix…"',
        'expect "# Mix of Kiln Wash"',
        'type "Dry batch size" "2000"',
        'type "Water at the start (g)" "900"',
        'click "Add a step"',
        'type "Deflocculant added, step 1" "10"',
        'type "Specific gravity, step 1" "1.45"',
        'expect "| Deflocculant in all | 10.0 g (0.50% of the dry batch) |"',
        'expect "| Water in all | 900.0 g (45.00% of the dry batch) |"',
        'click "Save"',
        'expect "revision 1" 10000',
        'click "Recipes"'
      );
    }
  },
  {
    name: 'Cost a recipe, make a custom limit formula, fit a glaze to it, export logs, and run line and triaxial blends',
    async run(app) {
      const firingsCsv = fileIn(app, 'firings.csv');
      const mixesCsv = fileIn(app, 'mixes.csv');
      await app.run(
        'click "Settings"',
        'click "Copy Cone 6 (Digitalfire)"',
        'type "Name" "Cone 6, studio"',
        'click "Save limit formula"',
        'expect "[button \\"Cone 6, studio\\"" 10000',
        'type "Priced material 1" "EPK"',
        'type "Price 1" "0.5"',
        'type "Priced material 2" "Silica"',
        'type "Price 2" "0.3"',
        'click "Save prices"',
        'expect "Prices saved." 10000',
        `pick ${quote(firingsCsv)}`,
        'click "Export firing log as CSV…"',
        'expect "Saved firings.csv." 10000',
        `pick ${quote(mixesCsv)}`,
        'click "Export mix log as CSV…"',
        'expect "Saved mixes.csv." 10000'
      );
      await app.until(
        () => readable(firingsCsv) && readable(mixesCsv),
        10_000,
        'The firing and mix log CSV exports were not written'
      );
      const firingsText = readFileSync(firingsCsv, 'utf8');
      if (!firingsText.includes('Iron slip') || !firingsText.includes('Studio Porcelain')) {
        throw new Error('The firing log CSV export lacks expected firings');
      }
      const mixesText = readFileSync(mixesCsv, 'utf8');
      if (!mixesText.includes('Kiln Wash') || !mixesText.includes('Leach 4321')) {
        throw new Error('The mix log CSV export lacks expected mixes');
      }
      await app.run(
        'click "Back to recipes"',
        'click "Iron slip"',
        'expect "Costs $0.400 per kg dry"',
        'expect "without Red Iron Oxide"',
        'select "Compare with" "Cone 6, studio"',
        'expect "outside Cone 6, studio"',
        'select "Compare with" "No limit formula"',
        'click "Blend…"',
        'select "Second recipe" "Leach 4321"',
        'select "Steps" "3"',
        'expect "| Silica |"',
        'click "Save Iron slip 50 · Leach 4321 50 as a recipe"',
        'expect "Saved as recipes: Iron slip 50 · Leach 4321 50." 10000',
        'click "Triaxial of three"',
        'expect "# Triaxial blend"',
        'select "Steps along a side" "2 (6 tests)"',
        'expect "Parts of each material"',
        'click "Done"',
        'expect "[button \\"Iron slip 50 · Leach 4321 50\\""',
        // Fit a glaze to our custom limit formula and save as a new recipe.
        'click "Tenmoku"',
        'select "Compare with" "Cone 6, studio"',
        'click "Fit to a formula…"',
        'expect "# Fit Tenmoku to a formula"',
        'type "Also try" "Talc"',
        'click "Add"',
        'click "Fit"',
        'expect /Within Cone 6, studio\\.|As near/',
        'click "Save as a new recipe"',
        'expect "[button \\"Saved\\" (disabled)]" 10000',
        'click "Done"',
        'expect "[button \\"Tenmoku, fitted\\""'
      );
    }
  },
  {
    name: 'See what needs a look, and why in the list: a material no longer made, a glaze stated at another cone, and lead',
    async run(app) {
      await app.run(
        'click "Leach 4321"',
        'expect "Custer has not been made since 2023."',
        'expect "G-200 EU Feldspar · sold in the US · gram for gram"',
        'click "New recipe"',
        'type "Recipe name" "Low clear"',
        'select "Type" "Glaze"',
        'type "Cone" "6"',
        ...recipeLines([
          ['Ferro Frit 3134', '80'],
          ['Grolleg China Clay', '20']
        ]),
        'expect "This glaze’s chemistry looks more like a low-fire glaze than one for cone 6. A guide, not a test."',
        'click "Save"',
        'expect "revision 1"',
        'click "New recipe"',
        'type "Recipe name" "Old majolica"',
        ...recipeLines([
          ['Lead Bisilicate Frit (Potclays 2261)', '80'],
          ['Grolleg China Clay', '20']
        ]),
        'expect "Contains lead:"',
        'click "Save"',
        'expect "revision 1"',
        'click "New recipe"',
        'type "Recipe name" "Plain silica"',
        ...recipeLines([['Silica', '100']]),
        'click "Save"',
        'expect "revision 1"',
        'expect "[button \\"Low clear\\"] — Looks cooler than its cone"',
        'expect "[button \\"Old majolica\\"] — Lead"',
        'check /^Needs a look/',
        'expect "[button \\"Low clear\\""',
        'expect "[button \\"Old majolica\\""',
        'expect "[button \\"Leach 4321\\""',
        'expect not "[button \\"Plain silica\\""',
        'uncheck /^Needs a look/',
        'expect "[button \\"Plain silica\\""'
      );
    }
  },
  {
    name: 'Swap a material no longer made, say what brings its soda back, and save the result as a new recipe',
    async run(app) {
      await app.run(
        'click "Leach 4321"',
        // The note under the lines has one, and so does the formula panel, beside Fit.
        'click "Swap materials…" #1',
        'expect "Swap materials in Leach 4321"',
        'expect "[select \\"In place of Custer\\" = \\"G-200 EU Feldspar · sold in the US · gram for gram\\"]"',
        'select "In place of Custer" /^Potash Feldspar \\(Valentine Clays\\)/',
        'click "Suggest amounts"',
        'expect "Custer Spar gave soda (Na₂O): 0.062 in the unity formula." 10000',
        'click "Work it out"',
        'expect "Potash Feldspar (Valentine Clays) in place of Custer" 10000',
        'click "Save as a new recipe"',
        'expect "[button \\"Saved\\" (disabled)]" 10000',
        'click "Done"',
        'click "Leach 4321, swapped"',
        'expect "[textbox \\"Material 1\\" = \\"Potash Feldspar (Valentine Clays)\\"]"',
        'expect "[textbox \\"Material 2\\" = \\"Silica\\"]"',
        'expect not "Custer has not been made since 2023."'
      );
    }
  },
  {
    name: 'Swap Custer Spar in every recipe in one save, and see a fired body say it has not been fired since',
    async run(app) {
      await app.run(
        'click "Studio Porcelain"',
        'click "Swap Custer Spar in every recipe…"',
        'expect "# Swap a material in every recipe"',
        'expect /## Recipes that use Custer Spar \\([2-9]\\)/',
        'check "Gram for gram"',
        'click "Work them out"',
        'expect /\\[button "Save [2-9] recipes"\\]/ 30000',
        'click /^Save [2-9] recipes$/',
        'expect "with G-200 EU Feldspar in place of Custer Spar, each as a new revision." 10000',
        'expect "Test fire before making them in quantity"',
        'click "Done"',
        'expect "[textbox \\"Material 2\\" = \\"G-200 EU Feldspar\\"]"',
        // Fired twice at revision 1; now at revision 2, with other materials.
        'expect "Not fired since its materials changed. The firing log’s last is of revision 1" 10000',
        'expect "[button \\"Studio Porcelain\\" (current)] — Not fired since its materials changed"'
      );
    }
  },
  {
    name: 'Keep a list of what is on hand, and match a recipe with only those materials',
    async run(app) {
      const add = (material: string) => [`type "Add a material" ${quote(material)}`, 'click "Add to the list"'];
      await app.run(
        'click "Settings"',
        ...add('Silica'),
        ...add('Whiting'),
        ...add('EPK Kaolin'),
        ...add('Minspar 200'),
        ...add('Talc'),
        'click "Save On hand"',
        'expect "On hand saved." 10000',
        'click "Back to recipes"',
        // Since the last scenario, Leach 4321 has G-200 EU Feldspar, which is not on hand.
        'click "Leach 4321"',
        'click "Match with what I have…"',
        'expect "# Match Leach 4321 with what is on hand"',
        'expect "[select \\"How the match uses Minspar 200\\" = \\"May use\\"]"',
        'click "Match"',
        'expect "This matches the fired oxides only: test a small batch first." 30000',
        'expect /G-200 EU Feldspar [\\d.]+ → 0/',
        'click "Save as a new recipe"',
        'expect "[button \\"Saved\\" (disabled)]" 10000',
        'click "Done"',
        'click "Leach 4321, matched"',
        'expect "= \\"Minspar 200\\"]"',
        'expect not "= \\"G-200 EU Feldspar\\"]"'
      );
    }
  },
  {
    name: 'Replace the lead in an old glaze on a lead-free frit sold where the works buys, and save it as a new recipe',
    async run(app) {
      await app.run(
        // Made in the scenario on what needs a look: Lead Bisilicate Frit 80, Grolleg China Clay 20, and no cone.
        'click "Old majolica"',
        'expect "Contains lead:"',
        // One under the note, and one beside Fit, Swap and Match.
        'click "Replace lead…" #1',
        'expect "# Replace the lead in Old majolica"',
        'expect "[select \\"Fired to cone\\" = \\"04\\"]"',
        'select "Materials sold in" "The UK"',
        'expect /\\(\\d+% boron, B₂O₃\\) · sold in [^\\n]*the UK/ 10000',
        'expect not "Finding the frits…"',
        'click "Replace lead"',
        'expect "Having no lead does not by itself make a glaze safe with food; that depends on the whole formula and the firing." 30000',
        'expect "Lead Bisilicate Frit (Potclays 2261) 80 → 0"',
        'expect "Using or saving it sets the recipe’s cone to 04."',
        'click "Save as a new recipe"',
        'expect "[button \\"Saved\\" (disabled)]" 10000',
        'click "Done"',
        'click "Old majolica, lead replaced"',
        'expect "[textbox \\"Cone\\" = \\"04\\"]"',
        'expect "[textbox \\"Material 2\\""',
        'expect not "Contains lead:"'
      );
    }
  },
  {
    name: 'Make a new recipe from a unity formula pasted from a paper, from every material sold in the US, and save it',
    async run(app) {
      await app.run(
        'click "From a formula…"',
        'expect "# New recipe from a formula"',
        'type "Paste from another app" "K2O 0.20  Na2O 0.10  CaO 0.60  MgO 0.10  Al2O3 0.40  SiO2 3.20"',
        'click "Fill in from the pasted text"',
        'expect "Filled in 6 oxides."',
        'expect "[textbox \\"Calcium (CaO)\\" = \\"0.6\\"]"',
        'expect "The fluxes add up to 1.00."',
        'select "Fired to cone" "6"',
        'check /^Every material/',
        'select "Materials sold in" "The US"',
        'expect /It chooses among \\d+ materials sold there/',
        'click "Make the recipe"',
        'expect "This matches the fired oxides only: test a small batch first." 30000',
        'expect /(Close|Fair): /',
        'expect "KNaO (potash and soda together)"',
        'type "Name" "Paper satin"',
        'click "Save as a new recipe"',
        'expect "[button \\"Saved\\" (disabled)]" 10000',
        'click "Done"',
        'click "Paper satin"',
        'expect "[textbox \\"Cone\\" = \\"6\\"]"',
        'expect "Made from the unity formula Na₂O 0.100 · K₂O 0.200 · MgO 0.100 · CaO 0.600 · Al₂O₃ 0.400 · SiO₂ 3.200."',
        'expect "[textbox \\"Material 2\\""'
      );
    }
  }
];
