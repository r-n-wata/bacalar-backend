import type { Request, Response } from 'express'
import type { FeedbackService } from '../types/feedback'

export function createFeedbackController(service: FeedbackService) {
  return {
    submitFeedback: async (request: Request, response: Response) => {
      const result = await service.submitFeedback(request.body)
      response.status(202).json(result)
    },
  }
}
