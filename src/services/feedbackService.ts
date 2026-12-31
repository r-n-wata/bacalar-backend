import nodemailer from 'nodemailer'
import type { Logger } from '../config/logger'
import { createFeedbackSchema } from '../types/feedback'
import { HttpError } from '../utils/httpError'
import type { FeedbackService } from '../types/feedback'

type FeedbackServiceConfig = {
  toEmail: string
  fromEmail?: string
  smtpHost?: string
  smtpPort?: number
  smtpUser?: string
  smtpPassword?: string
}

const categoryLabels = {
  issue: 'Website issue',
  correction: 'Content correction',
  suggestion: 'Suggestion',
  other: 'Other feedback',
} as const

export function createFeedbackService(
  logger: Logger,
  config: FeedbackServiceConfig,
): FeedbackService {
  const configured = Boolean(
    config.toEmail &&
      config.fromEmail &&
      config.smtpHost &&
      config.smtpPort &&
      config.smtpUser &&
      config.smtpPassword,
  )
  const transporter = configured
    ? nodemailer.createTransport({
        host: config.smtpHost,
        port: config.smtpPort,
        secure: config.smtpPort === 465,
        auth: { user: config.smtpUser, pass: config.smtpPassword },
      })
    : undefined

  return {
    async submitFeedback(input) {
      const parsed = createFeedbackSchema.safeParse(input)
      if (!parsed.success) {
        throw new HttpError(400, 'Please check the feedback form.', 'VALIDATION_ERROR',
          parsed.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        )
      }

      // Silently accept honeypot submissions without sending email.
      if (parsed.data.website?.trim()) {
        return { accepted: true }
      }

      if (!transporter || !config.fromEmail) {
        logger.error('feedback-email-not-configured', {})
        throw new HttpError(
          503,
          'Feedback is temporarily unavailable. Please email suenobacalar@gmail.com.',
          'FEEDBACK_UNAVAILABLE',
        )
      }

      try {
        await transporter.sendMail({
          to: config.toEmail,
          from: config.fromEmail,
          ...(parsed.data.email ? { replyTo: parsed.data.email } : {}),
          subject: `Sueno Bacalar feedback: ${categoryLabels[parsed.data.category]}`,
          text: [
            `Category: ${categoryLabels[parsed.data.category]}`,
            `Name: ${parsed.data.name || 'Not provided'}`,
            `Reply email: ${parsed.data.email || 'Not provided'}`,
            `Language: ${parsed.data.locale}`,
            '',
            'Message:',
            parsed.data.message,
          ].join('\n'),
        })
      } catch (error) {
        logger.error('feedback-email-send-failed', {
          category: parsed.data.category,
          error,
        })
        throw new HttpError(
          503,
          'We could not send your feedback right now. Please try again or email suenobacalar@gmail.com.',
          'FEEDBACK_DELIVERY_FAILED',
        )
      }

      logger.info('feedback-email-sent', { category: parsed.data.category })
      return { accepted: true }
    },
  }
}
