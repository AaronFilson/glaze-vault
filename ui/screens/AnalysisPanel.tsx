import { useId } from 'react';
import { bodyChemistry, PORCELAIN_SILICA, type BodyMakeup } from '../body';
import { GROUP_TITLES, oxideLabel, oxidesByGroup, segerColumns, type AdditionsPart, type Analysis } from '../chemistry';
import { FORMULA_LAYOUTS, saveFormulaView, useFormulaView, type FormulaLayout } from '../formulaView';
import { Icon } from '../Icon';
import type { BodyClass } from '../recipeFields';
import type { RecipeNotes } from '../recipeNotes';

/**
 * The unity formula and what follows from it, or for a clay body its oxide percentages, a formula
 * with alumina as one, and what its materials are: plastic or not, and added silica. Used on
 * screen and on the printed recipe. Under the formula, what needs a look: lead, barium, and
 * whether the chemistry looks like another firing than the recipe's cone (ADR 41).
 */
export function AnalysisPanel({
  analysis,
  body = false,
  makeup = null,
  bodyClass,
  notes = null,
  onReplaceLead,
  paper = false
}: {
  analysis: Analysis;
  body?: boolean;
  makeup?: BodyMakeup | null;
  bodyClass?: BodyClass;
  notes?: Pick<RecipeNotes, 'lead' | 'barium' | 'cone'> | null;
  /** Opens Replace lead, offered under the note that the recipe contains lead (ADR 41). */
  onReplaceLead?: () => void;
  /** On the printed recipe: the formula as chosen, without the choices. */
  paper?: boolean;
}) {
  if (!analysis) {
    return (
      <div className="empty">
        <Icon name={body ? 'brick' : 'flask'} size={28} />
        <p className="hint">Add materials and amounts to see {body ? 'the chemistry' : 'the unity formula'}.</p>
      </div>
    );
  }
  const formulaNotes = (apart: boolean) =>
    notes && (
      <FormulaNotes
        notes={notes}
        body={body}
        paper={paper}
        apart={apart}
        onReplaceLead={paper ? undefined : onReplaceLead}
      />
    );
  // Lead and barium do not wait on the formula: a material it cannot read leaves them to say.
  if (!analysis.result) {
    return (
      <>
        <p className="error">{analysis.problem}</p>
        {formulaNotes(false)}
      </>
    );
  }
  const { result, additions } = analysis;
  const apart = additions && !additions.counted;
  return (
    <>
      {body ? (
        <BodyTables analysis={analysis} apart={!!apart} />
      ) : (
        result.umf && <UnityFormula umf={result.umf} apart={!!apart} paper={paper} />
      )}
      {formulaNotes(!!apart && additions.lines.length > 0)}
      <dl className="facts">
        {result.siAlRatio !== null && (
          <>
            <dt>SiO₂ : Al₂O₃</dt>
            <dd>{result.siAlRatio.toFixed(2)}</dd>
          </>
        )}
        {body && <BodyFacts analysis={analysis} makeup={makeup} />}
        {result.expansion !== null && (
          <>
            <dt>Expansion</dt>
            <dd>{result.expansion.toFixed(2)} × 10⁻⁶/°C</dd>
          </>
        )}
        <dt>Loss on ignition</dt>
        <dd>{result.loi.toFixed(1)}%</dd>
      </dl>
      {body && result.expansion !== null && (
        <p className="hint">
          The expansion counts every oxide as glass. A body keeps some of its silica as quartz, and may grow cristobalite,
          which expand far more, so its real expansion is higher: compare bodies with it, but test glaze fit.
        </p>
      )}
      {body && makeup && makeup.unknown.length > 0 && (
        <p className="hint">
          {listOf(makeup.unknown)} {makeup.unknown.length > 1 ? 'have' : 'has'} no class, so{' '}
          {makeup.unknown.length > 1 ? 'they count' : 'it counts'} as not plastic. Give your materials a class under
          Materials.
        </p>
      )}
      {body && makeup && bodyClass === 'porcelain' && !makeup.unknown.length && makeup.silica < PORCELAIN_SILICA && (
        <p className="hint">
          Porcelains with less than about {PORCELAIN_SILICA}% added silica tend to craze glazes. Test glaze fit.
        </p>
      )}
      {analysis.noOxides.length > 0 && (
        <p className="hint">
          {listOf(analysis.noOxides)} {analysis.noOxides.length > 1 ? 'add' : 'adds'} no oxides, so{' '}
          {analysis.noOxides.length > 1 ? 'they are' : 'it is'} left out of the {body ? 'chemistry' : 'unity formula'}.{' '}
          {analysis.noOxides.length > 1 ? 'They still count' : 'It still counts'} in the batch.
        </p>
      )}
      {result.warnings.length > 0 && (
        <ul className="warnings">
          {result.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
      {additions && <Additions additions={additions} body={body} paper={paper} />}
      {body && result.umf && (
        <details className="no-print">
          <summary>Unity formula</summary>
          <UnityFormula umf={result.umf} apart={!!apart} paper={paper} />
        </details>
      )}
    </>
  );
}

type Calculated = Extract<Analysis, { result: object }>;

/**
 * Lead and barium, as Glazecalc words them, and the cone check: a note that the chemistry looks like
 * another firing, with that it is a guide and not a test, or quietly, why a glaze is not judged.
 */
function FormulaNotes({
  notes,
  body,
  paper,
  apart,
  onReplaceLead
}: {
  notes: Pick<RecipeNotes, 'lead' | 'barium' | 'cone'>;
  body: boolean;
  paper: boolean;
  /** The formula shown keeps additions apart, which lead and barium count: the fired ware has them. */
  apart: boolean;
  onReplaceLead?: () => void;
}) {
  const { lead, barium, cone } = notes;
  if (!lead && !barium && !cone) return null;
  const it = body ? 'it' : 'this glaze';
  const inFormula = apart ? 'in the unity formula with the additions counted' : 'in the unity formula';
  const [headline, ...why] = cone?.sentences ?? [];
  return (
    <div className="formula-notes">
      {lead && (
        <p className="caution-note">
          <strong>Contains lead:</strong> PbO {lead.unity < 0.0005 ? 'under 0.001' : lead.unity.toFixed(3)}{' '}
          {inFormula} ({lead.percent < 0.5 ? 'under 1%' : `${lead.percent.toFixed(0)}%`} of the fired{' '}
          {body ? 'recipe' : 'glaze'}). Lead can leach from fired ware into food and drink, and only a laboratory
          leach test of the fired piece can tell whether {it} does; a calculation cannot. Use it only where it never
          touches food or drink, or replace the lead.
        </p>
      )}
      {lead && onReplaceLead && (
        <button type="button" className="lead-button" onClick={onReplaceLead}>
          <Icon name="shield" size={14} />
          Replace lead…
        </button>
      )}
      {barium && (
        <p className="caution-note">
          <strong>Contains barium:</strong> BaO {barium.unity.toFixed(2)} {inFormula}.{' '}
          {barium.likely
            ? 'Digitalfire says “any glaze that has 0.4 BaO would be off-the-scale for potential to leach”, so this one is likely to leach barium from fired ware into food and drink. Use it only where it never touches food or drink, unless a laboratory leach test of the fired piece shows it does not.'
            : 'Barium can leach from fired ware into food and drink, more so from a matte or underfired glaze; Digitalfire says “any glaze that has 0.4 BaO would be off-the-scale for potential to leach”. Only a laboratory leach test of the fired piece can tell whether this glaze does: have one done before using it where it touches food or drink.'}
        </p>
      )}
      {cone && cone.verdict === 'skipped' && <p className="hint cone-note">{cone.sentences.join(' ')}</p>}
      {cone && cone.verdict !== 'skipped' && (
        <div className="cone-note">
          <p>
            <Icon name="flame" size={14} />
            <span>
              {headline} <em>A guide, not a test.</em>
            </span>
          </p>
          {why.length > 0 &&
            (paper ? (
              <p className="hint">{why.join(' ')}</p>
            ) : (
              <details>
                <summary>Why</summary>
                <p className="hint">{why.join(' ')}</p>
              </details>
            ))}
        </div>
      )}
    </div>
  );
}

/** The unity formula under its heading, as the person reads it on this computer: by group (UMF),
 * or in Seger's columns. */
function UnityFormula({ umf, apart, paper }: { umf: Record<string, number>; apart: boolean; paper: boolean }) {
  const { layout } = useFormulaView();
  return (
    <>
      <div className="formula-head">
        <h2>
          <Icon name="flask" />
          Unity formula
        </h2>
        {!paper && <LayoutSwitch layout={layout} />}
      </div>
      {apart && <p className="hint formula-of">The base alone, without its additions.</p>}
      {layout === 'seger' ? <SegerTable umf={umf} /> : <UnityTables umf={umf} />}
    </>
  );
}

/** UMF or Seger, as two small buttons beside the heading. Not on paper, which prints the one chosen. */
function LayoutSwitch({ layout }: { layout: FormulaLayout }) {
  const name = useId();
  return (
    <fieldset className="segmented small">
      <legend className="visually-hidden">Show the unity formula as</legend>
      {FORMULA_LAYOUTS.map((option) => (
        <label
          key={option.value}
          className={option.value === layout ? 'chosen' : undefined}
          data-tip={option.tip}
          data-tip-side="left"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === layout}
            onChange={() => saveFormulaView({ layout: option.value })}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

function UnityTables({ umf }: { umf: Record<string, number> }) {
  const groups = oxidesByGroup({ umf });
  return (
    <>
      {(Object.keys(groups) as (keyof typeof groups)[])
        .filter((group) => groups[group].length)
        .map((group) => (
          <table key={group} className="umf">
            <caption>{GROUP_TITLES[group]}</caption>
            <tbody>
              {groups[group].map(([oxide, moles]) => (
                <tr key={oxide}>
                  <th scope="row">{oxideLabel(oxide)}</th>
                  <td className="num">{moles.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
    </>
  );
}

/** Seger's way: the amount before each oxide, the three groups side by side, and their totals, the
 * fluxes' being 1. */
function SegerTable({ umf }: { umf: Record<string, number> }) {
  const columns = segerColumns({ umf });
  const rows = Math.max(...columns.map((column) => column.oxides.length));
  return (
    <table className="seger">
      <caption>Seger formula</caption>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key} scope="col">
              <span className="seger-group">{column.title}</span>
              <span className="seger-label">{column.label}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, row) => (
          <tr key={row}>
            {columns.map((column) => {
              const cell = column.oxides[row];
              return (
                <td key={column.key}>
                  {cell && (
                    <>
                      <span className="num">{cell[1].toFixed(3)}</span> {oxideLabel(cell[0])}
                    </>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          {columns.map((column) => (
            <td key={column.key}>
              <span className="visually-hidden">{column.label} in all: </span>
              <span className="num">{column.total.toFixed(3)}</span>
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}

/** The additions on top of the base: what they are, whether the formula counts them, and when it
 * does not, the oxides they bring on its scale. */
function Additions({ additions, body, paper }: { additions: AdditionsPart; body: boolean; paper: boolean }) {
  const { counted, lines, oxides, noOxides, problems } = additions;
  const formula = body ? 'chemistry' : 'unity formula';
  const heading = useId();
  return (
    <section className="additions-part" aria-labelledby={heading}>
      <h3 id={heading}>
        <Icon name="plus" size={14} />
        Additions
      </h3>
      <ul className="addition-lines">
        {lines.map((line, i) => (
          <li key={i}>
            <span>{line.material}</span>
            <span className="num">{Number.isFinite(line.amount) ? line.amount : '—'}</span>
          </li>
        ))}
      </ul>
      {!paper && (
        <label className="check">
          <input
            type="checkbox"
            checked={counted}
            onChange={(e) => saveFormulaView({ additions: e.target.checked ? 'counted' : 'apart' })}
          />
          Count them in the {formula}
        </label>
      )}
      <p className="hint">
        {counted
          ? `Counted in the ${formula} at their weight in the batch.`
          : `On top of the base, and not in the ${formula} above.`}
      </p>
      {!counted && oxides.length > 0 && (
        <table className="umf">
          <caption>What they add, on the formula’s scale</caption>
          <tbody>
            {oxides.map(([oxide, moles]) => (
              <tr key={oxide}>
                <th scope="row">{oxideLabel(oxide)}</th>
                <td className="num">+{moles.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!counted && noOxides.length > 0 && (
        <p className="hint">
          {listOf(noOxides)} {noOxides.length > 1 ? 'add' : 'adds'} no oxides.
        </p>
      )}
      {!counted && problems.length > 0 && (
        <ul className="warnings">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BodyTables({ analysis, apart }: { analysis: Calculated; apart: boolean }) {
  const body = bodyChemistry(analysis.result);
  return (
    <>
      <h2>
        <Icon name="brick" />
        Chemistry
      </h2>
      {apart && <p className="hint formula-of">The base alone, without its additions.</p>}
      <table className="umf">
        <caption>Oxides, fired weight %</caption>
        <tbody>
          {body.percent.map(([oxide, percent]) => (
            <tr key={oxide}>
              <th scope="row">{oxideLabel(oxide)}</th>
              <td className="num">{percent.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {body.alumina && (
        <table className="umf">
          <caption>Formula with Al₂O₃ = 1</caption>
          <tbody>
            {body.alumina.map(([oxide, moles]) => (
              <tr key={oxide}>
                <th scope="row">{oxideLabel(oxide)}</th>
                <td className="num">{moles.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function BodyFacts({ analysis, makeup }: { analysis: Calculated; makeup: BodyMakeup | null }) {
  const body = bodyChemistry(analysis.result);
  return (
    <>
      {makeup && (
        <>
          <dt>Plastic : non-plastic</dt>
          <dd>
            {Math.round(makeup.plastic)} : {Math.round(100 - makeup.plastic)}
          </dd>
          <dt>Added silica</dt>
          <dd>{makeup.silica.toFixed(1)}%</dd>
        </>
      )}
      <dt>KNaO</dt>
      <dd>{body.knaoMol.toFixed(1)} mol%</dd>
      <dt>All fluxes</dt>
      <dd>{body.fluxMol.toFixed(1)} mol%</dd>
      <dt>Fe₂O₃ + TiO₂</dt>
      <dd>{body.ironTitania.toFixed(2)}%</dd>
    </>
  );
}

/** "A", "A and B", "A, B and C" */
function listOf(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
