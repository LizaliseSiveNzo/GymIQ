import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { homePlugin } from '../../../build/homePlugin.js';

const read = file => readFileSync(new URL('../../../' + file, import.meta.url), 'utf8');
function render() {
  const bundle = { 'index.html': { source: read('index.html') } };
  homePlugin().generateBundle.call({
    emitFile(asset) { bundle[asset.fileName] = asset; },
    error(message) { throw new Error(message); },
  }, {}, bundle);
  return { home: bundle['index.html'].source, app: bundle['app.html'].source };
}

describe('Public homepage', () => {
  it('shows a labelled coach example and guest option with clear plan boundaries', () => {
    const {home}=render();
    expect(home).toContain('Live Coach · Example');
    expect(home).toContain('AI coaching and photo scans are Premium.');
    expect(home).toContain('href="#try"');
    expect(home).toContain('aria-label="Food and portion"');
    expect(home).not.toContain('facebook.net');
  });
  it('includes useful product content and signup links before JavaScript loads', () => {
    const { home } = render();
    expect(home.match(/<h1>/g)).toHaveLength(1);
    for (const term of ['Workout tracking', 'Calorie Bank', 'AI coaching', 'Records and progress', 'How much does GymIQ Premium cost?', 'href="/login?mode=register"']) {
      expect(home).toContain(term);
    }
    expect(home).not.toMatch(/noindex|Opening GymIQ/);
    expect(home).toContain('rel="canonical" href="https://www.gym-iq.co.za/"');
    const data = JSON.parse(home.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    const product = data['@graph'].find(entity => entity['@type'] === 'WebApplication');
    expect(product.offers.map(o => [o.price, o.priceCurrency])).toEqual([[0, 'ZAR'], [100, 'ZAR']]);
    expect(home).toContain('Personal workout programmes and schedules');
    expect(home).toContain('Meal and food label photo scans');
    expect(home).not.toMatch(/7 days of Premium|free trial|3 meal photo scans|free for 7 days/i);
    expect(home).toContain('R100');
    expect(home).toContain('for 30 days');
  });

  it('provides both phone installation paths on the public homepage',()=>{
    const {home}=render();
    expect(home).toContain('Install on iPhone');
    expect(home).toContain('Download for Android');
    expect(home).toContain('href="/downloads/GymIQ-');
    expect(home).toContain('id="get-app"');
  });

  it('includes all seven app screens with descriptive text and deferred loading', () => {
    const { home } = render();
    const shots = [...home.matchAll(/<img [^>]*src="(\/tour\/[^"]+\.webp)"[^>]*>/g)];
    expect(new Set(shots.map(([, src]) => src)).size).toBe(7);
    for (const [tag, src] of shots) {
      expect(tag).toContain('loading="lazy"');
      expect(tag).toMatch(/alt="[^"]+"/);
      expect(read('public' + src).slice(0,4)).toBe('RIFF');
    }
    expect(home).toContain('60 kg');
    expect(home).not.toContain('Dumbbell curl');
  });

  it('keeps homepage metadata and content off signed-in routes', () => {
    const { app } = render();
    expect(app).toContain('Opening GymIQ');
    expect(app).toContain('content="noindex"');
    expect(app).not.toMatch(/gi-home|canonical|application\/ld\+json/);
    for (const file of ['vercel.json', '../vercel.json']) {
      const { rewrites } = JSON.parse(read(file));
      expect(rewrites[0]).toEqual({ source: '/', destination: '/index.html' });
      expect(rewrites.at(-1)).toEqual({ source: '/(.*)', destination: '/app.html' });
    }
  });

  it('provides discovery links for public pages', () => {
    expect(read('public/robots.txt')).toContain('Sitemap: https://www.gym-iq.co.za/sitemap.xml');
    const xml = read('public/sitemap.xml');
    expect(xml).toContain('<loc>https://www.gym-iq.co.za/</loc>');
    expect(xml).toContain('<loc>https://www.gym-iq.co.za/insights</loc>');
  });
});
