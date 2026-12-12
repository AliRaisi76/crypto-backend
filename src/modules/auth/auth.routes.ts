import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { env } from '../../config/env.js'

export const authRouter = Router()

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
})

// Slow down password guessing: 5 tries per 15 minutes per IP
const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
})

// POST /api/auth/login  { email, password } -> { token }
authRouter.post('/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid email or password' })
    return
  }
  const { email, password } = parsed.data
  const emailOk = email.toLowerCase() === env.ADMIN_EMAIL.toLowerCase()
  // Always run bcrypt so timing doesn't reveal whether the email was right
  const passOk = await bcrypt.compare(password, env.ADMIN_PASSWORD_HASH)
  if (!emailOk || !passOk) {
    res.status(401).json({ error: 'Invalid email or password' })
    return
  }
  const token = jwt.sign({ role: 'admin' }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  })
  res.json({ token })
})
