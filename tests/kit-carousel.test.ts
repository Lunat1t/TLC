import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('карусель наборов замкнута по кругу', () => {
  const selector = read('src/components/home/kit-selector.tsx');
  assert.match(selector, /const LOOP = \[\.\.\.KITS, \.\.\.KITS\]/);
  assert.match(selector, /\n\s+loop\n/);
  assert.match(read('src/components/ui/skiper-ui/skiper47.tsx'), /slideToLoop\(activeIndex\)/);
});

test('фото постеров лежат на месте, авторы CC BY-SA названы', () => {
  const poster = read('src/components/home/kit-poster.tsx');
  const photos = [...poster.matchAll(/photo: "\/([^"]+)"/g)].map((match) => match[1]);
  assert.equal(photos.length, 5);
  for (const photo of photos) assert.ok(readFileSync(new URL(`../public/${photo}`, import.meta.url)).length > 0, photo);
  for (const author of ['Simonwilmot', 'Noah Wulf']) {
    assert.ok(poster.includes(author), author);
    assert.ok(read('public/kit-posters/CREDITS.md').includes(author), author);
  }
});

test('карусель наборов позволяет тач-перетаскивание поверх кнопок карточек', () => {
  const skiper = read('src/components/ui/skiper-ui/skiper47.tsx');
  const selector = read('src/components/home/kit-selector.tsx');
  const css = read('src/components/home/kit-selector.css');
  assert.match(skiper, /focusableElements="input, select, option, textarea, video, label"/);
  assert.match(skiper, /touchStartPreventDefault=\{true\}/);
  assert.match(skiper, /longSwipesRatio=\{0\.15\}/);
  assert.match(skiper, /preventClicks=\{true\}/);
  assert.match(selector, /event\.detail === 0/);
  assert.match(css, /touch-action:\s*none;/);
  assert.match(css, /pointer-events:\s*none;/);
});
