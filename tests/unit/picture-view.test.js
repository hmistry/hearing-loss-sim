// TC-129 (T-017#AC-1): ears, tabs, faded sounds and count match heard(); the chart frame is reusable.
// TC-131 (T-017#AC-2): heard and missed sounds are listed in words and labels stay inside the chart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { SPEECH, EVERYDAY, heard } from '../../src/core/picture.js';
import { initialSettings, selectProfile } from '../../src/core/state.js';
import { BANDS } from '../../src/dsp/constants.js';
import { chartFrame, earMarkers, chartSvg } from '../../src/ui/chart.js';
import { buildPicture, EVERY_ICONS } from '../../src/ui/picture.js';
import { buildHtml } from '../../scripts/build.mjs';

const copy = parse(readFileSync(new URL('../../docs/copy.yaml', import.meta.url), 'utf8'));
const icons = Object.fromEntries(Object.values(EVERY_ICONS).map((n) => [n, `<path d="M0 0"/>`]));
const picture = (settings, view, width = 500) => buildPicture({ settings, view, width, copy, icons });
const attr = (tag, name) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];
const tags = (svg, pattern) => [...svg.matchAll(pattern)].map((m) => m[0]);
const states = (svg) => Object.fromEntries(tags(svg, /<g [^>]*data-testid="sound-[^>]*>/g)
  .map((g) => [attr(g, 'data-testid').slice(6), attr(g, 'data-heard') === 'true']));

const PROFILES = ['normal', 'age', 'noise', 'mild', 'moderate', 'severe'];
// The aid arrives with T-012: here it is a fixed 20 dB of gain in both ears.
const withAid = (s) => ({ ...s, aid: { ...s.aid, enabled: true, left: { ...s.aid.left, gains: BANDS.map(() => 20) }, right: { ...s.aid.right, gains: BANDS.map(() => 20) } } });
const settingsFor = (profile, aid = false) => (aid ? withAid(selectProfile(initialSettings(), profile)) : selectProfile(initialSettings(), profile));

test('TC-129 T-017#AC-1 chart frame: axis titles, a gridline per 10 dB and per band, monotone scales', () => {
  const frame = chartFrame({ width: 500, height: 350, lo: -10, hi: 120, xTitle: 'Pitch X', yTitle: 'Loud Y', copy });
  assert.match(frame.svg, />Pitch X</);
  assert.match(frame.svg, />Loud Y</);
  assert.equal(tags(frame.svg, /<line class="grid[^"]*" x1="([\d.]+)" x2="\1"/g).length, BANDS.length);
  assert.equal(tags(frame.svg, /<line class="grid"[^>]*y1="([\d.]+)" y2="\1"/g).length, 14);
  assert.ok(frame.X(125) < frame.X(1000) && frame.X(1000) < frame.X(8000));
  assert.ok(frame.Y(-10) < frame.Y(0) && frame.Y(0) < frame.Y(120));
  assert.ok(frame.X(8000) <= 500 && frame.Y(120) <= 350);
  assert.match(chartSvg({ width: 500, height: 350, label: 'L & M', body: frame.svg }), /^<svg [^>]*viewBox="0 0 500 350"[^>]*aria-label="L &amp; M"/);
});

test('TC-129 T-017#AC-1 ear markers: right circles and left crosses at each band, clamped to the chart', () => {
  const frame = chartFrame({ width: 500, height: 350, lo: 10, hi: 80, xTitle: 'x', yTitle: 'y', copy });
  const left = [...BANDS.map(() => 40)]; left[0] = 100;
  const right = BANDS.map((_, i) => 10 + i * 5);
  const svg = earMarkers({ ...frame, ears: { left, right }, r: 4.5 });
  const circles = tags(svg, /<circle [^>]*>/g);
  assert.equal(circles.length, 11);
  circles.forEach((c, i) => {
    assert.equal(attr(c, 'data-hz'), String(BANDS[i]));
    assert.equal(Number(attr(c, 'cy')), Math.round(frame.Y(right[i]) * 10) / 10);
  });
  const crosses = tags(svg, /<path [^>]*data-hz[^>]*>/g);
  assert.equal(crosses.length, 11);
  assert.equal(attr(crosses[0], 'data-value'), '80'); // 100 dB is drawn at the chart's edge
  assert.match(svg, /data-ear="right"/);
  assert.match(svg, /data-ear="left"/);
});

test('TC-129 T-017#AC-1 speech tab: 23 sounds, ears, Ling Six circled, count and faded state follow heard()', () => {
  for (const profile of PROFILES) {
    for (const aid of [false, true]) {
      const s = settingsFor(profile, aid);
      const p = picture(s, 'speech');
      const got = states(p.svg);
      assert.equal(Object.keys(got).length, 23);
      for (const x of SPEECH) assert.equal(got[x.id], heard(x, s), `${profile} ${aid} ${x.id}`);
      const n = SPEECH.filter((x) => heard(x, s)).length;
      assert.equal(p.count, copy.picture.speech_count.replace('{n}', n).replace('{m}', 23));
      assert.equal(tags(p.svg, /<g [^>]*class="snd gone"/g).length, 23 - n);
      assert.equal(tags(p.svg, /<circle [^>]*class="ling"/g).length, 6);
      assert.equal(tags(p.svg, /<circle [^>]*data-hz/g).length, 11); // right-ear markers
      assert.match(p.svg, /class="banana"/);
      assert.equal(p.ling, copy.picture.ling);
    }
  }
});

test('TC-129 T-017#AC-1 everyday tab: 13 sounds with icons and names, no Ling note or banana', () => {
  for (const profile of PROFILES) {
    const s = settingsFor(profile, true);
    const p = picture(s, 'every');
    const got = states(p.svg);
    assert.equal(Object.keys(got).length, 13);
    for (const x of EVERYDAY) {
      assert.equal(got[x.id], heard(x, s), x.id);
      assert.match(p.svg, new RegExp(`>${copy.picture[x.id]}</text>`));
    }
    const n = EVERYDAY.filter((x) => heard(x, s)).length;
    assert.equal(p.count, copy.picture.every_count.replace('{n}', n).replace('{m}', 13));
    assert.equal(p.ling, '');
    assert.doesNotMatch(p.svg, /class="banana"/);
    assert.equal(tags(p.svg, /<svg x=/g).length, 13);
  }
});

test('TC-129 T-017#AC-1 built page has the tabs, picture, count and a place for the chart', async () => {
  const html = await buildHtml();
  const body = html.slice(html.indexOf('<body>'), html.indexOf('<script>'));
  for (const id of ['view-speech', 'view-every', 'picture', 'heard-count']) assert.match(body, new RegExp(`data-testid="${id}"`));
  assert.match(body, new RegExp(`>${copy.picture.speech}<`));
  assert.match(body, new RegExp(`>${copy.picture.every}<`));
  assert.match(body, new RegExp(copy.picture.faded));
  assert.ok(body.includes(copy.picture.right), 'right ear legend');
  assert.ok(body.includes(copy.picture.left), 'left ear legend');
  assert.doesNotMatch(body, /<svg[^>]*data-testid="picture"/);
});

test('TC-131 T-017#AC-2 every sound is listed as heard or not heard in words, matching heard()', () => {
  const s = settingsFor('severe');
  for (const [view, list] of [['speech', SPEECH], ['every', EVERYDAY]]) {
    const p = picture(s, view);
    const [heardPart, missedPart = ''] = p.list.split(copy.picture.missed_list);
    assert.ok(heardPart.includes(copy.picture.heard_list) || !list.some((x) => heard(x, s)));
    const name = (x) => (view === 'speech' ? x.id : copy.picture[x.id]);
    for (const x of list) {
      const inHeard = new RegExp(`<li>${name(x)}</li>`).test(heardPart);
      const inMissed = new RegExp(`<li>${name(x)}</li>`).test(missedPart);
      assert.equal(inHeard, heard(x, s), `${x.id} heard list`);
      assert.equal(inMissed, !heard(x, s), `${x.id} missed list`);
    }
    for (const g of tags(p.svg, /<g [^>]*data-testid="sound-[^>]*>/g)) {
      assert.match(attr(g, 'aria-label'), attr(g, 'data-heard') === 'true' ? /, heard$/ : /, not heard$/);
    }
  }
  assert.match(picture(s, 'speech').svg, /role="img"[^>]*aria-label="[^"]+"|aria-label="[^"]+"[^>]*role="img"/);
});

test('TC-131 T-017#AC-2 at 290 px sound labels stay inside the chart and chart text is 13 px or more', async () => {
  const W = 290;
  for (const view of ['speech', 'every']) {
    const p = picture(settingsFor('moderate'), view, W);
    assert.match(p.svg, new RegExp(`viewBox="0 0 ${W} `));
    for (const [, group] of p.svg.matchAll(/<g [^>]*data-testid="sound-[^>]*>([\s\S]*?)<\/g>/g)) {
      const t = group.match(/<text [^>]*x="([\d.]+)"[^>]*>([^<]*)<\/text>/);
      const x = Number(t[1]);
      const half = (t[2].length * 7.5) / (/text-anchor="middle"/.test(t[0]) ? 2 : 1);
      if (/text-anchor="end"/.test(t[0])) assert.ok(x - half >= 0, t[2]);
      else if (/text-anchor="middle"/.test(t[0])) assert.ok(x - half >= 0 && x + half <= W, t[2]);
      else assert.ok(x + half <= W, t[2]);
    }
  }
  const html = await buildHtml();
  assert.match(html, /\.chart text\s*\{[^}]*font-size:\s*var\(--t4\)/);
  assert.match(html, /--t4:\s*13px/);
});

// Boxes as the page draws them: labels (13 px text, 7.5 px a character, 14 px a line), icons and Ling rings.
const boxesOf = (svg) => {
  const labels = [];
  const fixed = [];
  for (const [, id, group] of svg.matchAll(/<g [^>]*data-testid="sound-([^"]+)"[^>]*>([\s\S]*?)<\/g>/g)) {
    const t = group.match(/<text [^>]*x="([\d.]+)" y="([\d.]+)" text-anchor="(\w+)">([^<]*)<\/text>/);
    if (t) {
      const w = t[4].length * 7.5;
      const x0 = t[3] === 'middle' ? Number(t[1]) - w / 2 : t[3] === 'end' ? Number(t[1]) - w : Number(t[1]);
      labels.push({ id, x0, x1: x0 + w, y0: Number(t[2]) - 10, y1: Number(t[2]) + 4 });
    }
    const icon = group.match(/<svg x="([\d.]+)" y="([\d.]+)"/);
    const ring = group.match(/<circle [^>]*class="ling" cx="([\d.]+)" cy="([\d.]+)"/);
    if (icon) fixed.push({ id, x0: +icon[1], x1: +icon[1] + 16, y0: +icon[2], y1: +icon[2] + 16 });
    if (ring) fixed.push({ id, x0: +ring[1] - 12, x1: +ring[1] + 12, y0: +ring[2] - 12, y1: +ring[2] + 12 });
  }
  return { labels, fixed };
};
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

test('TC-131 T-017#AC-2 no two sound labels overlap each other or another sound icon, at 272 and 640 px', () => {
  for (const W of [272 + 54 + 14, 640]) { // chart widths of 272 and 640 px inside the margins
    for (const [view, list] of [['speech', SPEECH], ['every', EVERYDAY]]) {
      for (const profile of PROFILES) {
        const p = picture(settingsFor(profile), view, W);
        const { labels, fixed } = boxesOf(p.svg);
        assert.ok(labels.length >= list.length / 2, `${view} ${W}: most sounds keep a label`);
        labels.forEach((a, i) => {
          assert.ok(a.x0 >= 0 && a.x1 <= W && a.y0 >= 0, `${view} ${W} ${a.id} inside`);
          for (const b of labels.slice(i + 1)) assert.ok(!hit(a, b), `${view} ${W}: ${a.id} overlaps ${b.id}`);
          for (const f of fixed.filter((o) => o.id !== a.id)) assert.ok(!hit(a, f), `${view} ${W}: ${a.id} covers the ${f.id} mark`);
        });
        // A sound without a label is still named in the list and by its aria-label.
        for (const x of list) {
          const named = new RegExp(`<li>${view === 'speech' ? x.id : copy.picture[x.id]}</li>`).test(p.list);
          assert.ok(named, `${view} ${W} ${x.id} listed`);
        }
      }
    }
  }
  assert.equal(boxesOf(picture(settingsFor('normal'), 'every', 640).svg).labels.length, 13); // roomy: all named
});

test('TC-131 T-017#AC-2 nested icon svgs are hidden from screen readers', () => {
  const p = picture(settingsFor('mild'), 'every');
  const icons13 = tags(p.svg, /<svg x=[^>]*>/g);
  assert.equal(icons13.length, 13);
  for (const t of icons13) assert.match(t, /aria-hidden="true"/);
});

test('TC-129 T-017#AC-1 the lost area follows the better ear with the aid gain, like heard()', () => {
  const lost = (s) => attr(picture(s, 'every').svg.match(/<path class="lost"[^>]*>/)[0], 'd');
  const plain = settingsFor('moderate');
  const aided = settingsFor('moderate', true);
  assert.notEqual(lost(plain), lost(aided));
  const frame = chartFrame({ width: 500, height: 350, lo: -10, hi: 120, xTitle: 'x', yTitle: 'y', copy });
  const best = plain.ears.left.map((v, i) => Math.min(v, plain.ears.right[i]) - 20);
  assert.ok(lost(aided).includes(`${frame.X(BANDS[3])},${frame.Y(Math.max(-10, best[3]))}`));
});
