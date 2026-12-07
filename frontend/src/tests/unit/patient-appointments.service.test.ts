import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cancelPatientAppointment, getPatientAppointments } from '../../services/patient-appointments.service'

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }))
vi.mock('../../services/api-client', () => ({ apiRequest }))

describe('patient-appointments.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('combina citas con los datos públicos del médico y usa valores alternativos', async () => {
    apiRequest
      .mockResolvedValueOnce({ data: [
        { appointmentId: 1, patientUserId: 7, doctorId: 2, specialtyId: 3, scheduleSlotId: 4, slotDate: null, startTime: null, endTime: '', appointmentStatus: 'PENDING', reason: null },
        { appointmentId: 2, patientUserId: 7, doctorId: 9, specialtyId: 8, scheduleSlotId: 5, slotDate: '2026-12-10', startTime: '11:30:00', endTime: '', appointmentStatus: 'CONFIRMED', reason: 'Control' },
      ] })
      .mockResolvedValueOnce({ data: [{
        doctorId: 2, firstName: 'Ana', lastName: 'Pérez', specialties: [{ specialtyId: 3, specialtyName: 'Cardiología' }],
      }] })

    await expect(getPatientAppointments('jwt', 7)).resolves.toEqual([
      { appointmentId: 1, patientUserId: 7, patientName: '', doctorId: 2, doctorName: 'Ana Pérez', specialtyId: 3, specialtyName: 'Cardiología', scheduleSlotId: 4, date: '', time: '', reason: '', appointmentStatus: 'PENDING' },
      { appointmentId: 2, patientUserId: 7, patientName: '', doctorId: 9, doctorName: 'Médico no disponible', specialtyId: 8, specialtyName: 'Especialidad no disponible', scheduleSlotId: 5, date: '2026-12-10', time: '11:30', reason: 'Control', appointmentStatus: 'CONFIRMED' },
    ])
  })

  it('envía la cancelación asociada al paciente', async () => {
    apiRequest.mockResolvedValue({})
    await cancelPatientAppointment('jwt', 5, 7)
    expect(apiRequest).toHaveBeenCalledWith('/appointments/5/cancel', {
      method: 'PATCH', token: 'jwt',
      body: { cancelledByUserId: 7, cancellationReason: 'Cancelada por el paciente' },
    })
  })
})
