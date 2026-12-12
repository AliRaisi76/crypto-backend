import { beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../src/app.js'

describe('POST /api/auth/login', () => {
  let app: Express

  beforeAll(() => {
    app = createApp()
  })

  it('returns a token for valid credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'test123' })
      .expect(200)

    expect(res.body).toHaveProperty('token')
    expect(typeof res.body.token).toBe('string')
    expect(res.body.token.length).toBeGreaterThan(20)
  })

  it('returns 401 for wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'wrong' })
      .expect(401)

    expect(res.body).toEqual({ error: 'Invalid email or password' })
  })

  it('returns 401 for wrong email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'wrong@example.com', password: 'test123' })
      .expect(401)

    expect(res.body).toEqual({ error: 'Invalid email or password' })
  })

  it('returns 400 for invalid email format', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'test123' })
      .expect(400)

    expect(res.body.error).toContain('Invalid email or password')
  })

  it('returns 400 for missing password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com' })
      .expect(400)

    expect(res.body.error).toContain('Invalid email or password')
  })
})
