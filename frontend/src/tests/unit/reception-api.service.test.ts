import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cancelReceptionAppointment,
  confirmReceptionAppointment,
  getReceptionData,
  rescheduleReceptionAppointment,
} from '../../services/reception-api.service'
import type { Appointment } from '../../types/appointment'

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }))
vi.mock('../../services/api-client', () => ({ apiRequest }))

describe('reception-api.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('combina citas, médicos, especialidades y horarios, con nombres alternativos', async () => {
    apiRequest
      .mockResolvedValueOnce({ data: [
        { appointmentId: 1, patientUserId: 5, doctorId: 8, specialtyId: 2, scheduleSlotId: 10, slotDate: '', startTime: '09:30:00', endTime: '10:00:00', appointmentStatus: 'PENDING', reason: null, patientName: null, patientRun: '123-4' },
        { appointmentId: 2, patientUserId: 6, doctorId: 9, specialtyId: 7, scheduleSlotId: 11, slotDate: '2026-12-09', startTime: '10:00:00', endTime: '10:30:00', appointmentStatus: 'CONFIRMED', reason: 'Control', patientName: 'Luis', patientRun: null },
      ] })
      .mockResolvedValueOnce({ data: [{ doctorId: 8, firstName: 'Ana', lastName: 'Pérez', specialties: [] }] })
      .mockResolvedValueOnce({ data: [{ specialtyId: 2, specialtyName: 'Cardiología' }] })
      .mockResolvedValueOnce({ data: [{ scheduleSlotId: 10, doctorId: 8, slotDate: '2026-12-08', startTime: '09:30:00', endTime: '10:00:00' }] })

    await expect(getReceptionData('jwt')).resolves.toEqual({
      appointments: [
        { appointmentId: 1, patientUserId: 5, patientName: 'Paciente #5', doctorId: 8, doctorName: 'Ana Pérez', specialtyId: 2, specialtyName: 'Cardiología', scheduleSlotId: 10, date: '', time: '09:30', reason: '', appointmentStatus: 'PENDING' },
        { appointmentId: 2, patientUserId: 6, patientName: 'Luis', doctorId: 9, doctorName: 'Médico #9', specialtyId: 7, specialtyName: 'Especialidad #7', scheduleSlotId: 11, date: '2026-12-09', time: '10:00', reason: 'Control', appointmentStatus: 'CONFIRMED' },
      ],
      schedules: [{ id: 10, doctorId: 8, date: '2026-12-08', time: '09:30', available: true }],
      patientRunById: new Map([[5, '123-4']]),
    })
    expect(apiRequest).toHaveBeenCalledWith('/schedule-slots/public?doctorId=8', { token: 'jwt' })
  })

  it('envía confirmación, cancelación y reagendamiento al API', async () => {
    apiRequest.mockResolvedValue({})
    const appointment = { appointmentId: 4, doctorId: 8, specialtyId: 2, reason: 'Control' } as Appointment

    await confirmReceptionAppointment('jwt', 4, 6)
    await cancelReceptionAppointment('jwt', 4, 6)
    await rescheduleReceptionAppointment('jwt', appointment, 12, 6)

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/appointments/4/confirm', {
      method: 'PATCH', token: 'jwt', body: { changedByUserId: 6, changeReason: 'Confirmada por recepción' },
    })
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/appointments/4/cancel', {
      method: 'PATCH', token: 'jwt', body: { cancelledByUserId: 6, cancellationReason: 'Cancelada por recepción' },
    })
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/appointments/4', {
      method: 'PUT', token: 'jwt', body: {
        doctorId: 8, specialtyId: 2, scheduleSlotId: 12, reason: 'Control',
        changedByUserId: 6, changeReason: 'Reagendada por recepción',
      },
    })
  })
})
