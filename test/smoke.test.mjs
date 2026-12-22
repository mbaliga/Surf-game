import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPOTS } from '../src/sim/spots.js';
test('three breaks', () => assert.equal(SPOTS.length, 3));
