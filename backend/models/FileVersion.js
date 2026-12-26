const mongoose = require('mongoose');

const fileVersionSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'File',
      required: true,
      index: true,
    },
    versionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    originalName: {
      type: String,
      required: true,
    },
    extension: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    contentHash: {
      type: String,
      required: true,
    },
    storageKey: {
      type: String,
      required: true,
    },
    blobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TenantBlob',
      required: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    uploadedByName: {
      type: String,
      required: true,
    },
    isDeduplicated: {
      type: Boolean,
      default: false,
    },
    restoredFromVersion: {
      type: Number,
      default: null,
    },
  },
  { timestamps: true }
);

fileVersionSchema.index({ fileId: 1, versionNumber: -1 }, { unique: true });
fileVersionSchema.index({ tenantId: 1, blobId: 1 });

module.exports = mongoose.model('FileVersion', fileVersionSchema);
