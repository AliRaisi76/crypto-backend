import { Schema, model, type InferSchemaType } from 'mongoose'

const postSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    type: { type: String, enum: ['news', 'analysis'], required: true },
    body: { type: String, required: true },
    published: { type: Boolean, default: false },
  },
  { timestamps: true },
)

postSchema.index({ type: 1, published: 1, createdAt: -1 })

export type PostDoc = InferSchemaType<typeof postSchema>
export const Post = model('Post', postSchema)
