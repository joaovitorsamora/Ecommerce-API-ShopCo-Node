import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { products, testimonials } from '../src/catalog.mjs';
test('catalog has 28 detailed products across four categories', () => {
  assert.equal(products.length, 28);
  for (const category of ['casual', 'formal', 'party', 'gym']) assert.equal(products.filter(product => product.style === category).length, 7);
  for (const product of products) {
    assert.ok(product.description && product.material && product.fit && product.care);
    assert.equal(product.image.length, 4);
    for (const image of product.image) assert.ok(fs.existsSync(new URL('../public' + image, import.meta.url)));
  }
  assert.equal(testimonials.length, 6);
});
