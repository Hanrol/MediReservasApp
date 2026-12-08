import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearLegacyWeeklySchedules,
  createConcreteSlot,
  deleteConcreteSlot,
  getDoctorScheduleContext,
} from '../../services/doctor-schedules.service'

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }))
vi.mock('../../services/api-client', () => ({ apiRequest }))

describe('doctor-schedules.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('obtiene el médico, sus horarios semanales y los bloques concretos', async () => {
    apiRequest
      .mockResolvedValueOnce({ doctorId: 4 })
      .mockResolvedValueOnce({ data: [{ doctorScheduleId: 3 }] })
      .mockResolvedValueOnce({ data: [{ scheduleSlotId: 6 }] })

    await expect(getDoctorScheduleContext('jwt')).resolves.toEqual({
      doctorId: 4,
      schedules: [{ doctorScheduleId: 3 }],
      slots: [{ scheduleSlotId: 6 }],
    })
    expect(apiRequest).toHaveBeenNthCalledWith(1, '/doctors/me', { token: 'jwt' })
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/doctor-schedules', { token: 'jwt' })
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/schedule-slots', { token: 'jwt' })
  })

  it('crea bloques de media hora, incluido el cambio de hora', async () => {
    apiRequest.mockResolvedValue({ data: { scheduleSlotId: 7 } })

    await createConcreteSlot('jwt', { doctorId: 4, slotDate: '2026-12-08', startTime: '23:45' })

    expect(apiRequest).toHaveBeenCalledWith('/schedule-slots', {
      method: 'POST',
      token: 'jwt',
      body: {
        doctorId: 4,
        slotDate: '2026-12-08',
        startTime: '23:45:00',
        endTime: '00:15:00',
        slotStatus: 'DISPONIBLE',
        appointmentId: null,
      },
    })
  })

  it('elimina un bloque concreto y limpia horarios semanales anteriores', async () => {
    apiRequest.mockResolvedValue({ data: null })
    await deleteConcreteSlot('jwt', 12)
    await clearLegacyWeeklySchedules('jwt')

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/schedule-slots/12', { method: 'DELETE', token: 'jwt' })
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/doctor-schedules/me', { method: 'DELETE', token: 'jwt' })
  })
})
