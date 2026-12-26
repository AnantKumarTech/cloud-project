const mongoose = require('mongoose');

/**
 * TenantBlob stores deduplicated physical cloud objects strictly scoped per tenant.
 * Identical SHA-256 content uploaded multiple times within the SAME tenant shares
 * one Supabase Storage object and is counted ONCE toward the tenant's 15 MB quota.
 * Different tenants NEVER share blobs to maintain strict tenant isolation.
 */
const tenantBlobSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    contentHash: {
      type: String,
      required: true,
      match: /^[0-9a-f]{64}$/,
    },
    storageKey: {
      type: String,
      required: true,
      unique: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    mimeType: {
      type: String,
      required: true,
    },
    extension: {
      type: String,
      required: true,
    },
    refCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

tenantBlobSchema.index({ tenantId: 1, contentHash: 1 }, { unique: true });

module.exports = mongoose.model('TenantBlob', tenantBlobSchema);
