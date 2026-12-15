import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  forgetDeviceSchema,
  groupNotificationsSchema,
  notificationSettingsSchema,
  pushDeviceSchema,
  type NotificationSettingsDto,
} from '../../shared/api.ts'
import { currentUser } from '../lib/session.ts'
import type { NotificationService } from '../services/notificationService.ts'

const groupParams = z.object({ groupId: z.uuid() })

export function notificationRoutes(app: FastifyInstance, notifications: NotificationService) {
  const limited = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }

  app.get('/notifications', async (request): Promise<NotificationSettingsDto> =>
    notifications.settings(currentUser(request).id),
  )

  app.patch('/notifications', async (request): Promise<NotificationSettingsDto> => {
    const { quiet } = notificationSettingsSchema.parse(request.body)
    return notifications.setQuiet(currentUser(request).id, quiet)
  })

  app.patch('/notifications/groups/:groupId', async (request): Promise<NotificationSettingsDto> => {
    const { groupId } = groupParams.parse(request.params)
    return notifications.setGroup(currentUser(request).id, groupId, groupNotificationsSchema.parse(request.body))
  })

  app.put('/notifications/devices', limited, async (request, reply) => {
    notifications.addDevice(currentUser(request).id, pushDeviceSchema.parse(request.body))
    return reply.code(204).send()
  })

  app.delete('/notifications/devices', limited, async (request, reply) => {
    const { endpoint } = forgetDeviceSchema.parse(request.body)
    notifications.removeDevice(currentUser(request).id, endpoint)
    return reply.code(204).send()
  })
}
