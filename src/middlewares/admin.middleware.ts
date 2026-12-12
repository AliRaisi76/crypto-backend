import type { RequestHandler } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'

// Use on any admin-only route
export const requireAdmin: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  try {
    const payload = jwt.verify(token, env.JWT_SECRET)
    if (typeof payload === 'object' && payload.role === 'admin') {
      next()
      return
    }
  } catch {
    // fall through
  }
  res.status(401).json({ error: 'Unauthorized' })
}
