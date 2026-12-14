// The owner calendar: clinic follow-ups, vaccines due, visits (and suggested times), today's medicines and the
// owner's own events in one list, each with its source badge; dots only on days that have items.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarItems, daysWithItems, itemsOn, SOURCE_BADGE } from '../../mobile/src/calendarFeed.ts';

const visit = (over) => ({ id: 'v1', petId: 'p1', dateISO: '2026-12-20', time: '10:30 AM', reason: 'Vaccination', vet: '', status: 'upcoming', bookedBy: 'owner', ...over });
const input = {
  todayKey: '2026-12-14',
  visits: [
    visit({}),
    visit({ id: 'v2', status: 'completed', dateISO: '2026-12-01' }),
    visit({ id: 'v3', status: 'cancelled', dateISO: '2026-12-21' }),
    visit({ id: 'v4', pending: true, dateISO: '2026-12-22', suggestion: { iso: 'x', dateISO: '2026-12-23', time: '4:00 PM', expired: false } }),
    visit({ id: 'v5', petId: 'p2', dateISO: '2026-12-24' }),
  ],
  clinicReminders: [
    { id: 'r1', petId: 'p1', kind: 'follow_up', title: 'Ear recheck', dueISO: '2026-12-18', visitId: 'v0', clinicId: 'c', clinicName: 'Paws Clinic' },
    { id: 'r2', petId: 'p1', kind: 'vaccine', title: 'Rabies', dueISO: '2027-01-05', visitId: null, clinicId: null, clinicName: '' },
  ],
  events: [{ id: 'e1', petId: 'p1', dateKey: '2026-12-18', time: '7:00 PM', title: 'Walk' }],
  dosesToday: { p1: [{ id: 'd1', label: 'AM', medicine: 'Amoxicillin', detail: '1 ml', time: '9:00 AM', source: 'vet' }, { id: 'd2', label: 'x', medicine: 'Later', detail: '', time: '9:00 AM', source: 'vet', startISO: '2026-12-30' }] },
};

test('gathers every source with its badge, soonest first', () => {
  const items = calendarItems(input, 'p1');
  assert.deepEqual(items.map((i) => [i.dateKey, i.badge, i.title]), [
    ['2026-12-14', 'Medication', 'Amoxicillin'],
    ['2026-12-18', 'From Clinic · Follow-up', 'Ear recheck'],
    ['2026-12-18', 'Personal', 'Walk'],
    ['2026-12-20', 'Clinic Visit', 'Vaccination'],
    ['2026-12-22', 'Clinic Visit', 'Vaccination'],
    ['2026-12-23', 'Clinic Visit · Suggested', 'Vaccination'],
    ['2027-01-05', 'From Clinic · Vaccination', 'Rabies'],
  ]);
  assert.equal(items.find((i) => i.id === 'v:v4').detail, 'Waiting for the clinic to confirm');
  assert.equal(items.find((i) => i.id === 'cr:r1').detail, 'Paws Clinic');
  assert.equal(SOURCE_BADGE.clinic_vaccine, 'From Clinic · Vaccination');
});

test('follows the chosen pet, or every pet', () => {
  assert.ok(!calendarItems(input, 'p1').some((i) => i.petId === 'p2'));
  assert.deepEqual(calendarItems(input, 'p2').map((i) => i.id), ['v:v5']);
  assert.equal(calendarItems(input, 'all').length, 8);
});

test('dots only on days with items; expired suggestions and bad dates are left out', () => {
  const items = calendarItems({ ...input, visits: [visit({ suggestion: { iso: 'x', dateISO: '2026-12-25', time: '1:00 PM', expired: true } }), visit({ id: 'bad', dateISO: 'soon' })], dosesToday: {} }, 'p1');
  const days = daysWithItems(items);
  assert.ok(days.has('2026-12-20') && days.has('2026-12-18'));
  assert.ok(!days.has('2026-12-25') && !days.has('2026-12-19') && !days.has('soon'));
  assert.deepEqual(itemsOn(items, '2026-12-19'), []);
});
