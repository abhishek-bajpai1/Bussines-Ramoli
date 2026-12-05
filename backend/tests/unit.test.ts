import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app';
import { detectAllowedFileMagic } from '../src/utils/fileMagic';
import { generateApplicationReference } from '../src/utils/reference';
import {
  CONSTITUTION_RULES,
  getConstitutionRule,
  DECLARATION_ITEMS,
} from '../src/config/constitutionRules';
import {
  signLocalVaultToken,
  verifyLocalVaultToken,
} from '../src/services/cloudinary.service';
import { signSessionToken } from '../src/middleware/auth';
import { DistributedRateLimitStore } from '../src/middleware/rateLimit';
import {
  validatePanForConstitution,
  validateGstinAgainstPan,
  validateCinForConstitution,
  validateIndividualPan,
  validateRbiBeneficialOwnership,
} from '../src/utils/rbiValidation';
import { verifyDocumentIntegrity } from '../src/utils/documentIntegrity';

// Helper to test Express app over an ephemeral localhost port without needing DB
async function withTestServer(fn: (baseUrl: string) => Promise<void>) {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Unit: File magic-byte detector allows genuine PDF, JPEG, and PNG', () => {
  const pdf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  assert.deepEqual(detectAllowedFileMagic(pdf), {
    extension: 'pdf',
    mimeType: 'application/pdf',
  });
  assert.deepEqual(detectAllowedFileMagic(jpg), {
    extension: 'jpg',
    mimeType: 'image/jpeg',
  });
  assert.deepEqual(detectAllowedFileMagic(png), {
    extension: 'png',
    mimeType: 'image/png',
  });
});

test('Unit: File magic-byte detector rejects spoofed HTML, SVG, scripts, and empty buffers', () => {
  const html = Buffer.from('<html><script>alert(1)</script></html>');
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const elf = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01]);
  const empty = Buffer.alloc(0);

  assert.equal(detectAllowedFileMagic(html), null);
  assert.equal(detectAllowedFileMagic(svg), null);
  assert.equal(detectAllowedFileMagic(elf), null);
  assert.equal(detectAllowedFileMagic(empty), null);
});

test('Unit: Application reference generator produces valid unique BCO-YYYY-XXXXXX codes', () => {
  const seen = new Set<string>();
  const year = new Date().getFullYear();
  const pattern = new RegExp(`^BCO-${year}-[A-F0-9]{6}$`);

  for (let i = 0; i < 100; i++) {
    const ref = generateApplicationReference();
    assert.match(ref, pattern);
    assert.equal(seen.has(ref), false);
    seen.add(ref);
  }
});

test('Unit: Constitution rules enforce Indian entity-specific requirements and checklists', () => {
  assert.equal(Object.keys(CONSTITUTION_RULES).length, 8);

  const pvtLtd = getConstitutionRule('PRIVATE_LIMITED');
  assert.equal(pvtLtd.requiresCin, true);
  assert.equal(pvtLtd.requiresLlpin, false);
  assert.equal(pvtLtd.requiresOwnershipTotal100, true);
  assert.equal(pvtLtd.minPeople, 2);
  assert.ok(pvtLtd.documents.some((d) => d.categoryCode === 'MOA_AOA' && d.required));

  const llp = getConstitutionRule('LLP');
  assert.equal(llp.requiresCin, false);
  assert.equal(llp.requiresLlpin, true);
  assert.ok(llp.documents.some((d) => d.categoryCode === 'LLP_AGREEMENT' && d.required));

  const prop = getConstitutionRule('PROPRIETORSHIP');
  assert.equal(prop.minPeople, 1);
  assert.equal(prop.requiresOwnershipTotal100, false);
  assert.ok(
    prop.documents.some((d) => d.categoryCode === 'SHOP_ESTABLISHMENT_OR_UDYAM' && d.required)
  );

  assert.ok(DECLARATION_ITEMS.length >= 4);
});

test('Unit: Local vault HMAC token verification rejects expired or tampered tokens', () => {
  const docId = '65f000000000000000000001';
  const futureExp = Math.floor(Date.now() / 1000) + 300;
  const pastExp = Math.floor(Date.now() / 1000) - 10;

  const validSig = signLocalVaultToken(docId, futureExp);
  assert.equal(verifyLocalVaultToken(docId, futureExp, validSig), true);

  // Tampered docId
  assert.equal(verifyLocalVaultToken('65f000000000000000000002', futureExp, validSig), false);

  // Tampered signature
  const tamperedSig = validSig.slice(0, -2) + (validSig.endsWith('aa') ? 'bb' : 'aa');
  assert.equal(verifyLocalVaultToken(docId, futureExp, tamperedSig), false);

  // Expired timestamp
  const expiredSig = signLocalVaultToken(docId, pastExp);
  assert.equal(verifyLocalVaultToken(docId, pastExp, expiredSig), false);
});

test('API & Security: Health & config endpoints return Helmet security headers', async () => {
  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string };
    assert.equal(body.status, 'ok');

    // Helmet security headers present
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(res.headers.get('x-frame-options'));
    assert.equal(res.headers.get('x-powered-by'), null);

    const cfgRes = await fetch(`${baseUrl}/api/config/constitutions`);
    assert.equal(cfgRes.status, 200);
    const cfg = (await cfgRes.json()) as { constitutions: unknown[] };
    assert.equal(cfg.constitutions.length, 8);
  });
});

test('API & Security: Protected customer routes reject unauthenticated and forged JWT requests', async () => {
  await withTestServer(async (baseUrl) => {
    // 1. No cookie / no bearer token
    const r1 = await fetch(`${baseUrl}/api/applications`);
    assert.equal(r1.status, 401);

    // 2. Forged JWT token
    const r2 = await fetch(`${baseUrl}/api/applications`, {
      headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOiJhZG1pbiJ9.forged' },
    });
    assert.equal(r2.status, 401);

    // 3. Invalid ObjectId rejected cleanly without 500 stack trace
    const validToken = signSessionToken({
      userId: '65f000000000000000000001',
      email: 'test@example.in',
      mobile: '+919876543210',
    });
    const r3 = await fetch(`${baseUrl}/api/applications/not-an-object-id`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    assert.equal(r3.status, 404);
  });
});

test('API & Security: Zod input validation rejects malformed auth payloads cleanly', async () => {
  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/auth/firebase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: 'short' }),
    });
    assert.equal(res.status, 400);
    const data = (await res.json()) as { error: string; fieldErrors?: Record<string, string> };
    assert.ok(data.fieldErrors?.idToken);
  });
});

test('API & Security: Unknown endpoints return 404 JSON without leaking internal stack traces', async () => {
  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/admin/internal-notes`);
    assert.equal(res.status, 404);
    const data = (await res.json()) as { error: string };
    assert.equal(data.error, 'API endpoint not found.');
  });
});

test('API & Security: CORS blocks untrusted third-party origins when credentials are enabled', async () => {
  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://untrusted-origin.example' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });
});

test('Unit: DistributedRateLimitStore tracks hits, decrements, and resets keys accurately', async () => {
  const store = new DistributedRateLimitStore('test-suite');
  store.init({ windowMs: 60_000 } as never);

  const first = await store.increment('127.0.0.1');
  assert.equal(first.totalHits, 1);
  assert.ok(first.resetTime instanceof Date);

  const second = await store.increment('127.0.0.1');
  assert.equal(second.totalHits, 2);

  await store.decrement('127.0.0.1');
  const third = await store.increment('127.0.0.1');
  assert.equal(third.totalHits, 2);

  await store.resetKey('127.0.0.1');
  const afterReset = await store.increment('127.0.0.1');
  assert.equal(afterReset.totalHits, 1);
});

test('RBI KYC: PAN 4th-character, GSTIN-to-PAN, CIN, and 10% UBO rules are enforced', () => {
  // Valid Company PAN (4th char = C)
  assert.equal(validatePanForConstitution('AAACR1234F', 'PRIVATE_LIMITED'), null);
  // Personal PAN (4th char = P) rejected for Private Limited Company
  assert.ok(validatePanForConstitution('AAAPR1234F', 'PRIVATE_LIMITED'));
  // Valid Firm PAN (4th char = F) for Partnership/LLP
  assert.equal(validatePanForConstitution('AAAFR1234F', 'LLP'), null);
  // Individual PAN must have 4th char = P
  assert.equal(validateIndividualPan('ABCPE1234F'), null);
  assert.ok(validateIndividualPan('ABCCE1234F'));

  // GSTIN embedded PAN must match Entity PAN
  assert.equal(validateGstinAgainstPan('27AAACR1234F1Z5', 'AAACR1234F'), null);
  assert.ok(validateGstinAgainstPan('27BBBBB9999F1Z5', 'AAACR1234F'));
  assert.ok(validateGstinAgainstPan('99AAACR1234F1Z5', 'AAACR1234F')); // invalid state code

  // MCA CIN class must match constitution
  assert.equal(validateCinForConstitution('U12345MH2020PTC123456', 'PRIVATE_LIMITED'), null);
  assert.ok(validateCinForConstitution('U12345MH2020PLC123456', 'PRIVATE_LIMITED'));

  // PMLA / RBI 10% Beneficial Ownership threshold
  assert.ok(
    validateRbiBeneficialOwnership(
      [{ ownerName: 'A', ownerType: 'INDIVIDUAL', ownershipPercentage: 25, isBeneficialOwner: false }],
      'PRIVATE_LIMITED'
    )
  );
  assert.equal(
    validateRbiBeneficialOwnership(
      [{ ownerName: 'A', ownerType: 'INDIVIDUAL', ownershipPercentage: 25, isBeneficialOwner: true }],
      'PRIVATE_LIMITED'
    ),
    null
  );
});

test('Anti-Fake Document Integrity: rejects tiny, truncated, JS-embedded, and mismatched-extension files', () => {
  // Tiny / blank fake PDF
  const tinyPdf = Buffer.from('%PDF-1.4\n/Page\n%%EOF');
  assert.equal(verifyDocumentIntegrity(tinyPdf, 'pan.pdf').valid, false);

  // Scripted / malicious PDF (> 2KB)
  const scriptedPdf = Buffer.from(`%PDF-1.4\n/Page /JavaScript (alert(1)) ${' '.repeat(2500)}\n%%EOF`);
  const scriptRes = verifyDocumentIntegrity(scriptedPdf, 'pan.pdf');
  assert.equal(scriptRes.valid, false);
  assert.match(scriptRes.reason || '', /active scripts/i);

  // Valid clean PDF (> 2KB with /Page and %%EOF)
  const cleanPdf = Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n${' '.repeat(2500)}\n%%EOF`);
  const cleanRes = verifyDocumentIntegrity(cleanPdf, 'pan.pdf');
  assert.equal(cleanRes.valid, true);
  assert.ok(cleanRes.sha256Hash && cleanRes.sha256Hash.length === 64);

  // Extension spoofing (PDF bytes uploaded as .jpg)
  assert.equal(verifyDocumentIntegrity(cleanPdf, 'fake.jpg').valid, false);

  // Low-resolution 10x10 PNG rejected per RBI legibility minimum (300x200)
  const lowResPng = Buffer.alloc(6000);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(lowResPng, 0);
  lowResPng.write('IHDR', 12, 'ascii');
  lowResPng.writeUInt32BE(10, 16);
  lowResPng.writeUInt32BE(10, 20);
  lowResPng.write('IEND', 5990, 'ascii');
  const lowResResult = verifyDocumentIntegrity(lowResPng, 'scan.png');
  assert.equal(lowResResult.valid, false);
  assert.match(lowResResult.reason || '', /resolution/i);
});
