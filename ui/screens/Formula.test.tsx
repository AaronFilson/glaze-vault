// @vitest-environment jsdom
// Reading the unity formula: UMF or Seger, and a recipe's additions counted in it or kept apart
// (ADR 40), in the analysis panel and in the recipe editor's own Additions table.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { analyse, type RecipeLine } from '../chemistry';
import { loadFormulaView } from '../formulaView';
import { AnalysisPanel } from './AnalysisPanel';
import { fakeCore, show } from './recipesTestKit';

vi.setConfig({ testTimeout: 30_000 });

const LEACH_4321: RecipeLine[] = [
  { material: 'Potash Feldspar (theoretical)', amount: '40' },
  { material: 'Silica', amount: '30' },
  { material: 'Whiting', amount: '20' },
  { material: 'Kaolin (theoretical)', amount: '10' }
];
const IRON: RecipeLine[] = [...LEACH_4321, { material: 'Red iron oxide', amount: '2', addition: true }];

describe('the unity formula', () => {
  it('shows its groups as a list (UMF) until Seger’s columns are chosen, and keeps the choice', () => {
    const { unmount } = render(<AnalysisPanel analysis={analyse(LEACH_4321)} />);
    expect((screen.getByLabelText('UMF') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole('table', { name: 'Fluxes (R₂O)' })).toBeTruthy();
    expect(screen.queryByRole('table', { name: 'Seger formula' })).toBeNull();

    fireEvent.click(screen.getByLabelText('Seger'));
    const seger = screen.getByRole('table', { name: 'Seger formula' });
    expect(screen.queryByRole('table', { name: 'Fluxes (R₂O)' })).toBeNull();
    const heads = within(seger).getAllByRole('columnheader').map((th) => th.textContent);
    expect(heads).toEqual(['ROFluxes', 'R₂O₃Stabilizers', 'RO₂Glass formers']);
    // The amount before each oxide, as Seger wrote it, and the fluxes adding up to 1.
    expect(within(seger).getByText('K₂O', { exact: false }).textContent).toBe('0.264 K₂O');
    expect(seger.querySelector('tfoot')!.textContent).toContain('Fluxes in all: 1.000');
    expect(loadFormulaView().layout).toBe('seger');

    unmount();
    render(<AnalysisPanel analysis={analyse(LEACH_4321)} />);
    expect(screen.getByRole('table', { name: 'Seger formula' })).toBeTruthy();
  });

  it('has no choices on paper, only the formula chosen', () => {
    render(<AnalysisPanel analysis={analyse(IRON)} paper />);
    expect(screen.getByRole('heading', { name: 'Unity formula' })).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText('Counted in the unity formula at their weight in the batch.')).toBeTruthy();
  });
});

describe('additions in the analysis', () => {
  it('are listed under the formula, counted in it', () => {
    render(<AnalysisPanel analysis={analyse(IRON)} />);
    const part = screen.getByRole('region', { name: 'Additions' });
    expect(within(part).getByText('Red iron oxide')).toBeTruthy();
    expect((within(part).getByLabelText('Count them in the unity formula') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole('table', { name: 'Stabilizers (R₂O₃)' }).textContent).toContain('Fe₂O₃');
    expect(screen.queryByText(/The base alone/)).toBeNull();
  });

  it('kept apart, leave the base’s formula and show what they add on its scale', () => {
    render(<AnalysisPanel analysis={analyse(IRON, undefined, { additions: 'apart' })} />);
    expect(screen.getByText('The base alone, without its additions.')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Stabilizers (R₂O₃)' }).textContent).not.toContain('Fe₂O₃');
    const added = screen.getByRole('table', { name: 'What they add, on the formula’s scale' });
    expect(added.textContent).toMatch(/Fe₂O₃\+0\.0\d\d/);
    const count = screen.getByLabelText('Count them in the unity formula') as HTMLInputElement;
    expect(count.checked).toBe(false);
    fireEvent.click(count);
    expect(loadFormulaView().additions).toBe('counted');
  });

  it('are not shown for a recipe without any', () => {
    render(<AnalysisPanel analysis={analyse(LEACH_4321, undefined, { additions: 'apart' })} />);
    expect(screen.queryByRole('region', { name: 'Additions' })).toBeNull();
  });
});

describe('additions in the recipe editor', () => {
  it('have a table of their own, lines move between it and the base, and are saved marked', async () => {
    const core = fakeCore();
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Shino' }));
    // No additions yet: no table for them, only the button to add one.
    expect(screen.queryByRole('region', { name: /^Additions on top/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add material' }));
    fireEvent.change(screen.getByLabelText('Material 2'), { target: { value: 'Red iron oxide' } });
    fireEvent.change(screen.getByLabelText('Amount 2'), { target: { value: '2' } });

    fireEvent.click(screen.getByRole('button', { name: 'Move material 2 to additions' }));
    expect(screen.queryByLabelText('Material 2')).toBeNull();
    const additions = screen.getByRole('region', { name: /^Additions on top/ });
    expect((within(additions).getByLabelText('Addition 1') as HTMLInputElement).value).toBe('Red iron oxide');
    expect((within(additions).getByLabelText('Amount of addition 1') as HTMLInputElement).value).toBe('2');
    expect(within(additions).getByRole('row', { name: 'Added 2' })).toBeTruthy();

    // The chemistry counts them, until they are kept apart; the choice stays on the computer.
    const analysis = screen.getByRole('complementary', { name: 'Unity formula' });
    fireEvent.click(within(analysis).getByLabelText('Count them in the unity formula'));
    expect(await within(analysis).findByRole('table', { name: 'What they add, on the formula’s scale' })).toBeTruthy();
    expect(loadFormulaView().additions).toBe('apart');

    fireEvent.click(within(additions).getByRole('button', { name: 'Add an addition' }));
    expect(within(additions).getByLabelText('Addition 2')).toBeTruthy();
    fireEvent.click(within(additions).getByRole('button', { name: 'Remove addition 2' }));

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(core.called('save_record')).toHaveLength(1));
    expect(core.called('save_record')[0].args.content).toMatchObject({
      lines: [
        { material: 'Nepheline Syenite (typical)', amount: '50' },
        { material: 'Red iron oxide', amount: '2', addition: true }
      ]
    });

    fireEvent.click(screen.getByRole('button', { name: 'Move addition 1 to the base' }));
    expect((screen.getByLabelText('Material 2') as HTMLInputElement).value).toBe('Red iron oxide');
    expect(screen.queryByRole('region', { name: /^Additions on top/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add an addition' })).toBeTruthy();
  });
});
