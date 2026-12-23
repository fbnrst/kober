import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { guessAisle, aisleOf, aisleKey, groupByAisle, sanitizeOverrides, withChoice, AISLES, OTHER, MAX_OVERRIDES } from '../public/aisles.js';

test('everyday items land in the aisle a shopper expects', () => {
  const expect = {
    produce: ['Äpfel', 'Rote Bete', 'Chicorée', 'Weißkohl', 'Zuckerschoten', 'Gurke', 'Zuckermais'],
    dairy: ['Eier', 'Eier Freiland', 'Ei', 'Rührei', 'Hafer Barista', 'Haferdrink', 'H-Milch', 'Mandelmilch'],
    chilled: ['Tofu', 'Milch', 'Frischkäse', 'Butter', 'Nachtisch', 'Joghurt', 'Hackfleisch', 'Räucherlachs', 'Bratwurst', 'Hühnerbrust', 'Flammkuchenteig'],
    bakery: ['Brötchen', 'Vollkornbrot', 'Käsekuchen', 'Laugenbrezel'],
    frozen: ['Tiefkühlpizza', 'Pommes', 'Eis', 'Beeren TK', 'Erbsen TK', 'Erbsen tk', 'Spinat Tiefkühl', 'Tiefkühlerbsen'],
    spreads: ['Bionella', 'Zwergenwiese', 'Erdnussmuß', 'Honig', 'Marmelade', 'Harissa', 'Tahin', 'Tahini', 'Mandelmuss', 'Erdnusscreme'],
    cereal: ['Müsli', 'Haferflocken', 'Cornflakes', 'Granola'],
    baking: ['Mehl', 'Zucker', 'Dattelsüße', 'Backpulver', 'Puddingpulver'],
    pasta: ['Nudeln', 'Reis', 'Couscous'],
    meals: ['Sojaschnetzel', 'Tütensuppe', 'Gemüsesuppe', 'Fertiggericht'],
    canned: ['Tomaten Dose', 'Gurken Glas', 'Gemüsebrühe', 'Apfelmus', 'Sonnenblumenöl', 'Balsamico', 'Olivenöl', 'Zwergensauce', 'Tomatenmark', 'Pizzatomaten', 'Passata', 'Tomatenpassata', 'Passierte Tomaten', 'Tomaten passiert', 'Dosentomaten', 'Schältomaten', 'Gehackte Tomaten', 'Tomaten stückig', 'Geschälte Tomaten', 'Polpa', 'Sugo', 'Hot Sauce', 'Kichererbsen', 'Bohnen', 'Weiße Bohnen', 'Kidneybohnen', 'Mais'],
    spices: ['Paprikapulver', 'Kurkuma', 'Salz', 'Zimt', 'Schwarzkümmel', 'Kümmel'],
    coffee: ['Kaffee', 'Kaffeebohnen', 'Kräutertee'],
    snacks: ['Paranusskerne', 'Datteln', 'Mandeln', 'Schokolade', 'Rosinen'],
    drinks: ['Apfelsaft', 'Mineralwasser', 'Bier', 'Eistee', 'Wein', 'Mate', 'Club-Mate'],
    household: ['Spülmittel', 'Toilettenpapier', 'Kaffeefilter', 'Blumen', 'Zahnpasta'],
  };
  for (const [aisle, names] of Object.entries(expect)) for (const n of names) assert.equal(guessAisle(n), aisle, `${n} should be ${aisle}`);
});

test('compounds follow their last word, so a modifier does not decide', () => {
  assert.equal(guessAisle('Apfelsaft'), 'drinks');
  assert.equal(guessAisle('Apfel'), 'produce');
  assert.equal(guessAisle('Sonnenblumenöl'), 'canned'); // not "Blumen"
  assert.equal(guessAisle('Reis'), 'pasta'); // "ei" inside a word means nothing
  assert.equal(guessAisle('Seife'), 'household');
});

test('unknown items are "other", never a guess', () => {
  for (const n of ['Frühstück', 'das Zeug für Sonntag', 'xyz', '']) assert.equal(aisleOf(n), OTHER);
});

test('a learned choice wins over the dictionary, and "automatic" removes it', () => {
  let o = withChoice({}, 'Milch', 'household');
  assert.equal(aisleOf('milch ', o), 'household');
  assert.equal(aisleOf('Milch', withChoice(o, 'MILCH', null)), 'chilled');
  assert.equal(aisleKey('Möhren!'), 'moehren');
});

test('groups come in walking order, only non-empty ones, chilled and frozen below other, order inside kept', () => {
  const items = ['Seife', 'unbekannt', 'Milch', 'Apfel', 'Birne'].map((title, n) => ({ id: 'i' + n, title }));
  const g = groupByAisle(items);
  assert.deepEqual(g.map(x => x.aisle), ['produce', 'household', 'other', 'chilled']);
  assert.deepEqual(g[0].items.map(i => i.title), ['Apfel', 'Birne']);
  assert.deepEqual(g.map(x => x.aisle).filter(a => a !== OTHER), AISLES.filter(a => g.some(x => x.aisle === a)));
});

test('stored choices are validated and bounded', () => {
  assert.deepEqual(sanitizeOverrides(null), {});
  assert.deepEqual(sanitizeOverrides([1]), {});
  assert.deepEqual(sanitizeOverrides({ reis: 'dry' }), {}, 'the former pantry group is gone, its choices fall back to automatic');
  assert.deepEqual(sanitizeOverrides({ milch: 'dairy', Bad: 'dairy', x: 'nope', 'a b': 'other' }), { milch: 'dairy', 'a b': 'other' });
  let o = {};
  for (let n = 0; n < MAX_OVERRIDES + 20; n++) o = withChoice(o, 'item ' + 'abcdefghij'[n % 10] + n, 'pasta');
  assert.equal(Object.keys(o).length, MAX_OVERRIDES);
  assert.ok(!('item a0' in o), 'the oldest choice made room');
});

test('the fixture list of everyday items is mostly resolved and almost never "other"', () => {
  const words = fs.readFileSync(new URL('./../scripts/fixtures/typical-items.txt', import.meta.url), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#') && !l.includes(' => ') && !l.includes(' != '));
  const other = words.filter(w => aisleOf(w) === OTHER);
  assert.ok(other.length <= 4, `too many unresolved: ${other.join(', ')}`);
});
