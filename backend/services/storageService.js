const { createClient } = require('@supabase/supabase-js');
const AppError = require('../utils/errors');

let supabaseClient = null;
let bucketVerified = false;
let customAdapter = null;

function getBucketName() {
  return process.env.SUPABASE_BUCKET || 'campusdrive-files';
}

function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new AppError(
      'Cloud object storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      503,
      null,
      'STORAGE_NOT_CONFIGURED'
    );
  }

  supabaseClient = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return supabaseClient;
}

/**
 * Allows injecting an in-memory adapter exclusively during automated test runs.
 * Production always uses Supabase Storage and never writes files to local disk.
 */
function setStorageAdapter(adapter) {
  customAdapter = adapter;
  bucketVerified = false;
}

function isConfigured() {
  if (customAdapter) return true;
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

async function ensureBucket() {
  if (customAdapter) return true;
  if (bucketVerified) return true;

  const client = getSupabaseClient();
  const bucket = getBucketName();

  const { data: existing, error: getErr } = await client.storage.getBucket(bucket);
  if (!getErr && existing) {
    // Ensure bucket remains private
    if (existing.public) {
      await client.storage.updateBucket(bucket, { public: false });
    }
    bucketVerified = true;
    return true;
  }

  const { error: createErr } = await client.storage.createBucket(bucket, {
    public: false,
    fileSizeLimit: 15 * 1024 * 1024,
  });

  if (createErr && !/already exists/i.test(createErr.message || '')) {
    throw new AppError(
      `Failed to initialize Supabase bucket "${bucket}": ${createErr.message}`,
      502,
      null,
      'STORAGE_INIT_ERROR'
    );
  }

  bucketVerified = true;
  return true;
}

async function uploadObject(storageKey, buffer, mimeType) {
  if (customAdapter) {
    return customAdapter.uploadObject(storageKey, buffer, mimeType);
  }

  await ensureBucket();
  const client = getSupabaseClient();
  const bucket = getBucketName();

  const { error } = await client.storage.from(bucket).upload(storageKey, buffer, {
    contentType: mimeType,
    upsert: false,
  });

  // With content-addressed keys, an existing identical blob is safe to keep.
  if (error && !/already exists|Duplicate/i.test(error.message || '')) {
    throw new AppError(
      `Cloud storage upload failed: ${error.message}`,
      502,
      null,
      'STORAGE_UPLOAD_ERROR'
    );
  }

  return { storageKey, bucket };
}

async function downloadObject(storageKey) {
  if (customAdapter) {
    return customAdapter.downloadObject(storageKey);
  }

  await ensureBucket();
  const client = getSupabaseClient();
  const bucket = getBucketName();

  const { data, error } = await client.storage.from(bucket).download(storageKey);
  if (error || !data) {
    throw new AppError(
      `Cloud storage download failed: ${error ? error.message : 'Object not found'}`,
      error && /not found/i.test(error.message || '') ? 404 : 502,
      null,
      'STORAGE_DOWNLOAD_ERROR'
    );
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function deleteObject(storageKey) {
  if (customAdapter) {
    return customAdapter.deleteObject(storageKey);
  }

  await ensureBucket();
  const client = getSupabaseClient();
  const bucket = getBucketName();

  const { error } = await client.storage.from(bucket).remove([storageKey]);
  if (error) {
    console.error(`[Storage] Warning: failed to delete "${storageKey}":`, error.message);
    return false;
  }
  return true;
}

function buildTenantBlobKey(tenantId, contentHash, extension) {
  return `tenants/${String(tenantId)}/blobs/${contentHash}.${extension}`;
}

module.exports = {
  getBucketName,
  isConfigured,
  ensureBucket,
  uploadObject,
  downloadObject,
  deleteObject,
  buildTenantBlobKey,
  setStorageAdapter,
};
