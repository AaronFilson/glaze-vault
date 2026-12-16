// Materials the catalog lists as no longer made, hard to get or historical, below a recipe's lines,
// each with what is used in its place and where that is sold (ADR 41).
import { Icon } from '../Icon';
import { marketsWords, statusWords, type OldMaterial } from '../recipeNotes';

export function OldMaterials({ old }: { old: OldMaterial[] }) {
  if (!old.length) return null;
  return (
    <div className="old-materials" role="note" aria-label="Materials to look at">
      {old.map((material) => (
        <div key={material.material} className="old-material">
          <p>
            <Icon name="alert" size={14} />
            <span>
              <strong>{material.material}</strong> {statusWords(material)}.
              {material.substitutes.length > 0 &&
                (material.substitutes.length > 1 ? ' Used in its place now:' : ' Used in its place now: ')}
              {material.substitutes.length === 1 && <Substitute substitute={material.substitutes[0]} />}
            </span>
          </p>
          {material.substitutes.length > 1 && (
            <ul>
              {material.substitutes.map((substitute) => (
                <li key={substitute.name}>
                  <Substitute substitute={substitute} />
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

function Substitute({ substitute }: { substitute: OldMaterial['substitutes'][number] }) {
  return (
    <>
      {substitute.name}
      <span className="substitute-about">
        {substitute.regions.length > 0 && ` · sold in ${marketsWords(substitute.regions)}`}
        {substitute.like ? ' · gram for gram' : ' · not like for like: work its amount out again'}
      </span>
    </>
  );
}
