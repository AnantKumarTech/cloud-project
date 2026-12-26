const mongoose = require('mongoose');

const storageSnapshotSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    usedBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    logicalBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    savedBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    fileCount: {
      type: Number,
      required: true,
      min: 0,
    },
    versionCount: {
      type: Number,
      required: true,
      min: 0,
    },
    event: {
      type: String,
      default: 'update',
    },
    recordedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: false }
);

storageSnapshotSchema.index({ tenantId: 1, recordedAt: -1 });

module.exports = mongoose.model('StorageSnapshot', storageSnapshotSchema);
