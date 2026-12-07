import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../services/api-client'
import {
  getDoctorAppointments,
  getDoctorClinicalHistory,
  getDoctorObservation,
  saveDoctorObservation,
} from '../../services/doctor-workflow.service'
import type { Appointment } from '../../types/appointment'

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }))
vi.mock('../../services/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/api-client')>()
  return { ...actual, apiRequest }
})

const appointment: Appointment = {
  appointmentId: 12,
  patientUserId: 4,
  patientName: 'Ana Pérez',
  patientRun: '12345678-5',
  doctorId: 8,
  doctorName: 'Dra. Rojas',
  specialtyId: 2,
  specialtyName: 'Cardiología',
  scheduleSlotId: 19,
  date: '2026-12-08',
  time: '10:30',
  reason: 'Control',
  appointmentStatus: 'CONFIRMED',
}

const visit = {
  medicalVisitId: 100,
  appointmentId: 12,
  doctorId: 8,
  visitDate: '2026-12-08',
  visitReason: 'Control',
  observations: 'Reposo',
  treatment: 'Control en 1 mes',
  createdAt: '2026-12-08T11:00:00',
  diagnoses: [{ diagnosisId: 1, diagnosisDescription: 'Migraña', diagnosisNotes: null }],
}

describe('doctor-workflow.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('combina citas con especialidades y usa valores alternativos cuando faltan', async () => {
    apiRequest
      .mockResolvedValueOnce({ doctorId: 8, userId: 80, medicalLicenseNumber: 'MED-8', active: true, specialtyIds: [] })
      .mockResolvedValueOnce({ data: [
        { appointmentId: 12, patientUserId: 4, doctorId: 8, specialtyId: 2, scheduleSlotId: 19, slotDate: '2026-12-08', startTime: '10:30:00', endTime: '11:00:00', appointmentStatus: 'CONFIRMADA', reason: null, patientName: null, patientRun: null },
        { appointmentId: 13, patientUserId: 5, doctorId: 8, specialtyId: 9, scheduleSlotId: 20, appointmentStatus: 'PENDIENTE' },
      ] })
      .mockResolvedValueOnce({ data: [{ specialtyId: 2, specialtyName: 'Cardiología' }] })

    const result = await getDoctorAppointments('jwt', 'Dra. Rojas')
    expect(result.appointments[0]).toMatchObject({
      patientName: '', patientRun: undefined, specialtyName: 'Cardiología', time: '10:30', reason: '',
    })
    expect(result.appointments[1]).toMatchObject({
      patientName: '', specialtyName: 'Especialidad no disponible', date: '', time: '', reason: '',
    })
  })

  it('lee observación existente, retorna null si falta o recibe 404 y propaga otros errores', async () => {
    apiRequest.mockResolvedValueOnce({ data: [visit] })
    await expect(getDoctorObservation('jwt', appointment)).resolves.toEqual({
      diagnosis: 'Migraña', notes: 'Reposo', treatment: 'Control en 1 mes', createdAt: visit.createdAt,
    })
    apiRequest.mockResolvedValueOnce({ data: [] })
    await expect(getDoctorObservation('jwt', appointment)).resolves.toBeNull()
    apiRequest.mockRejectedValueOnce(new ApiError('not found', 404))
    await expect(getDoctorObservation('jwt', appointment)).resolves.toBeNull()
    const failure = new ApiError('server error', 500)
    apiRequest.mockRejectedValueOnce(failure)
    await expect(getDoctorObservation('jwt', appointment)).rejects.toBe(failure)
  })

  it('actualiza una atención existente, crea diagnósticos faltantes y completa la cita', async () => {
    apiRequest
      .mockResolvedValueOnce({ data: { medicalRecordId: 3 } })
      .mockResolvedValueOnce({ data: [visit] })
      .mockResolvedValue({ data: null })

    await saveDoctorObservation('jwt', appointment, 8, {
      diagnosis: '  Migraña  ', notes: '  Reposo  ', treatment: '  Control  ',
    })
    expect(apiRequest).toHaveBeenCalledWith('/medical-visit/100', expect.objectContaining({
      method: 'PUT',
      body: { visitReason: 'Control', observations: 'Reposo', treatment: 'Control' },
    }))
    expect(apiRequest).toHaveBeenCalledWith('/appointments/12/complete', expect.objectContaining({ method: 'PATCH' }))

    apiRequest.mockReset()
    apiRequest
      .mockResolvedValueOnce({ data: { medicalRecordId: 3 } })
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({ data: { ...visit, diagnoses: [] } })
      .mockResolvedValue({ data: null })
    await saveDoctorObservation('jwt', { ...appointment, reason: '  ' }, 8, {
      diagnosis: 'Diagnóstico', notes: 'Nota', treatment: 'Tratamiento',
    })
    expect(apiRequest).toHaveBeenCalledWith('/medical-visit', expect.objectContaining({
      method: 'POST',
      body: expect.objectContaining({ visitReason: 'Atención médica', visitDate: '2026-12-08 10:30:00' }),
    }))
    expect(apiRequest).toHaveBeenCalledWith('/diagnoses', expect.objectContaining({
      method: 'POST',
      body: expect.objectContaining({ diagnosisDescription: 'Diagnóstico', medicalVisitId: 100 }),
    }))
  })

  it('arma historial cronológico y conserva fallbacks si falla la consulta de citas', async () => {
    apiRequest
      .mockResolvedValueOnce({ data: [{
        medicalRecordId: 3, patientUserId: 4, visits: [
          { ...visit, medicalVisitId: 101, appointmentId: 99, visitDate: '2026-12-01', diagnoses: [] },
          { ...visit, medicalVisitId: 100, visitDate: '2026-12-08' },
        ],
      }] })
      .mockRejectedValueOnce(new Error('No hay endpoint de citas'))
    const result = await getDoctorClinicalHistory('jwt', 'Dra. Rojas')
    expect(result[0]).toMatchObject({
      id: '100', patientName: 'Paciente no disponible', patientRun: '',
      specialtyName: 'Especialidad no disponible', diagnosis: 'Migraña',
    })
    expect(result[1]).toMatchObject({
      id: '101', diagnosis: 'Sin diagnóstico', observations: 'Reposo',
    })
  })
})
