const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const createApp = require('../app');
const { setStorageAdapter } = require('../services/storageService');
const ShareLink = require('../models/ShareLink');
const FileVersion = require('../models/FileVersion');
const TenantBlob = require('../models/TenantBlob');

// Minimal valid magic-byte buffers for tests
function makePdf(label = 'doc', extraBytes = 0) {
  const head = Buffer.from(`%PDF-1.4\n% ${label}\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n`);
  return extraBytes > 0 ? Buffer.concat([head, Buffer.alloc(extraBytes, 0x20)]) : head;
}

function makePng(label = 'img') {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, Buffer.from(label)]);
}

function makeDocx(label = 'docx') {
  const sig = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
  return Buffer.concat([sig, Buffer.from(label)]);
}

// In-memory test storage adapter (ONLY used in tests; production uses Supabase Storage)
function createMemoryStorageAdapter() {
  const objects = new Map();
  return {
    objects,
    async uploadObject(key, buffer) {
      objects.set(key, Buffer.from(buffer));
      return { storageKey: key, bucket: 'test-bucket' };
    },
    async downloadObject(key) {
      if (!objects.has(key)) {
        const err = new Error('Object not found');
        err.statusCode = 404;
        throw err;
      }
      return Buffer.from(objects.get(key));
    },
    async deleteObject(key) {
      return objects.delete(key);
    },
  };
}

let mongoServer;
let server;
let baseUrl;
let storageAdapter;

async function apiRequest(path, { method = 'GET', token, body, formData } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: formData ? formData : body !== undefined ? JSON.stringify(body) : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = await res.json();
    return { status: res.status, headers: res.headers, json };
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, buffer: buf };
}

function buildForm(filename, buffer, mimeType) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), filename);
  return form;
}

describe('CampusDrive API End-to-End Test Suite', () => {
  let ownerToken, memberToken, outsiderToken;
  let tenantAId, tenantBId;
  let inviteCode;
  let uploadedFileId;
  let shareToken;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-jwt-secret-key-for-automated-suite-only';
    process.env.ROLL_NO = '2300320109999';
    process.env.FRONTEND_URL = 'https://campusdrive-test.vercel.app';

    storageAdapter = createMemoryStorageAdapter();
    setStorageAdapter(storageAdapter);

    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  test('GET /health returns roll_no, problem=3, and commit field', async () => {
    const res = await apiRequest('/health');
    assert.equal(res.status, 200);
    assert.equal(res.json.roll_no, '2300320109999');
    assert.equal(res.json.problem, 3);
    assert.equal(typeof res.json.commit, 'string');
  });

  test('GET /api/config returns mandatory system limits', async () => {
    const res = await apiRequest('/api/config');
    assert.equal(res.status, 200);
    assert.equal(res.json.maxTenantStorageMB, 15);
    assert.equal(res.json.shareLinkExpiryMinutes, 10);
    assert.equal(res.json.maxRetainedVersions, 3);
    assert.deepEqual(res.json.allowedExtensions, ['pdf', 'png', 'jpg', 'jpeg', 'docx']);
  });

  test('Registration, duplicate rejection, login, and logout revocation', async () => {
    const reg1 = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { name: 'Anant Owner', email: 'owner@abes.ac.in', password: 'Password123!' },
    });
    assert.equal(reg1.status, 201);
    ownerToken = reg1.json.token;

    const dup = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { name: 'Duplicate', email: 'owner@abes.ac.in', password: 'Password123!' },
    });
    assert.equal(dup.status, 409);

    const badLogin = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'owner@abes.ac.in', password: 'WrongPassword' },
    });
    assert.equal(badLogin.status, 401);

    // Register temporary user and test server-side logout revocation
    const temp = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { name: 'Temp User', email: 'temp@abes.ac.in', password: 'Password123!' },
    });
    const tempToken = temp.json.token;
    const logoutRes = await apiRequest('/api/auth/logout', { method: 'POST', token: tempToken });
    assert.equal(logoutRes.status, 200);
    const revokedRes = await apiRequest('/api/auth/me', { token: tempToken });
    assert.equal(revokedRes.status, 401);

    // Register member and outsider
    const reg2 = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { name: 'Club Member', email: 'member@abes.ac.in', password: 'Password123!' },
    });
    memberToken = reg2.json.token;

    const reg3 = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { name: 'Other Club', email: 'outsider@abes.ac.in', password: 'Password123!' },
    });
    outsiderToken = reg3.json.token;
  });

  test('Tenant creation, invite code joining, and RBAC checks', async () => {
    const tA = await apiRequest('/api/tenants', {
      method: 'POST',
      token: ownerToken,
      body: { name: 'ABES Coding Club', category: 'Club' },
    });
    assert.equal(tA.status, 201);
    assert.equal(tA.json.tenant.role, 'owner');
    tenantAId = tA.json.tenant.id;
    inviteCode = tA.json.tenant.inviteCode;
    assert.ok(inviteCode && inviteCode.length >= 6);

    const tB = await apiRequest('/api/tenants', {
      method: 'POST',
      token: outsiderToken,
      body: { name: 'ABES Robotics Dept', category: 'Department' },
    });
    assert.equal(tB.status, 201);
    tenantBId = tB.json.tenant.id;

    // Member joins Tenant A via invite code
    const join = await apiRequest('/api/tenants/join', {
      method: 'POST',
      token: memberToken,
      body: { inviteCode },
    });
    assert.equal(join.status, 201);
    assert.equal(join.json.tenant.role, 'member');

    // Member cannot regenerate invite code
    const forbiddenRegen = await apiRequest('/api/tenants/invite/regenerate', {
      method: 'POST',
      token: memberToken,
    });
    assert.equal(forbiddenRegen.status, 403);
  });

  test('Reject unsupported file types and spoofed extensions', async () => {
    const txtUpload = await apiRequest('/api/files', {
      method: 'POST',
      token: ownerToken,
      formData: buildForm('notes.txt', Buffer.from('plain text'), 'text/plain'),
    });
    assert.equal(txtUpload.status, 400);

    const spoofPdf = await apiRequest('/api/files', {
      method: 'POST',
      token: ownerToken,
      formData: buildForm('fake.pdf', Buffer.from('NOT A REAL PDF'), 'application/pdf'),
    });
    assert.equal(spoofPdf.status, 400);
  });

  test('Upload valid files, verify SHA-256 deduplication, and download', async () => {
    const pdfBuf = makePdf('version-1-content', 512);
    const up1 = await apiRequest('/api/files', {
      method: 'POST',
      token: ownerToken,
      formData: buildForm('hackathon-guide.pdf', pdfBuf, 'application/pdf'),
    });
    assert.equal(up1.status, 201);
    assert.equal(up1.json.isDeduplicated, false);
    uploadedFileId = up1.json.file.id;

    // Upload identical content under a different filename -> deduplicated (0 extra bytes!)
    const upDup = await apiRequest('/api/files', {
      method: 'POST',
      token: memberToken,
      formData: buildForm('hackathon-copy.pdf', pdfBuf, 'application/pdf'),
    });
    assert.equal(upDup.status, 201);
    assert.equal(upDup.json.isDeduplicated, true);
    assert.equal(upDup.json.usage.usedBytes, pdfBuf.length);
    assert.equal(upDup.json.usage.savedBytes, pdfBuf.length);

    // Download returns exact original bytes
    const dl = await apiRequest(`/api/files/${uploadedFileId}/download`, {
      token: memberToken,
    });
    assert.equal(dl.status, 200);
    assert.deepEqual(dl.buffer, pdfBuf);
  });

  test('Versioning: 4th version auto-evicts oldest (v1) and restore creates new version', async () => {
    const v2Buf = makePdf('version-2-content', 200);
    const v3Buf = makePdf('version-3-content', 300);
    const v4Buf = makePdf('version-4-content', 400);

    await apiRequest('/api/files', {
      method: 'POST',
      token: ownerToken,
      formData: buildForm('hackathon-guide.pdf', v2Buf, 'application/pdf'),
    });
    await apiRequest('/api/files', {
      method: 'POST',
      token: ownerToken,
      formData: buildForm('hackathon-guide.pdf', v3Buf, 'application/pdf'),
    });
    const up4 = await apiRequest('/api/files', {
      method: 'POST',
      token: ownerToken,
      formData: buildForm('hackathon-guide.pdf', v4Buf, 'application/pdf'),
    });
    assert.equal(up4.status, 200);
    assert.deepEqual(up4.json.evictedVersions, [1]);

    const versRes = await apiRequest(`/api/files/${uploadedFileId}/versions`, {
      token: ownerToken,
    });
    assert.equal(versRes.status, 200);
    assert.deepEqual(
      versRes.json.versions.map((v) => v.versionNumber),
      [4, 3, 2]
    );

    // Restore v2 -> creates v5 and evicts v2 (retaining [5, 4, 3])
    const v2 = versRes.json.versions.find((v) => v.versionNumber === 2);
    const restoreRes = await apiRequest(
      `/api/files/${uploadedFileId}/versions/${v2.id}/restore`,
      { method: 'POST', token: ownerToken }
    );
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.json.restoredVersion.versionNumber, 5);
    assert.deepEqual(restoreRes.json.evictedVersions, [2]);

    const dlRestored = await apiRequest(`/api/files/${uploadedFileId}/download`, {
      token: ownerToken,
    });
    assert.deepEqual(dlRestored.buffer, v2Buf);
  });

  test('Expiring share links work publicly and return HTTP 410 after 10 minutes', async () => {
    const shareRes = await apiRequest(`/api/files/${uploadedFileId}/share`, {
      method: 'POST',
      token: ownerToken,
    });
    assert.equal(shareRes.status, 201);
    shareToken = shareRes.json.token;
    assert.equal(shareRes.json.expiresInMinutes, 10);
    assert.ok(shareRes.json.shareUrl.includes(`/s/${shareToken}`));

    // Metadata endpoint works without auth
    const meta = await apiRequest(`/api/share/${shareToken}`);
    assert.equal(meta.status, 200);
    assert.equal(meta.json.fileName, 'hackathon-guide.pdf');

    // Public download works without auth
    const pubDl = await apiRequest(`/s/${shareToken}`);
    assert.equal(pubDl.status, 200);
    assert.ok(pubDl.buffer.length > 0);

    // Force expiry past 10 minutes -> must return HTTP 410 Gone
    await ShareLink.updateOne(
      { token: shareToken },
      { $set: { expiresAt: new Date(Date.now() - 5000) } }
    );
    const expiredMeta = await apiRequest(`/api/share/${shareToken}`);
    assert.equal(expiredMeta.status, 410);
    const expiredDl = await apiRequest(`/s/${shareToken}`);
    assert.equal(expiredDl.status, 410);
  });

  test('Strict tenant isolation blocks cross-tenant access and spoofing', async () => {
    // Outsider cannot see Tenant A's files
    const listB = await apiRequest('/api/files', { token: outsiderToken });
    assert.equal(listB.status, 200);
    assert.equal(listB.json.files.length, 0);

    // Outsider cannot download, view, share, or delete Tenant A's file by ID
    assert.equal((await apiRequest(`/api/files/${uploadedFileId}`, { token: outsiderToken })).status, 404);
    assert.equal((await apiRequest(`/api/files/${uploadedFileId}/download`, { token: outsiderToken })).status, 404);
    assert.equal((await apiRequest(`/api/files/${uploadedFileId}/share`, { method: 'POST', token: outsiderToken })).status, 404);
    assert.equal((await apiRequest(`/api/files/${uploadedFileId}`, { method: 'DELETE', token: outsiderToken })).status, 404);

    // Outsider cannot access Tenant A's usage endpoint
    const crossUsage = await apiRequest(`/api/tenants/${tenantAId}/usage`, {
      token: outsiderToken,
    });
    assert.equal(crossUsage.status, 403);

    // Member cannot delete owner's file
    const memDel = await apiRequest(`/api/files/${uploadedFileId}`, {
      method: 'DELETE',
      token: memberToken,
    });
    assert.equal(memDel.status, 403);
  });

  test('Storage quota strictly enforces 15 MB limit with exact numbers', async () => {
    // Upload 10 MB file into Tenant B
    const big10MB = makePng('10mb').subarray(0, 8);
    const full10MB = Buffer.concat([big10MB, Buffer.alloc(10 * 1024 * 1024 - 8, 1)]);
    const up10 = await apiRequest('/api/files', {
      method: 'POST',
      token: outsiderToken,
      formData: buildForm('banner-10mb.png', full10MB, 'image/png'),
    });
    assert.equal(up10.status, 201);

    // Upload 6 MB file into Tenant B -> must fail with 413 and exact quota numbers
    const full6MB = Buffer.concat([makeDocx('6mb').subarray(0, 4), Buffer.alloc(6 * 1024 * 1024 - 4, 2)]);
    const up6 = await apiRequest('/api/files', {
      method: 'POST',
      token: outsiderToken,
      formData: buildForm('brochure-6mb.docx', full6MB, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    });
    assert.equal(up6.status, 413);
    assert.equal(up6.json.details.currentUsedBytes, 10 * 1024 * 1024);
    assert.equal(up6.json.details.requestedFileBytes, 6 * 1024 * 1024);
    assert.equal(up6.json.details.availableBytes, 5 * 1024 * 1024);
    assert.equal(up6.json.details.maxAllowedBytes, 15 * 1024 * 1024);

    // Delete 10 MB file -> quota immediately frees to 0
    const delRes = await apiRequest(`/api/files/${up10.json.file.id}`, {
      method: 'DELETE',
      token: outsiderToken,
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json.usage.usedBytes, 0);

    // Now the 6 MB upload succeeds!
    const retry6 = await apiRequest('/api/files', {
      method: 'POST',
      token: outsiderToken,
      formData: buildForm('brochure-6mb.docx', full6MB, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    });
    assert.equal(retry6.status, 201);
  });

  test('Activity logs record upload, download, share, restore, and delete per tenant', async () => {
    await apiRequest(`/api/files/${uploadedFileId}`, {
      method: 'DELETE',
      token: ownerToken,
    });

    const acts = await apiRequest('/api/activities?limit=50', { token: ownerToken });
    assert.equal(acts.status, 200);
    const actions = new Set(acts.json.activities.map((a) => a.action));
    assert.ok(actions.has('upload'));
    assert.ok(actions.has('download'));
    assert.ok(actions.has('share'));
    assert.ok(actions.has('restore'));
    assert.ok(actions.has('delete'));

    // Verify no leftover versions in Tenant A for deleted file
    const remainingVers = await FileVersion.countDocuments({ fileId: uploadedFileId });
    assert.equal(remainingVers, 0);

    // Tenant A's copy file still references the v1 blob? Wait: v1 was evicted, so copy file has its own blob!
    const blobsA = await TenantBlob.find({ tenantId: tenantAId }).lean();
    assert.equal(blobsA.length, 1);

    // Usage endpoint for Tenant B shows 6 MB and real snapshots
    const usageB = await apiRequest(`/api/tenants/${tenantBId}/usage`, { token: outsiderToken });
    assert.equal(usageB.status, 200);
    assert.equal(usageB.json.usedBytes, 6 * 1024 * 1024);
    assert.ok(usageB.json.history.length >= 2);
  });
});
