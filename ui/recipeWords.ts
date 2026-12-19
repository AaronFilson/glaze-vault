// The core's recipe messages in English (docs/adr/0041-recipe-tools-from-the-core.md): what a swap's
// suggested amounts changed, the cautions they raise, and why they could not be worked out, as Glazecalc
// words them (its client/public/i18n/recipe/en.json). The catalog's English covers the chemistry's own
// warnings, not the recipe tools'. The cone check's are in recipeNotes.ts.
import { paramsText } from '@glazecalc/catalog/locale';
import type { Caution, RecipeMessage } from '@glazecalc/core/recipe';
import { oxideLabel } from './chemistry';
import { listOf } from './recipeNotes';

const WORDS: Record<string, string> = {
  'checks.boronLowFire': 'This has more boron ({boron}) than most cone 06-04 glazes.',
  'checks.boronLowFireProbably': 'It will probably melt early and run, so leave a wider foot.',
  'checks.boronLowFireTends': 'It tends to melt early and run, so leave a wider foot.',
  'checks.boronLowFireEffects':
    'It may pinhole or blister, turn milky blue-white where thick, and wear less well. More kaolin and silica steady it.',
  'checks.boronMidFire': 'This is a lot of boron for cone 6 ({boron}; industry counts {high} as high).',
  'checks.boronMidFireSet': 'This is a lot of boron for cone 6 ({boron}; this limit set counts {high} as high).',
  'checks.boronHighFire': 'This is a lot of boron for cone 10 ({boron}; this limit set counts {high} as high).',
  'checks.boronMidFireProbably':
    'Glazes like this will probably run, go milky or streaky, and may craze or wear less well.',
  'checks.boronMidFireTends': 'Glazes like this tend to run, go milky or streaky, and may craze or wear less well.',
  'checks.boronMidFireFix': 'Use just enough boron to melt; kaolin and silica steady it.',
  'checks.boronShort': 'This has less boron ({boron}) than glazes usually need at this firing (about {needed}).',
  'checks.boronShortEffects':
    'It may not melt fully, coming out stiff, dry or pinholed. Test it; if it is underfired, a hotter firing or a little more base frit helps.',
  'checks.aluminaLow': 'There is very little alumina here ({alumina}).',
  'checks.aluminaLowProbably':
    'It will probably be a glossy glaze that runs, may grow crystals or cloud as it cools, and is softer and less durable.',
  'checks.aluminaLowTends':
    'It tends to be a glossy glaze that runs, may grow crystals or cloud as it cools, and is softer and less durable.',
  'checks.aluminaLowFix': 'More kaolin, or a frit with more alumina, usually fixes it.',
  'checks.aluminaHigh': 'There is a lot of alumina for the silica (silica to alumina {ratio}:1).',
  'checks.aluminaHighEffects': 'It may not melt fully and can come out dry or matte, with pinholes or bare patches.',
  'checks.aluminaHighLowFire':
    'At cone 06-02 a matte like this is often under-melted, so test it before using it for food.',
  'checks.aluminaHighFix': 'More flux or less kaolin brings back the gloss.',
  'checks.boronBlue':
    'Lots of calcium with lots of boron tends to go milky blue-white where the glaze pools (\"boron blue\").',
  'checks.boronBlueFix': 'Less calcium, more kaolin or faster cooling usually clears it.',
  'checks.boronBlueFixPink': 'More kaolin or faster cooling usually clears it.',
  'checks.alkali': 'This has a lot of soda and potash ({alkali}). Colours will be bright (copper turns turquoise).',
  'checks.alkaliProbably':
    'But it will probably craze, sometimes weeks later, and has a softer surface that can leach: fine for decorative pieces, not for food surfaces.',
  'checks.alkaliTends':
    'But it tends to craze, sometimes weeks later, and has a softer surface that can leach: fine for decorative pieces, not for food surfaces.',
  'checks.alkaliFix': 'Trading some for calcium, magnesium, boron or lithium reduces crazing.',
  'checks.magnesia': 'Magnesia ({magnesia}) does not melt at cone 06-04.',
  'checks.magnesiaProbably': 'It will probably make the glaze stiffer, more matte and opaque, and can make it crawl.',
  'checks.magnesiaTends': 'It tends to make the glaze stiffer, more matte and opaque, and can make it crawl.',
  'checks.magnesiaNote': 'It mutes chrome-tin pinks, though it does help against crazing.',
  'checks.zincChrome':
    'Zinc turns chrome greens brown and spoils chrome-tin pinks; Mason says no zinc with these stains. Leave the zinc out, or use a stain made for zinc glazes.',
  'checks.zincIron': 'Zinc can muddy iron colours. For clean ambers and honey browns, test a version without zinc.',
  'checks.zincCopper':
    'Zinc shifts copper colour, often bluer or brighter rather than green. Test before relying on it.',
  'checks.zincLowFire':
    'Cooler than about cone 03, zinc ({zinc}) does little melting. It may crawl or pinhole and give a matte or crystal surface; calcined zinc crawls less.',
  'checks.barium':
    'This has barium oxide (BaO) {barium} in the unity formula. Barium is toxic, and it can leach from fired ware into food and drink, more so from a matte or underfired glaze.',
  'checks.bariumLikely':
    'Digitalfire says “any glaze that has 0.4 BaO would be off-the-scale for potential to leach”: use it only where it never touches food or drink, unless a laboratory leach test of the fired piece shows it does not.',
  'checks.bariumTends':
    'Only a laboratory leach test of the fired piece can tell whether it does: have one done before using it where it touches food or drink.',
  'checks.whiting': 'Whiting barely melts at cone 06-04 and gives off gas as it breaks down.',
  'checks.whitingProbably': 'At {percent}% it will probably pinhole or blister and come out dry, matte or chalky.',
  'checks.whitingTends': 'At {percent}% it tends to pinhole or blister and come out dry, matte or chalky.',
  'checks.whitingFix':
    'Calcium from a frit or from wollastonite avoids both. (5% is this app’s guideline; no published limit gives one.)',
  'checks.fluorine':
    '{name} releases fluorine as it fires. Vent the kiln well, or use a material without fluorine in its place.',
  'checks.clayLow': 'This has only {clay}% raw clay.',
  'checks.clayLowWas': 'This has only {clay}% raw clay; the old recipe had {was}%.',
  'checks.clayNone': 'This has no raw clay.',
  'checks.clayNoneWas': 'This has no raw clay; the old recipe had {was}%.',
  'checks.clayLowFix':
    'Without clay a glaze settles hard in the bucket and dusts off the pot before firing. Add 1-2% bentonite to keep it suspended, or keep some clay and accept a slightly different match.',
  'checks.clayHigh': 'Over 20% raw clay ({clay}%) shrinks a lot as the glaze dries.',
  'checks.clayHighProbably': 'It will probably crack on the pot and crawl into bare patches in the kiln.',
  'checks.clayHighTends': 'It tends to crack on the pot and crawl into bare patches in the kiln.',
  'checks.clayHighFix':
    'Swap part of it for calcined kaolin (about 12% less by weight), keeping about 15-20% raw so the glaze stays suspended.',
  'checks.soluble':
    '{name} dissolves in water, which makes it a poor glaze material: it soaks into the pot and changes as the glaze stands. Frits carry the same oxides without dissolving.',
  'checks.boronFrit':
    'A calcium borate frit is normally a small boron top-up, not a base (one seller says 10% at most). As the main frit, expect a runny glaze that may turn milky or blue-white and grow crystals in the bucket. Use a borosilicate base frit and keep this one small.',
  'checks.lowExpansionFrit':
    'Low-expansion frits are craze cures, used at about 5-10%. As the main frit the glaze may not melt fully at cone 06-02 and can look dull; where it does melt, it may shiver, throwing sharp flakes off rims.',
  'checks.alkaliFrit':
    'A high-alkaline frit as the main flux gives bright colour but a soft, fluid glaze that crazes on almost any clay: good for crackle and raku, not for food surfaces.',
  'checks.expansionRises': 'Its calculated expansion rises from {was} to {now}.',
  'checks.expansionRisesProbably':
    'If the old glaze only just fitted your clay, this one will probably craze, sometimes weeks later.',
  'checks.expansionRisesMay': 'If the old glaze only just fitted your clay, this one may craze, sometimes weeks later.',
  'checks.expansionRisesFix':
    'Crazing weakens pots and is not advised on food surfaces. Swapping some soda and potash for lower-expansion fluxes (boron, lithium, magnesium or calcium) lowers the thermal expansion; adding silica is sometimes suggested, but sources disagree.',
  'checks.expansionFalls':
    'Its calculated expansion falls from {was} to {now}. A little lower usually resists crazing better.',
  'checks.expansionFallsProbably': 'Much lower will probably shiver, with sharp flakes off rims and edges.',
  'checks.expansionFallsCan': 'Much lower can shiver, with sharp flakes off rims and edges.',
  'checks.expansionFallsTest': 'Test it on your own clay.',
  'checks.manyMaterials':
    'This recipe has {count} base {materials}. Most published glazes have 4 to 6, and fewer than 1 in 25 have 8 or more; each one is another material to buy, store and weigh.',
  'checks.smallAmount':
    '{name} is {percent}% of the batch, {percent} g in a 100 g test: weigh it on a scale that reads {reads} g or better, or leave it out.',
  'pool.changed': '{name} {from} → {to}',
  'pool.added': '{name} {amount}, new',
  'pool.why.rawClay':
    'raw clay shrinks as the glaze dries, and much of it can crack on the pot and crawl in the kiln; calcined kaolin can make up the rest',
  'lead.why.rawCalcium':
    'this app’s own guideline for raw whiting and dolomite at low fire, where they barely melt and give off gas',
  'lead.why.lowExpansion': 'low-expansion frits are craze cures, used at about 5 to 10%',
  'lead.why.boronFrit': 'a calcium borate frit is a boron top-up, not a base',
  'lead.why.zinc': 'raw zinc oxide’s melting power drops quickly above about 5%, and it can crawl',
  'lead.baseDoingLittle':
    'The match uses only {percent}% of {base}: at this firing the other materials do most of the melting, so the choice of base frit matters little here.',
  'lead.antimony':
    'Antimony gives Naples yellow only with lead: without it the yellow will not form. Use a commercial yellow stain rated for your cone.',
  'lead.chrome':
    'Red, orange or yellow from chrome comes from lead; without it chrome turns green. Use a stain rated for your cone for those colours.',
  'lead.copper': 'Copper turns bluer, toward turquoise, without lead.',
  'lead.manganese': 'Manganese turns plum or violet rather than brown.',
  'lead.iron': 'An iron honey glaze is less warm without lead, and can turn olive.',
  'no-frit': 'That lead-free frit is not among the materials offered: choose another.',
  'shelf.empty': 'There are no materials on hand to match with.',
  'solve.unknownOxide': '{oxide} is not an oxide Glaze Vault knows.',
  'solve.together': 'Give potash (K₂O) and soda (Na₂O) apart, not together as KNaO.',
  'solve.badAmount': 'The amount of {oxide} is not a number of 0 or more.',
  'solve.noMaterials': 'Add at least one material to make the recipe from.',
  'solve.noFlux': 'The formula needs at least one flux, such as CaO, K₂O or Na₂O.',
  'solve.noFlux.offered':
    'None of these materials has a flux, such as CaO, K₂O or Na₂O, so no glaze can be made of them.',
  'solve.noFlux.recipe': 'The recipe has no flux, such as CaO, K₂O or Na₂O, so it has no unity formula to match.',
  'solve.noMatch': 'None of these materials has any of the target’s oxides.'
};

/** A message of the core's recipe tools in English, its figures written out. */
export function recipeWords(message: { code: string; params?: RecipeMessage['params'] }): string {
  const params = paramsText(message) as Record<string, unknown>;
  let key = message.code;
  if (key === 'solve.noFlux' && (params.of === 'offered' || params.of === 'recipe')) key += `.${String(params.of)}`;
  if (key === 'checks.manyMaterials') params.materials = Number(params.count) === 1 ? 'material' : 'materials';
  if (key === 'solve.badAmount' && typeof params.oxide === 'string') params.oxide = oxideLabel(params.oxide);
  const template = WORDS[key];
  if (template === undefined) return message.code;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''));
}

/** A caution's sentences as one paragraph. */
export function cautionWords(caution: Caution): string {
  return caution.sentences.map(recipeWords).join(' ');
}

/** Whether the core's recipe tools have English for a code, for the tests. */
export const hasWords = (code: string): boolean => Object.hasOwn(WORDS, code);

const OXIDE_NAMES: Record<string, string> = {
  K2O: 'potash',
  Na2O: 'soda',
  Li2O: 'lithium',
  CaO: 'calcium',
  MgO: 'magnesium',
  BaO: 'barium',
  SrO: 'strontium',
  ZnO: 'zinc',
  PbO: 'lead',
  B2O3: 'boron',
  Al2O3: 'alumina',
  SiO2: 'silica',
  P2O5: 'phosphorus',
  Fe2O3: 'iron',
  TiO2: 'titanium',
  ZrO2: 'zirconium',
};

/** An oxide as Glazecalc names it in a swap: "soda (Na₂O)", or its formula where it has no common name. */
export function oxideWords(oxide: string): string {
  const name = OXIDE_NAMES[oxide];
  return name ? `${name} (${oxideLabel(oxide)})` : oxideLabel(oxide);
}

/** What a material does in a suggestion: "all the potash (K₂O), most of the soda (Na₂O) and 59% of the
 * alumina (Al₂O₃)", its three largest shares. */
export function suppliesWords(supplies: { oxide: string; share: number }[]): string {
  if (!supplies.length) return 'a little of the whole';
  return listOf(
    supplies
      .slice(0, 3)
      .map(({ oxide, share }) =>
        share >= 0.97
          ? `all the ${oxideWords(oxide)}`
          : share >= 0.75
            ? `most of the ${oxideWords(oxide)}`
            : `${Math.round(share * 100)}% of the ${oxideWords(oxide)}`
      )
  );
}
