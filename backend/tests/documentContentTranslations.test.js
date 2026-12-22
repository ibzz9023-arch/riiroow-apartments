import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareHandoverTranslations } from '../src/handoverRoutes.js';

const source = {
  roomConditions: [{ room: 'Bedroom', condition: 'Good', notes: 'Paint is clean.' }],
  inventory: [{ item: 'Air conditioner', condition: 'Working', notes: 'Remote included.' }],
  keysAndAccessItems: [{ item: 'Main door key', quantity: '2', notes: 'Two copies.' }],
  notes: 'Manager checked the apartment.',
};
const translated = {
  roomConditions: [{ room: 'Qolka jiifka', condition: 'Good', notes: 'Rinjigu waa nadiif.' }],
  inventory: [{ item: 'Qaboojiye', condition: 'Working', notes: 'Remote ayaa ku jira.' }],
  keysAndAccessItems: [{ item: 'Furaha albaabka weyn', quantity: '2', notes: 'Laba nuqul.' }],
  notes: 'Maamuluhu wuxuu hubiyey guriga.',
};

test('handover translation is accepted only when it matches the exact English source', () => {
  assert.deepEqual(prepareHandoverTranslations('so', source, { so: { source, translated } }), { so: { source, translated } });
  assert.throws(() => prepareHandoverTranslations('so', source, {}), /Complete the automatic translation/);
  assert.throws(() => prepareHandoverTranslations('so', { ...source, notes: 'Changed after translation' }, { so: { source, translated } }), /Complete the automatic translation/);
});

test('English handovers do not require or retain a translated copy', () => {
  assert.deepEqual(prepareHandoverTranslations('en', source, {}), {});
});

test('handover translation rejects blank translated human-authored fields', () => {
  const incomplete = { ...translated, roomConditions: [{ ...translated.roomConditions[0], notes: '' }] };
  assert.throws(() => prepareHandoverTranslations('so', source, { so: { source, translated: incomplete } }), /translation is incomplete/);
});
