import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { videoObject } from '../src/lib/video-schema.mjs';

const film = { id: 'abc', titel: 'T', beskrivning: 'B', publicerad: '2026-03-22T04:16:27-07:00', sekunder: 84 };

test('VideoObject har fälten som Google kräver', () => {
  const v = videoObject(film);
  for (const f of ['name', 'description', 'thumbnailUrl', 'uploadDate', 'embedUrl']) assert.ok(v[f]?.length, f);
  assert.equal(v.duration, 'PT1M24S');
});

test('en film utan obligatoriskt fält stoppar bygget', () => {
  for (const f of Object.keys(film)) assert.throws(() => videoObject({ ...film, [f]: undefined }), undefined, f);
  assert.throws(() => videoObject({ ...film, publicerad: '2026-03-22' }));
});

test('ingen sida skriver VideoObject för hand', () => {
  const filer = readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.astro'));
  assert.ok(filer.length > 50);
  for (const f of filer) assert.ok(!/["']VideoObject["']/.test(readFileSync(join('src', f), 'utf8')), `${f}: använd src/lib/video-schema.mjs`);
});
