import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getPublicDoctorDirectory, getPublicDoctorSchedules } from '../../services/public-doctor-directory.service'

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }))
vi.mock('../../services/api-client', () => ({ apiRequest }))

describe('public-doctor-directory.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('mapea médicos y especialidades públicas, usando especialidades del directorio si es necesario', async () => {
    apiRequest
      .mockResolvedValueOnce({ data: [{
        doctorId: 4, firstName: 'Ana', lastName: 'Pérez', medicalLicenseNumber: 'MED-4',
        specialties: [{ specialtyId: 2, specialtyName: 'Cardiología', description: null }],
      }] })
      .mockResolvedValueOnce({ data: [] })

    await expect(getPublicDoctorDirectory()).resolves.toEqual({
      doctors: [{
        doctorId: 4, userId: 0, firstName: 'Ana', lastName: 'Pérez', run: '', email: '', phone: '',
        medicalLicenseNumber: 'MED-4', specialtyIds: [2], admissionDate: '', active: true,
      }],
      specialties: [{ specialtyId: 2, specialtyName: 'Cardiología', description: '', active: true }],
    })
  })

  it('prefiere el catálogo público activo y convierte horarios disponibles', async () => {
    apiRequest
      .mockResolvedValueOnce({ data: [{
        doctorId: 4, firstName: 'Ana', lastName: 'Pérez', medicalLicenseNumber: 'MED-4',
        specialties: [{ specialtyId: 2, specialtyName: 'Cardiología', description: 'Corazón' }],
      }] })
      .mockResolvedValueOnce({ data: [{ specialtyId: 8, specialtyName: 'Neurología', description: null, active: true }] })
      .mockResolvedValueOnce({ data: [{
        scheduleSlotId: 10, doctorId: 4, slotDate: '2026-12-08', startTime: '09:30:00', endTime: '10:00:00',
      }] })

    const directory = await getPublicDoctorDirectory()
    expect(directory.specialties).toEqual([{ specialtyId: 8, specialtyName: 'Neurología', description: null, active: true }])
    await expect(getPublicDoctorSchedules(4)).resolves.toEqual([{
      id: 10, doctorId: 4, date: '2026-12-08', time: '09:30', available: true,
    }])
    expect(apiRequest).toHaveBeenLastCalledWith('/schedule-slots/public?doctorId=4')
  })
})
