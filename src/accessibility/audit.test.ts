import { beforeEach, describe, expect, it } from 'vitest';
import { auditPage } from './audit';

describe('auditPage', () => {
  beforeEach(() => {
    document.documentElement.lang = 'en';
    document.body.innerHTML = '';
  });

  it('gives a clean page a high score', () => {
    document.body.innerHTML = `
      <main><h1>Title</h1><h2>Section</h2>
      <img src="x.png" alt="described" />
      <a href="/x">Read more</a></main>`;
    const report = auditPage();
    expect(report.score).toBeGreaterThanOrEqual(95);
  });

  it('penalizes missing alt text, labels and landmarks', () => {
    document.documentElement.removeAttribute('lang');
    document.body.innerHTML = `
      <div>
        <img src="a.png" /><img src="b.png" />
        <input type="text" />
        <a href="/x"></a>
      </div>`;
    const report = auditPage();
    expect(report.score).toBeLessThan(70);
    const labels = report.issues.map((i) => i.label);
    expect(labels).toContain('Images missing alt text');
    expect(labels).toContain('Form fields without labels');
    expect(labels).toContain('No main landmark');
    expect(labels).toContain('Page language not declared');
  });

  it('flags skipped heading levels', () => {
    document.body.innerHTML = `<main><h1>A</h1><h4>Too deep</h4></main>`;
    const report = auditPage();
    expect(report.issues.some((i) => i.label === 'Skipped heading levels')).toBe(true);
  });
});
