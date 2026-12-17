import { generateKeyPairSync, createSign } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ISSUER = 'http://load-test.localhost';
const ORIGIN = 'http://localhost:5173';
const USERS = Number(process.argv[2] ?? 50);
const LIFETIME_SECONDS = 4 * 60 * 60;

const output = join(dirname(fileURLToPath(import.meta.url)), '.generated');

function base64Url(value) {
  return Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
}

function sign(payload, privateKey) {
  const unsigned = `${base64Url({ alg: 'RS256', typ: 'JWT' })}.${base64Url(payload)}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(privateKey).toString('base64url');
  return `${unsigned}.${signature}`;
}

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const now = Math.floor(Date.now() / 1000);
const tokens = Array.from({ length: USERS }, (_, index) => sign({
  iss: ISSUER,
  sub: `user_load_test_${index}`,
  azp: ORIGIN,
  email: `load-test-${index}@example.com`,
  email_verified: true,
  sts: 'active',
  iat: now,
  nbf: now,
  exp: now + LIFETIME_SECONDS,
}, privateKey));

const publicKeyBody = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

mkdirSync(output, { recursive: true });
writeFileSync(join(output, 'tokens.json'), JSON.stringify(tokens));
writeFileSync(join(output, 'load.env'), `CLERK_ISSUER=${ISSUER}\nCLERK_JWT_KEY=${publicKeyBody}\n`);
console.log(`Wrote ${USERS} tokens valid for ${LIFETIME_SECONDS / 3600} hours to ${output}`);
