import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { KITS, kitLessonHref, parseKit } from '../src/lib/kits.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('на главной 4 набора без слайдера, старые cookie spike/ev3 ведут в spike-ev3', () => {
  assert.deepEqual(
    KITS.map((item) => item.id),
    ['spike-ev3', 'wedo', 'arduino', 'vex'],
  );
  assert.equal(parseKit('bs-kit=spike'), 'spike-ev3');
  assert.equal(parseKit('bs-kit=ev3'), 'spike-ev3');
  assert.equal(parseKit('bs-kit=wedo'), 'wedo');
  assert.equal(kitLessonHref('spike-ev3'), '/play');
  assert.equal(kitLessonHref('wedo'), '/kit/wedo');

  const selector = read('src/components/home/kit-selector.tsx');
  assert.doesNotMatch(selector, /skiper47|Carousel_001/);
  assert.match(selector, /kit-grid/);
});

test('фото постеров лежат на месте, авторы CC BY-SA названы', () => {
  const poster = read('src/components/home/kit-poster.tsx');
  const photos = [
    ...poster.matchAll(/photo: "\/([^"]+)"/g),
    ...poster.matchAll(/href="\/(kit-posters\/[^"]+)"/g),
  ].map((match) => match[1]);
  assert.ok(photos.length >= 5);
  for (const photo of photos) assert.ok(readFileSync(new URL(`../public/${photo}`, import.meta.url)).length > 0, photo);
  for (const author of ['Simonwilmot', 'Noah Wulf']) {
    assert.ok(poster.includes(author), author);
    assert.ok(read('public/kit-posters/CREDITS.md').includes(author), author);
  }
});

test('каталог /instructions возвращает чипы Все / SPIKE / EV3', () => {
  const page = read('src/app/instructions/page.tsx');
  assert.match(page, /label: "Все"/);
  assert.match(page, /label: "SPIKE"/);
  assert.match(page, /label: "EV3"/);
});
