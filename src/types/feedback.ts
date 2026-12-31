import { z } from 'zod'

export const feedbackCategories = [
  'issue',
  'correction',
  'suggestion',
  'other',
] as const

export const createFeedbackSchema = z.object({
  category: z.enum(feedbackCategories),
  message: z.string().trim().min(10).max(2000),
  name: z.string().trim().max(100).optional().or(z.literal('')),
  email: z.union([z.email().max(254), z.literal('')]).optional(),
  locale: z.enum(['en', 'es']),
  website: z.string().max(200).optional(),
})

export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>

export type FeedbackService = {
  submitFeedback(input: unknown): Promise<{ accepted: true }>
}
