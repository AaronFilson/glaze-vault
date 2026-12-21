// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STANDARD_LIBRARY, type RecipeContent, type RecipeLine } from '../chemistry';
import { Swap } from './Swap';

const tenmoku: RecipeContent = {
  name: 'Tenmoku',
  type: 'glaze',
  notes: '',
  lines: [
    { material: 'Custer Spar', amount: '40' },
    { material: 'Silica', amount: '30' },
    { material: 'Whiting', amount: '18' },
    { material: 'Grolleg China Clay', amount: '12' },
    { material: 'Red Iron Oxide', amount: '10', addition: true }
  ]
};

const select = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;

describe('swapping materials on screen', () => {
  it('starts with what is used now in place of a material no longer made, and swaps it gram for gram', async () => {
    const onUse = vi.fn<(lines: RecipeLine[]) => void>();
    render(<Swap recipe={tenmoku} library={STANDARD_LIBRARY} onUse={onUse} onClose={() => {}} />);
    expect(screen.getByText('has not been made since 2023')).toBeTruthy();
    expect(select('In place of Custer Spar').value).toBe('G-200 EU Feldspar');
    expect(select('In place of Custer Spar').selectedOptions[0].textContent).toBe(
      'G-200 EU Feldspar · sold in the US · gram for gram'
    );
    expect(select('In place of Silica').value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Swap gram for gram' }));
    const result = await screen.findByRole('region', { name: 'Swapped' });
    expect(within(result).getByRole('status').textContent).toBe('Swapped gram for gram: the formula below shows what moved.');
    expect(within(result).getByRole('list', { name: 'What changed' }).textContent).toBe('G-200 EU Feldspar in place of Custer Spar');
    fireEvent.click(screen.getByRole('button', { name: 'Use the swapped recipe' }));
    expect(onUse.mock.calls[0][0]).toEqual([
      { material: 'G-200 EU Feldspar', amount: '40' },
      { material: 'Silica', amount: '30' },
      { material: 'Whiting', amount: '18' },
      { material: 'Grolleg China Clay', amount: '12' },
      { material: 'Red Iron Oxide', amount: '10', addition: true }
    ]);
  });

  it('asks what should bring back an oxide that comes out short, then suggests amounts to save as a new recipe', async () => {
    const onSaveNew = vi.fn<(content: RecipeContent) => Promise<void>>(() => Promise.resolve());
    render(<Swap recipe={tenmoku} library={STANDARD_LIBRARY} onSaveNew={onSaveNew} onClose={() => {}} />);
    fireEvent.change(select('In place of Custer Spar'), { target: { value: 'Potash Feldspar (Valentine Clays)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suggest amounts' }));
    const question = await screen.findByRole('region', { name: 'Bring back what the old materials gave' });
    const short = within(question).getByRole('group');
    expect(short.querySelector('legend')!.textContent).toMatch(
      /^Custer Spar gave soda \(Na₂O\): 0\.079 in the unity formula\. With Potash Feldspar \(Valentine Clays\) it comes to 0\.062\. Bring it back with:$/
    );
    const radios = within(short).getAllByRole('radio') as HTMLInputElement[];
    // The best choice to start with, and leaving it short last.
    expect(radios[0].checked).toBe(true);
    expect(radios[radios.length - 1].parentElement!.textContent).toBe('Leave it out (0.062)');
    fireEvent.click(within(question).getByRole('button', { name: 'Work it out' }));
    const result = await screen.findByRole('region', { name: 'Swapped' });
    expect(within(result).getByRole('status').textContent).toBe('Its fired oxides come close to the old recipe’s.');
    const changed = within(result).getByRole('list', { name: 'What changed' }).textContent;
    expect(changed).toContain('Potash Feldspar (Valentine Clays) in place of Custer Spar');
    expect(changed).toMatch(/Silica 30 → 29\.2/);
    // What each material does, and a way to leave out one brought in.
    expect(within(result).getAllByText(/of the soda \(Na₂O\)/).length).toBeGreaterThan(0);
    expect(within(result).getByRole('button', { name: /^Leave .* out$/ })).toBeTruthy();
    // Without the right to change this recipe, it can only be saved as another.
    expect(screen.queryByRole('button', { name: 'Use the swapped recipe' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save as a new recipe' }));
    expect(onSaveNew.mock.calls[0][0].name).toBe('Tenmoku, swapped');
    expect(onSaveNew.mock.calls[0][0].lines[0]).toEqual({ material: 'Potash Feldspar (Valentine Clays)', amount: '40' });
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeTruthy();
    // Another answer drops what the last worked out: nothing to use or save until it is worked out again.
    fireEvent.click(radios[radios.length - 1]);
    expect(screen.queryByRole('region', { name: 'Swapped' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save as a new recipe' })).toBeNull();
  });

  it('swaps any material for another typed in, and says whether it is like for like', async () => {
    const onUse = vi.fn<(lines: RecipeLine[]) => void>();
    render(<Swap recipe={tenmoku} library={STANDARD_LIBRARY} onUse={onUse} onClose={() => {}} />);
    fireEvent.change(select('In place of Custer Spar'), { target: { value: '' } });
    expect((screen.getByRole('button', { name: 'Swap gram for gram' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(select('In place of Whiting'), { target: { value: '(another material)' } });
    fireEvent.change(screen.getByLabelText('Material in place of Whiting'), { target: { value: 'Wollastonite' } });
    expect(screen.getByText('Not like for like.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Swap gram for gram' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use the swapped recipe' }));
    expect(onUse.mock.calls[0][0][2]).toEqual({ material: 'Wollastonite', amount: '18' });
  });

  it('says a material it does not know', async () => {
    render(<Swap recipe={tenmoku} library={STANDARD_LIBRARY} onClose={() => {}} />);
    fireEvent.change(select('In place of Silica'), { target: { value: '(another material)' } });
    fireEvent.change(screen.getByLabelText('Material in place of Silica'), { target: { value: 'Moon dust' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suggest amounts' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Moon dust is not a material Glaze Vault knows.');
  });

  it('offers raw lead the lead frit used now, and says it still has lead', async () => {
    const majolica: RecipeContent = {
      name: 'Old majolica',
      notes: '',
      lines: [
        { material: 'Litharge', amount: '60' },
        { material: 'China Clay', amount: '10' },
        { material: 'Silica', amount: '30' }
      ]
    };
    render(<Swap recipe={majolica} library={STANDARD_LIBRARY} onClose={() => {}} />);
    expect(select('In place of Litharge').selectedOptions[0].textContent).toBe(
      'Lead Bisilicate Frit (Potclays 2261) · sold in the UK · not like for like · still has lead'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Suggest amounts' }));
    const watch = await screen.findByRole('list', { name: 'What to watch for' });
    expect(watch.textContent).toContain('Lead Bisilicate Frit (Potclays 2261) still contains lead.');
  });

  it('says of a body that the chemistry is not how it works, and shows its fired oxides', async () => {
    const body: RecipeContent = {
      name: 'Porcelain',
      type: 'clay body',
      notes: '',
      lines: [
        { material: 'EPK Kaolin', amount: '25' },
        { material: 'Grolleg China Clay', amount: '25' },
        { material: 'Custer Spar', amount: '25' },
        { material: 'Silica', amount: '25' }
      ]
    };
    render(<Swap recipe={body} library={STANDARD_LIBRARY} onClose={() => {}} />);
    expect(select('In place of EPK Kaolin').value).toBe('Wilco UPF Kaolin');
    fireEvent.click(screen.getByRole('button', { name: 'Suggest amounts' }));
    const question = await screen.findByRole('region', { name: 'Bring back what the old materials gave' });
    expect(within(question).getAllByRole('group').length).toBe(2);
    fireEvent.click(within(question).getByRole('button', { name: 'Work it out' }));
    const result = await screen.findByRole('region', { name: 'Swapped' });
    expect(within(result).getByRole('table', { name: 'Fired oxides, %' })).toBeTruthy();
    expect(within(result).getByRole('list', { name: 'What to watch for' }).textContent).toContain(
      'The chemistry says nothing of how a body throws, dries, shrinks or casts'
    );
  });
});
