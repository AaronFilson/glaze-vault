// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { analyse, STANDARD_LIBRARY, type RecipeLine } from '../chemistry';
import { recipeNotes } from '../recipeNotes';
import { AnalysisPanel } from './AnalysisPanel';

const PORCELAIN = analyse([
  { material: 'Kaolin (theoretical)', amount: '50' },
  { material: 'Potash Feldspar (theoretical)', amount: '25' },
  { material: 'Silica', amount: '25' }
]);

describe('the analysis panel', () => {
  it('shows a glaze its unity formula', () => {
    render(<AnalysisPanel analysis={PORCELAIN} />);
    expect(screen.getByRole('heading', { name: 'Unity formula' })).toBeTruthy();
    expect(screen.queryByRole('table', { name: 'Formula with Al₂O₃ = 1' })).toBeNull();
  });

  it('shows a body its oxide percentages and a formula with alumina as one', () => {
    render(<AnalysisPanel analysis={PORCELAIN} body />);
    expect(screen.getByRole('heading', { name: 'Chemistry' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Oxides, fired weight %' }).textContent).toContain('SiO₂');
    expect(screen.getByRole('table', { name: 'Formula with Al₂O₃ = 1' }).textContent).toContain('1.000');
    expect(screen.getByText('KNaO')).toBeTruthy();
    expect(screen.getByText(/keeps some of its silica as quartz/)).toBeTruthy();
    // The unity formula is still there, folded away.
    expect(screen.getByText('Unity formula', { selector: 'summary' })).toBeTruthy();
  });

  it('shows what a body is made of, and warns a porcelain short of silica', () => {
    const makeup = { plastic: 50, silica: 15, unknown: [] };
    render(<AnalysisPanel analysis={PORCELAIN} body makeup={makeup} bodyClass="porcelain" />);
    expect(screen.getByText('Plastic : non-plastic').nextElementSibling?.textContent).toBe('50 : 50');
    expect(screen.getByText('Added silica').nextElementSibling?.textContent).toBe('15.0%');
    expect(screen.getByText(/less than about 20% added silica tend to craze glazes/)).toBeTruthy();
  });

  it('does not warn a porcelain with silica enough, or a stoneware', () => {
    const { rerender } = render(
      <AnalysisPanel analysis={PORCELAIN} body makeup={{ plastic: 50, silica: 25, unknown: [] }} bodyClass="porcelain" />
    );
    expect(screen.queryByText(/tend to craze glazes/)).toBeNull();
    rerender(<AnalysisPanel analysis={PORCELAIN} body makeup={{ plastic: 80, silica: 10, unknown: [] }} bodyClass="stoneware" />);
    expect(screen.queryByText(/tend to craze glazes/)).toBeNull();
    // Nor while a material has no class, which may be its silica.
    rerender(<AnalysisPanel analysis={PORCELAIN} body makeup={{ plastic: 50, silica: 0, unknown: ['My flint'] }} bodyClass="porcelain" />);
    expect(screen.queryByText(/tend to craze glazes/)).toBeNull();
    expect(screen.getByText(/My flint has no class, so it counts as not plastic/)).toBeTruthy();
  });

  it('renders a zero-flux slip cleanly without an empty unity-formula disclosure', () => {
    const slip = analyse(
      [
        { material: 'Kaolin (theoretical)', amount: '50' },
        { material: 'Silica', amount: '50' }
      ],
      undefined,
      { body: true }
    );
    render(<AnalysisPanel analysis={slip} body />);
    expect(screen.getByRole('heading', { name: 'Chemistry' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Formula with Al₂O₃ = 1' }).textContent).toContain('1.000');
    expect(screen.getByText('All fluxes').nextElementSibling?.textContent).toBe('0.0 mol%');
    expect(screen.queryByText('Unity formula', { selector: 'summary' })).toBeNull();
  });
});

describe('lead and barium under the formula', () => {
  const notesOf = (lines: RecipeLine[], analysis: ReturnType<typeof analyse>) =>
    recipeNotes({ name: 'Test', notes: '', type: 'glaze', lines }, STANDARD_LIBRARY, analysis);

  it('says a recipe contains lead even when a material in it cannot be read', () => {
    const lines = [
      { material: 'Litharge', amount: '60' },
      { material: 'Mystery clay', amount: '40' }
    ];
    const analysis = analyse(lines);
    expect(analysis?.result).toBeUndefined();
    render(<AnalysisPanel analysis={analysis} notes={notesOf(lines, analysis)} />);
    expect(screen.getByText(/Mystery clay/)).toBeTruthy();
    expect(screen.getByText('Contains lead:')).toBeTruthy();
  });

  it('says its figures count the additions when the formula keeps them apart', () => {
    const lines = [
      { material: 'Lead Bisilicate Frit (Potclays 2261)', amount: '80' },
      { material: 'Grolleg China Clay', amount: '20' },
      { material: 'Barium Carbonate', amount: '8', addition: true }
    ];
    const apart = analyse(lines, STANDARD_LIBRARY, { additions: 'apart' });
    const { container, rerender } = render(<AnalysisPanel analysis={apart} notes={notesOf(lines, apart)} />);
    expect(container.querySelector('.formula-notes')?.textContent).toMatch(
      /PbO [\d.]+ in the unity formula with the additions counted[\s\S]*BaO [\d.]+ in the unity formula with the additions counted/
    );
    const counted = analyse(lines, STANDARD_LIBRARY, { additions: 'counted' });
    rerender(<AnalysisPanel analysis={counted} notes={notesOf(lines, counted)} />);
    expect(container.querySelector('.formula-notes')?.textContent).not.toMatch(/additions counted/);
  });

  it('writes a trace of lead as under the least it shows', () => {
    const trace = { lead: { unity: 0.0002, percent: 0.1 }, barium: null, cone: null };
    render(<AnalysisPanel analysis={PORCELAIN} notes={trace} />);
    expect(screen.getByText(/PbO under 0\.001 in the unity formula \(under 1% of the fired glaze\)/)).toBeTruthy();
  });
});
