// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STANDARD_LIBRARY, type RecipeContent, type RecipeLine } from '../chemistry';
import { LEAD_AFTER } from '../lead';
import { ReplaceLead } from './ReplaceLead';

const majolica: RecipeContent = {
  name: 'Old majolica',
  type: 'glaze',
  notes: '',
  lines: [
    { material: 'Lead Bisilicate Frit (Potclays 2261)', amount: '80' },
    { material: 'Grolleg China Clay', amount: '20' },
    { material: 'Tin Oxide', amount: '8', addition: true },
    { material: 'Copper Carbonate', amount: '3' }
  ]
};

const frits = async () => {
  await waitFor(() => expect(screen.queryByText('Finding the frits…')).toBeNull());
  return within(screen.getByRole('group', { name: 'Lead-free frit to build on, best first' })).getAllByRole('radio');
};

describe('replacing the lead in a recipe', () => {
  it('rebuilds the glaze with materials sold where the person buys, and saves it with its cone', async () => {
    const onSaveNew = vi.fn<(content: RecipeContent) => Promise<void>>(() => Promise.resolve());
    render(<ReplaceLead recipe={majolica} library={STANDARD_LIBRARY} onSaveNew={onSaveNew} onClose={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Replace the lead in Old majolica' })).toBeTruthy();
    expect((screen.getByLabelText('Fired to cone') as HTMLSelectElement).value).toBe('04');
    expect((screen.getByLabelText('Materials sold in') as HTMLSelectElement).value).toBe('');
    expect((await frits()).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText('Materials sold in'), { target: { value: 'US' } });
    const offered = await frits();
    expect((offered[0] as HTMLInputElement).checked).toBe(true);
    for (const radio of offered) {
      expect(radio.closest('label')!.textContent).toMatch(/% boron, B₂O₃\) · sold in .*the US/);
    }

    fireEvent.click(screen.getByRole('button', { name: 'Replace lead' }));
    let result = await screen.findByRole('region', { name: 'Lead replaced' });
    expect(within(result).getByRole('status').textContent).toMatch(
      /^Lead replaced for cone 04 on .+: the old recipe’s silica and alumina kept, with boron and other fluxes doing lead’s work\. .*lead-free formula for the firing/
    );
    expect(within(result).getByRole('list', { name: 'What changed' }).textContent).toContain(
      'Lead Bisilicate Frit (Potclays 2261) 80 → 0'
    );
    const watchList = within(result).getByRole('list', { name: 'What to watch for' });
    const watch = [...watchList.children].map((li) => li.textContent);
    expect(watch).toContain('Using or saving it sets the recipe’s cone to 04.');
    expect(watch).toContain('Copper turns bluer, toward turquoise, without lead.');
    expect(watch.slice(-2)).toEqual(LEAD_AFTER);

    // A material the rebuild brought in can be left out; the frit it is built on cannot.
    const base = String((offered[0].closest('label')!.textContent ?? '').split(' (')[0]);
    expect(within(result).queryByRole('button', { name: `Leave ${base} out` })).toBeNull();
    const leave = within(result).getAllByRole('button', { name: /^Leave .+ out$/ })[0];
    const left = leave.getAttribute('aria-label')!.replace(/^Leave (.+) out$/, '$1');
    fireEvent.click(leave);
    result = await screen.findByRole('region', { name: 'Lead replaced' });
    await waitFor(() => expect(within(result).queryByRole('button', { name: `Leave ${left} out` })).toBeNull());
    // What is left out stays left out when something else changes, and is said, with a way back.
    expect(screen.getByText(`Left out: ${left}.`, { exact: false })).toBeTruthy();
    // Where the person buys is chosen, so no note that the materials are not all sold in one place.
    expect(within(result).queryByText(/Not all sold in one place|Choose where you buy/)).toBeNull();

    fireEvent.click(within(result).getByRole('button', { name: 'Save as a new recipe' }));
    await waitFor(() => expect(onSaveNew).toHaveBeenCalled());
    const saved = onSaveNew.mock.calls[0][0];
    expect(saved.name).toBe('Old majolica, lead replaced');
    expect(saved.cone).toBe('04');
    expect(saved.lines.some((line: RecipeLine) => /Lead/.test(line.material))).toBe(false);
    expect(saved.lines.some((line: RecipeLine) => line.material === left)).toBe(false);
    // The colorants stay as they are.
    expect(saved.lines.slice(-2)).toEqual(majolica.lines.slice(2));
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeTruthy();
  });

  it('keeps the colour on the frit and the recipe’s clay, and puts it in the editor', async () => {
    const onUse = vi.fn();
    render(
      <ReplaceLead recipe={{ ...majolica, cone: '04' }} library={STANDARD_LIBRARY} onUse={onUse} onClose={() => {}} />
    );
    fireEvent.click(
      screen.getByRole('radio', {
        name: 'Keep the colour on a lead-free base: the frit and Grolleg China Clay, 85 to 15, with the recipe’s colorants'
      })
    );
    // Only a rebuild takes materials to try.
    expect(screen.queryByLabelText('Also try')).toBeNull();
    const offered = await frits();
    const base = String((offered[0].closest('label')!.textContent ?? '').split(' (')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Replace lead' }));
    const result = await screen.findByRole('region', { name: 'Lead replaced' });
    expect(within(result).getByRole('status').textContent).toBe(
      `Lead replaced: the colorants carried onto a lead-free base of ${base} and Grolleg China Clay, 85 to 15.`
    );
    expect(within(result).queryByRole('columnheader', { name: 'What it does' })).toBeNull();
    fireEvent.click(within(result).getByRole('button', { name: 'Use the recipe without lead' }));
    expect(onUse).toHaveBeenCalledWith(
      [
        { material: base, amount: '85' },
        { material: 'Grolleg China Clay', amount: '15' },
        majolica.lines[2],
        majolica.lines[3]
      ],
      undefined
    );
  });

  it('says nothing of a material kept at the same amount', async () => {
    const lines = [
      { material: 'Lead Bisilicate Frit (Potclays 2261)', amount: '85' },
      { material: 'Grolleg China Clay', amount: '15' }
    ];
    render(<ReplaceLead recipe={{ ...majolica, lines }} library={STANDARD_LIBRARY} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('radio', { name: /^Keep the colour/ }));
    await frits();
    fireEvent.click(screen.getByRole('button', { name: 'Replace lead' }));
    const result = await screen.findByRole('region', { name: 'Lead replaced' });
    const changed = within(result).getByRole('list', { name: 'What changed' }).textContent;
    expect(changed).toContain('Lead Bisilicate Frit (Potclays 2261) 85 → 0');
    expect(changed).not.toContain('Grolleg China Clay');
  });

  it('tries a material the person adds, and uses it when they say it must', async () => {
    render(<ReplaceLead recipe={majolica} library={STANDARD_LIBRARY} onClose={() => {}} />);
    await frits();
    fireEvent.change(screen.getByLabelText('Also try'), { target: { value: 'Talc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    const tries = screen.getByRole('list', { name: 'To try' });
    fireEvent.click(within(tries).getByRole('checkbox', { name: 'Must use' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replace lead' }));
    const result = await screen.findByRole('region', { name: 'Lead replaced' });
    expect(within(result).getByRole('rowheader', { name: 'Talc' })).toBeTruthy();
    fireEvent.click(within(tries).getByRole('button', { name: 'Do not try Talc' }));
    expect(screen.queryByRole('region', { name: 'Lead replaced' })).toBeNull();
  });

  it('does not offer to leave out the kaolin a rebuild must have when the recipe has no clay of its own', async () => {
    const raw: RecipeContent = {
      name: 'Raw lead',
      type: 'glaze',
      notes: '',
      lines: [
        { material: 'Litharge', amount: '60' },
        { material: 'Silica', amount: '30' },
        { material: 'Whiting', amount: '10' }
      ]
    };
    render(<ReplaceLead recipe={raw} library={STANDARD_LIBRARY} onClose={() => {}} />);
    await frits();
    fireEvent.click(screen.getByRole('button', { name: 'Replace lead' }));
    const result = await screen.findByRole('region', { name: 'Lead replaced' });
    const changes = within(result).getByRole('list', { name: 'What changed' }).children;
    const brought = [...changes].map((li) => li.textContent ?? '').find((c) => /(Kaolin|China Clay).* [\d.]+, new$/.test(c));
    const kaolin = brought?.replace(/ [\d.]+, new$/, '');
    expect(kaolin).toBeTruthy();
    expect(within(result).queryByRole('button', { name: `Leave ${kaolin} out` })).toBeNull();
  });

  it('says nothing of where the materials are sold once a market is chosen, whatever else lists them', async () => {
    const tin: RecipeContent = {
      ...majolica,
      lines: [
        { material: 'Lead Bisilicate Frit (Potclays 2261)', amount: '80' },
        { material: 'Grolleg China Clay', amount: '20' },
        { material: 'Tin Oxide', amount: '8', addition: true }
      ]
    };
    render(<ReplaceLead recipe={tin} library={STANDARD_LIBRARY} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Fired to cone'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Materials sold in'), { target: { value: 'JP' } });
    const offered = await frits();
    const fusion = offered.find((radio) => /^Fusion Frit F-12 /.test(radio.closest('label')!.textContent ?? ''))!;
    fireEvent.click(fusion);
    fireEvent.click(screen.getByRole('button', { name: 'Replace lead' }));
    const result = await screen.findByRole('region', { name: 'Lead replaced' });
    expect(within(result).queryByText(/Choose where you buy/)).toBeNull();
  });
});
