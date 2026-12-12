import { Schema, model, type InferSchemaType } from 'mongoose'

const commentSchema = new Schema(
  {
    targetType: { type: String, enum: ['post', 'coin'], required: true },
    // post slug, or coin symbol in uppercase (e.g. BTC)
    targetId: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 120,
    },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    ip: { type: String },
  },
  { timestamps: true },
)

commentSchema.index({ targetType: 1, targetId: 1, status: 1, createdAt: -1 })
commentSchema.index({ status: 1, createdAt: -1 })

export type CommentDoc = InferSchemaType<typeof commentSchema>
export const Comment = model('Comment', commentSchema)
