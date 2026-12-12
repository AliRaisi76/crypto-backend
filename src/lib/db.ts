import mongoose from 'mongoose'
import { env } from '../config/env.js'
import { logger } from './logger.js'

const log = logger.child({ module: 'db' })

export async function connectDb() {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 })
  log.info('MongoDB connected')
}

export async function disconnectDb() {
  await mongoose.disconnect()
}
