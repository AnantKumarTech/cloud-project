const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    normalizedName: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    extension: {
      type: String,
      required: true,
      lowercase: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    currentVersionNumber: {
      type: Number,
      required: true,
      default: 1,
    },
    currentVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FileVersion',
      default: null,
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
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    uploadedByName: {
      type: String,
      required: true,
    },
    versionCount: {
      type: Number,
      default: 1,
      min: 0,
    },
    lastUploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

fileSchema.index({ tenantId: 1, normalizedName: 1 }, { unique: true });
fileSchema.index({ tenantId: 1, lastUploadedAt: -1 });
fileSchema.index({ tenantId: 1, extension: 1 });

module.exports = mongoose.model('File', fileSchema);
