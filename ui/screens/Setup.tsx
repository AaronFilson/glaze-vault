import { useState } from 'react';
import { api, errorText } from '../api';
import { Icon } from '../Icon';
import { CardBrand } from './CardBrand';
import { NewPassword } from './NewPassword';

export function Setup({
  notice,
  onCreated,
  onRestore,
  onJoin,
  onDemo,
  demoAvailable = false,
  backupsOnPhone = false,
  phone = false
}: {
  notice?: string;
  /** On a phone or tablet, whose own vault this is to be. */
  phone?: boolean;
  /** Backups this phone's own vault left, as after the phone was restored from its own backup. */
  backupsOnPhone?: boolean;
  /** Review builds only: offer a one-tap local sample vault without setup. */
  demoAvailable?: boolean;
  onCreated: (words: string[]) => void;
  onRestore: () => void;
  onJoin: () => void;
  onDemo?: () => void;
}) {
  const [password, setPassword] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) return;
    setBusy(true);
    setError('');
    try {
      onCreated(await api.create(password));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const openDemo = async () => {
    setBusy(true);
    setError('');
    try {
      await api.openDemoVault();
      onDemo?.();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <main className="center">
      <form className="card" onSubmit={create}>
        <CardBrand />
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        <h1>Set up your vault</h1>
        <p>
          Glaze Vault keeps your recipes encrypted on this {phone ? 'device' : 'computer'}. Choose a password: you
          will type it each time you open the vault.
        </p>
        <NewPassword label="Password" onChange={setPassword} />
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" className="primary" disabled={!password || busy}>
          <Icon name="shield" />
          {busy ? 'Creating your vault…' : 'Create vault'}
        </button>
        <button type="button" className="link" onClick={onRestore}>
          <Icon name="archive" />
          {backupsOnPhone ? 'Restore from a backup on this phone' : 'Restore from a backup'}
        </button>
        <button type="button" className="link" onClick={onJoin}>
          <Icon name="network" />
          Join a vault on this network
        </button>
        {demoAvailable && (
          <>
            <button type="button" className="link" disabled={busy} onClick={() => void openDemo()}>
              Explore a sample vault
            </button>
            <p className="hint">
              Review build: opens a local vault with sample recipes (password: glaze demo). Nothing connects to a
              network.
            </p>
          </>
        )}
      </form>
    </main>
  );
}
