import { Icon } from '../Icon';

/** The app's mark and name, at the top of the cards shown before the vault opens. */
export function CardBrand() {
  return (
    <div className="card-brand" aria-hidden="true">
      <span className="brand-mark large">
        <Icon name="vault" size={24} />
      </span>
      Glaze Vault
    </div>
  );
}
