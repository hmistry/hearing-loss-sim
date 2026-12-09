// The static page body (FR-12), filled in at build time. main.js finds its controls by data-testid.
export const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

export function layout(copy, icon) {
  const t = escapeHtml;
  // The instructions name three controls; show those names in bold.
  const how = [copy.play.play, copy.play.original, copy.play.loss]
    .reduce((text, name) => text.replace(t(name), `<b>${t(name)}</b>`), t(copy.app.how));
  const title = (badge, text) => `<span class="n">${badge}</span>${t(text)}`;
  const step = (n, heading, content = '') => `<section class="card">
<h2 class="title">${title(n, heading)}</h2>${content}
</section>`;
  const button = (testid, text) => `<button type="button" data-testid="${testid}">${t(text)}</button>`;

  return `<h1>${t(copy.app.title)}</h1>
<p class="tagline">${t(copy.app.tagline)}</p>
<p class="how">${how}</p>
<p class="disclaimer" data-testid="disclaimer">${t(copy.app.disclaimer)}</p>
${step(1, copy.steps.hearing)}
${step(2, copy.steps.sound, `
<div class="tiles"><button type="button" data-testid="sample-voice">${icon('audio-lines', 26)}${t(copy.input.voice)}</button></div>`)}
${step(3, copy.steps.aid)}
<section class="card stage">
<h2 class="title">${title(icon('ear', 16), copy.steps.listen)}</h2>
<button type="button" class="play" data-testid="play" aria-label="${t(copy.play.play)}">${icon('play', 32)}${icon('square', 28)}</button>
<div class="seg">${button('mode-original', copy.play.original)}${button('mode-processed', copy.play.loss)}</div>
<p class="error" data-testid="error" role="alert" hidden></p>
</section>
<details class="card" data-testid="advanced">
<summary class="title">${title(icon('sliders-horizontal', 16), copy.steps.advanced)}</summary>
</details>
<p class="made" data-testid="made-note">${t(copy.app.made)}</p>`;
}
