import { createClient } from '@supabase/supabase-js'
import sharp from 'sharp'
import type { RequestHandler } from 'express'

type ImageTransformConfig = {
  supabaseUrl?: string
  serviceRoleKey?: string
  bucketName?: string
}

const MAX_DIMENSION = 1600
const MAX_INPUT_BYTES = 15 * 1024 * 1024

export function createImageTransformHandler(config: ImageTransformConfig): RequestHandler {
  if (!config.supabaseUrl || !config.serviceRoleKey || !config.bucketName) {
    return (_request, response) => response.status(503).json({ error: { code: 'IMAGE_TRANSFORM_UNAVAILABLE', message: 'Image transformations are not configured.' } })
  }

  const storage = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).storage.from(config.bucketName)

  return async (request, response, next) => {
    try {
      const path = typeof request.query.path === 'string' ? request.query.path : ''
      const width = Number(request.query.width ?? 800)
      const height = Number(request.query.height ?? 600)
      const quality = Number(request.query.quality ?? 78)
      const format = request.query.format === 'png' ? 'png' : 'webp'

      if (!path || path.startsWith('/') || path.split('/').some((part) => !part || part === '.' || part === '..')) {
        response.status(400).json({ error: { code: 'INVALID_IMAGE_PATH', message: 'A valid storage path is required.' } })
        return
      }
      if (![width, height].every((value) => Number.isInteger(value) && value >= 1 && value <= MAX_DIMENSION) || !Number.isInteger(quality) || quality < 40 || quality > 90) {
        response.status(400).json({ error: { code: 'INVALID_TRANSFORM', message: 'Image dimensions or quality are outside the allowed range.' } })
        return
      }

      const { data, error } = await storage.download(path)
      if (error || !data) {
        response.status(404).json({ error: { code: 'IMAGE_NOT_FOUND', message: 'Image not found.' } })
        return
      }
      if (data.size > MAX_INPUT_BYTES) {
        response.status(413).json({ error: { code: 'IMAGE_TOO_LARGE', message: 'Image exceeds the 15 MB limit.' } })
        return
      }

      const source = Buffer.from(await data.arrayBuffer())
      const transformer = sharp(source, { limitInputPixels: 40_000_000, failOn: 'error' })
        .rotate()
        .resize(width, height, { fit: 'inside', withoutEnlargement: true })
      const output = format === 'png'
        ? await transformer.png({ compressionLevel: 9 }).toBuffer()
        : await transformer.webp({ quality, effort: 4 }).toBuffer()

      response.set({
        'Content-Type': format === 'png' ? 'image/png' : 'image/webp',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, immutable',
        'X-Content-Type-Options': 'nosniff',
      }).send(output)
    } catch (error) {
      next(error)
    }
  }
}
