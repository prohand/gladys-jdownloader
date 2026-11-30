import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps the credentials, trimming the email', () => {
  const config = normalizeConfig({ email: '  me@example.com ', password: ' p a ss ' });
  assert.equal(config.email, 'me@example.com');
  // A password is taken as typed: spaces can be part of it.
  assert.equal(config.password, ' p a ss ');
});

test('normalizeConfig coerces a numeric string coming from a form', () => {
  const config = normalizeConfig({ poll_frequency: '600' });
  assert.equal(config.poll_frequency, 600);
});

test('normalizeConfig never polls faster than once a minute', () => {
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 60);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 60);
});
