import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'node:crypto';
import argon2 from 'argon2';
import test from 'node:test';

const tempDirectory = join(tmpdir(), `riiroow-login-check-${process.pid}-${Date.now()}`);
mkdirSync(tempDirectory, { recursive: true });

process.env.RIIROOW_DATA_FILE = join(tempDirectory, 'store.json');
process.env.RIIROOW_LOCAL_AUTH = 'true';
// These are isolated local-store tests, not production authentication tests.
process.env.NODE_ENV = 'test';
delete process.env.RAILWAY_ENVIRONMENT;
process.env.SUPABASE_URL = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';

const { loginUser } = await import('../src/dataService.js');

const testUser = {
  id: '550e8400-e29b-41d4-a716-446655440099',
  name: 'Authentication Test',
  email: 'admin@riiroow.com',
  role: 'Admin',
  is_active: true,
  permissions: ['all'],
};

const saveTestUser = (password) => {
  writeFileSync(process.env.RIIROOW_DATA_FILE, JSON.stringify({
    users: [{ ...testUser, password }],
    units: [],
    tenants: [],
    leases: [],
    payments: [],
    maintenance: [],
  }));
};

test('Argon2id login accepts the correct password and rejects a wrong one', async () => {
  const hash = await argon2.hash('correct-test-password', {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  saveTestUser(hash);

  const success = await loginUser({
    email: 'admin@riiroow.com',
    password: 'correct-test-password',
  });

  assert.ok(success, 'correct Argon2id password should log in');
  assert.equal(success.user.email, 'admin@riiroow.com');
  assert.equal(success.user.password, undefined);
  assert.equal(
    await loginUser({ email: 'admin@riiroow.com', password: 'wrong-password' }),
    null,
  );
});

test('legacy PBKDF2 passwords remain supported', async () => {
  const legacyHash = crypto
    .pbkdf2Sync('legacy-test-password', 'riiroow-apartments-v1', 100000, 64, 'sha512')
    .toString('hex');

  saveTestUser(legacyHash);

  const result = await loginUser({
    email: 'admin@riiroow.com',
    password: 'legacy-test-password',
  });

  assert.ok(result, 'legacy PBKDF2 password should still log in');
});


test('Manager login upgrades the existing password to Argon2id without changing it', async () => {
  const existingPassword = 'manager-existing-password';
  saveTestUser(existingPassword);

  const managerUser = {
    ...testUser,
    email: 'manager@riiroow.com',
    role: 'Manager',
    password: existingPassword,
  };
  writeFileSync(process.env.RIIROOW_DATA_FILE, JSON.stringify({
    users: [managerUser],
    units: [],
    tenants: [],
    leases: [],
    payments: [],
    maintenance: [],
  }));

  const result = await loginUser({
    email: 'manager@riiroow.com',
    password: existingPassword,
  });

  assert.ok(result, 'Manager should still sign in with the existing password');
  assert.equal(result.user.password, undefined);

  const savedState = JSON.parse(
    (await import('node:fs')).readFileSync(process.env.RIIROOW_DATA_FILE, 'utf8')
  );
  const storedPassword = savedState.users[0].password;
  assert.ok(storedPassword.startsWith(String.fromCharCode(36) + 'argon2id' + String.fromCharCode(36)));
  assert.notEqual(storedPassword, existingPassword);
  assert.equal(await argon2.verify(storedPassword, existingPassword), true);
  assert.equal(await loginUser({
    email: 'manager@riiroow.com',
    password: 'incorrect-password',
  }), null);
});

test('Manager passwords already hashed with Argon2id are not rehashed on login', async () => {
  const existingPassword = 'manager-secure-password';
  const existingHash = await argon2.hash(existingPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
  writeFileSync(process.env.RIIROOW_DATA_FILE, JSON.stringify({
    users: [{
      ...testUser,
      email: 'manager@riiroow.com',
      role: 'Manager',
      password: existingHash,
    }],
    units: [],
    tenants: [],
    leases: [],
    payments: [],
    maintenance: [],
  }));

  const result = await loginUser({
    email: 'manager@riiroow.com',
    password: existingPassword,
  });
  assert.ok(result);
  const savedState = JSON.parse(
    (await import('node:fs')).readFileSync(process.env.RIIROOW_DATA_FILE, 'utf8')
  );
  assert.equal(savedState.users[0].password, existingHash);
});

test('legacy passwords for non-Manager roles upgrade to Argon2id on successful login', async () => {
  const existingPassword = 'accountant-existing-password';
  saveTestUser(existingPassword);

  const result = await loginUser({
    email: 'admin@riiroow.com',
    password: existingPassword,
  });

  assert.ok(result, 'Admin should still sign in with the existing password');
  assert.equal(result.user.password, undefined);

  const savedState = JSON.parse(
    (await import('node:fs')).readFileSync(process.env.RIIROOW_DATA_FILE, 'utf8')
  );
  const storedPassword = savedState.users[0].password;
  assert.ok(storedPassword.startsWith(String.fromCharCode(36) + 'argon2id' + String.fromCharCode(36)));
  assert.notEqual(storedPassword, existingPassword);
  assert.equal(await argon2.verify(storedPassword, existingPassword), true);
});
));
  assert.notEqual(storedPassword, existingPassword);
  assert.equal(await argon2.verify(storedPassword, existingPassword), true);
});
