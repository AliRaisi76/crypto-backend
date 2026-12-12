import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { Comment } from './comment.model.js'
import { requireAdmin } from '../../middlewares/admin.middleware.js'

export const commentsRouter = Router()

// ─── Schemas ─────────────────────────────────────────────────────────────────

const submitSchema = z.object({
  targetType: z.enum(['post', 'coin']),
  targetId: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(60),
  email: z.string().email().max(120),
  text: z.string().trim().min(1).max(2000),
})

const listQuerySchema = z.object({
  targetType: z.enum(['post', 'coin']),
  targetId: z.string().trim().min(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

// ─── Rate limiting ───────────────────────────────────────────────────────────

// IP-based: 10 requests per minute
const ipLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests, try again later' },
})

// Email-based: track last 10 submissions per email
const emailUsage = new Map<string, number[]>()

function checkEmailLimit(email: string): boolean {
  const now = Date.now()
  const window = 60_000
  const limit = 10

  let timestamps = emailUsage.get(email) ?? []
  // Remove timestamps outside the window
  timestamps = timestamps.filter((ts) => now - ts < window)

  if (timestamps.length >= limit) {
    return false
  }

  timestamps.push(now)
  emailUsage.set(email, timestamps)
  return true
}

// Clean up old entries every 5 minutes
setInterval(() => {
  const now = Date.now()
  const window = 60_000
  for (const [email, timestamps] of emailUsage.entries()) {
    const fresh = timestamps.filter((ts) => now - ts < window)
    if (fresh.length === 0) {
      emailUsage.delete(email)
    } else {
      emailUsage.set(email, fresh)
    }
  }
}, 5 * 60_000)

// ─── Public routes ───────────────────────────────────────────────────────────

// GET /api/comments?targetType=post&targetId=my-slug&limit=50
commentsRouter.get('/', async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query)
  if (!parsed.success) {
    res.status(400).json({ error: z.prettifyError(parsed.error) })
    return
  }
  const { targetType, targetId, limit } = parsed.data

  const comments = await Comment.find(
    { targetType, targetId, status: 'approved' },
    { email: 0, ip: 0, status: 0 }, // exclude from response
  )
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean()

  res.json({ comments })
})

// POST /api/comments
commentsRouter.post('/', ipLimiter, async (req, res) => {
  const parsed = submitSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: z.prettifyError(parsed.error) })
    return
  }
  const { targetType, targetId, name, email, text } = parsed.data

  // Check email rate limit
  if (!checkEmailLimit(email.toLowerCase())) {
    res
      .status(429)
      .json({ error: 'Too many comments from this email, try again later' })
    return
  }

  // Normalize targetId: uppercase for coins, lowercase for posts
  const normalizedId =
    targetType === 'coin' ? targetId.toUpperCase() : targetId.toLowerCase()

  const comment = await Comment.create({
    targetType,
    targetId: normalizedId,
    name,
    email: email.toLowerCase(),
    text,
    ip: req.ip,
  })

  res
    .status(201)
    .json({ message: 'Comment submitted for approval', commentId: comment._id })
})

// ─── Admin routes ────────────────────────────────────────────────────────────

// GET /api/comments/pending
commentsRouter.get('/pending', requireAdmin, async (req, res) => {
  const comments = await Comment.find({ status: 'pending' })
    .sort({ createdAt: 1 })
    .lean()
  res.json({ comments })
})

// PATCH /api/comments/:id/approve
commentsRouter.patch('/:id/approve', requireAdmin, async (req, res) => {
  const comment = await Comment.findByIdAndUpdate(
    req.params.id,
    { status: 'approved' },
    { new: true },
  )
  if (!comment) {
    res.status(404).json({ error: 'Comment not found' })
    return
  }
  res.json({ comment })
})

// PATCH /api/comments/:id/reject
commentsRouter.patch('/:id/reject', requireAdmin, async (req, res) => {
  const comment = await Comment.findByIdAndUpdate(
    req.params.id,
    { status: 'rejected' },
    { new: true },
  )
  if (!comment) {
    res.status(404).json({ error: 'Comment not found' })
    return
  }
  res.json({ comment })
})

// DELETE /api/comments/:id
commentsRouter.delete('/:id', requireAdmin, async (req, res) => {
  const comment = await Comment.findByIdAndDelete(req.params.id)
  if (!comment) {
    res.status(404).json({ error: 'Comment not found' })
    return
  }
  res.json({ message: 'Comment deleted' })
})
