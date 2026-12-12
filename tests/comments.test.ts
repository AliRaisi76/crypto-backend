import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { createApp } from '../src/app.js'
import { connectDb, disconnectDb } from '../src/lib/db.js'
import { Comment } from '../src/modules/comments/comment.model.js'

describe('Comments API', () => {
  let app: Express
  let adminToken: string

  beforeAll(async () => {
    app = createApp()
    await connectDb()

    // Get admin token
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'test123' })
    adminToken = res.body.token
  })

  beforeEach(async () => {
    await Comment.deleteMany({})
  })

  afterAll(async () => {
    await disconnectDb()
  })

  describe('POST /api/comments', () => {
    it('submits a comment for a coin', async () => {
      const res = await request(app)
        .post('/api/comments')
        .send({
          targetType: 'coin',
          targetId: 'btc',
          name: 'Alice',
          email: 'alice@example.com',
          text: 'Great analysis!',
        })
        .expect(201)

      expect(res.body).toHaveProperty('commentId')
      expect(res.body.message).toContain('submitted for approval')

      const comment = await Comment.findById(res.body.commentId)
      expect(comment?.targetId).toBe('BTC') // normalized to uppercase
      expect(comment?.status).toBe('pending')
    })

    it('submits a comment for a post', async () => {
      const res = await request(app)
        .post('/api/comments')
        .send({
          targetType: 'post',
          targetId: 'My-Slug',
          name: 'Bob',
          email: 'bob@example.com',
          text: 'Interesting post!',
        })
        .expect(201)

      const comment = await Comment.findById(res.body.commentId)
      expect(comment?.targetId).toBe('my-slug') // normalized to lowercase
    })

    it('rejects invalid email', async () => {
      await request(app)
        .post('/api/comments')
        .send({
          targetType: 'coin',
          targetId: 'btc',
          name: 'Alice',
          email: 'not-an-email',
          text: 'Great!',
        })
        .expect(400)
    })

    it('rejects text that is too long', async () => {
      await request(app)
        .post('/api/comments')
        .send({
          targetType: 'coin',
          targetId: 'btc',
          name: 'Alice',
          email: 'alice@example.com',
          text: 'x'.repeat(2001),
        })
        .expect(400)
    })

    it('rejects empty name', async () => {
      await request(app)
        .post('/api/comments')
        .send({
          targetType: 'coin',
          targetId: 'btc',
          name: '   ',
          email: 'alice@example.com',
          text: 'Great!',
        })
        .expect(400)
    })
  })

  describe('GET /api/comments', () => {
    it('returns only approved comments', async () => {
      await Comment.create([
        {
          targetType: 'coin',
          targetId: 'BTC',
          name: 'Alice',
          email: 'alice@example.com',
          text: 'Comment 1',
          status: 'approved',
        },
        {
          targetType: 'coin',
          targetId: 'BTC',
          name: 'Bob',
          email: 'bob@example.com',
          text: 'Comment 2',
          status: 'pending',
        },
        {
          targetType: 'coin',
          targetId: 'ETH',
          name: 'Charlie',
          email: 'charlie@example.com',
          text: 'Comment 3',
          status: 'approved',
        },
      ])

      const res = await request(app)
        .get('/api/comments?targetType=coin&targetId=BTC')
        .expect(200)

      expect(res.body.comments).toHaveLength(1)
      expect(res.body.comments[0].text).toBe('Comment 1')
      expect(res.body.comments[0]).not.toHaveProperty('email')
      expect(res.body.comments[0]).not.toHaveProperty('ip')
    })

    it('returns empty array when no comments exist', async () => {
      const res = await request(app)
        .get('/api/comments?targetType=coin&targetId=BTC')
        .expect(200)

      expect(res.body.comments).toEqual([])
    })

    it('requires targetType and targetId', async () => {
      await request(app).get('/api/comments').expect(400)
      await request(app).get('/api/comments?targetType=coin').expect(400)
    })
  })

  describe('GET /api/comments/pending (admin)', () => {
    it('returns pending comments for admin', async () => {
      await Comment.create([
        {
          targetType: 'coin',
          targetId: 'BTC',
          name: 'Alice',
          email: 'alice@example.com',
          text: 'Pending 1',
          status: 'pending',
        },
        {
          targetType: 'coin',
          targetId: 'BTC',
          name: 'Bob',
          email: 'bob@example.com',
          text: 'Approved',
          status: 'approved',
        },
      ])

      const res = await request(app)
        .get('/api/comments/pending')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)

      expect(res.body.comments).toHaveLength(1)
      expect(res.body.comments[0].text).toBe('Pending 1')
    })

    it('requires admin token', async () => {
      await request(app).get('/api/comments/pending').expect(401)

      await request(app)
        .get('/api/comments/pending')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401)
    })
  })

  describe('PATCH /api/comments/:id/approve (admin)', () => {
    it('approves a pending comment', async () => {
      const comment = await Comment.create({
        targetType: 'coin',
        targetId: 'BTC',
        name: 'Alice',
        email: 'alice@example.com',
        text: 'Pending comment',
        status: 'pending',
      })

      await request(app)
        .patch(`/api/comments/${comment._id}/approve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)

      const updated = await Comment.findById(comment._id)
      expect(updated?.status).toBe('approved')
    })

    it('returns 404 for non-existent comment', async () => {
      await request(app)
        .patch('/api/comments/507f1f77bcf86cd799439011/approve')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404)
    })

    it('requires admin token', async () => {
      const comment = await Comment.create({
        targetType: 'coin',
        targetId: 'BTC',
        name: 'Alice',
        email: 'alice@example.com',
        text: 'Test',
        status: 'pending',
      })

      await request(app)
        .patch(`/api/comments/${comment._id}/approve`)
        .expect(401)
    })
  })

  describe('DELETE /api/comments/:id (admin)', () => {
    it('deletes a comment', async () => {
      const comment = await Comment.create({
        targetType: 'coin',
        targetId: 'BTC',
        name: 'Alice',
        email: 'alice@example.com',
        text: 'Test',
        status: 'pending',
      })

      await request(app)
        .delete(`/api/comments/${comment._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)

      const deleted = await Comment.findById(comment._id)
      expect(deleted).toBeNull()
    })

    it('requires admin token', async () => {
      const comment = await Comment.create({
        targetType: 'coin',
        targetId: 'BTC',
        name: 'Alice',
        email: 'alice@example.com',
        text: 'Test',
        status: 'pending',
      })

      await request(app).delete(`/api/comments/${comment._id}`).expect(401)
    })
  })
})
