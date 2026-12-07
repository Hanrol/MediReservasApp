import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createDoctorProfileForCurrentUser,
  getActiveSpecialties,
  getDoctorProfileForCurrentUser,
  getMyPatientProfile,
  getProfileCompletion,
  updateMyPatientProfile,
  updateMyProfile,
} from '../../services/profile-onboarding.service'

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }))
vi.mock('../../services/api-client', () => ({ apiRequest }))

describe('profile-onboarding.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lee estado de perfil, perfil profesional, opciones activas y perfil paciente', async () => {
    apiRequest
      .mockResolvedValueOnce({ data: { role: 'PATIENT', complete: false, missingFields: ['phone'] } })
      .mockResolvedValueOnce({ doctorId: 3, userId: 9 })
      .mockResolvedValueOnce({ data: [{ specialtyId: 1, specialtyName: 'Activa', active: true }, { specialtyId: 2, specialtyName: 'Inactiva', active: false }] })
      .mockResolvedValueOnce({ data: { patientProfileId: 4, userId: 9 } })
    await expect(getProfileCompletion('jwt')).resolves.toMatchObject({ complete: false })
    await expect(getDoctorProfileForCurrentUser('jwt')).resolves.toMatchObject({ doctorId: 3 })
    await expect(getActiveSpecialties('jwt')).resolves.toEqual([{ specialtyId: 1, specialtyName: 'Activa', active: true }])
    await expect(getMyPatientProfile('jwt', 9)).resolves.toMatchObject({ patientProfileId: 4 })
  })

  it('crea y actualiza datos personales, profesionales y clínicos', async () => {
    const profile = { userId: 9, authUserId: 10, run: '123-4', email: 'a@b.cl', active: true, firstName: 'Ana', lastName: 'Pérez', phone: null, birthDate: null, address: null }
    const doctor = { doctorId: 3, userId: 9, medicalLicenseNumber: 'MED-3', active: true, specialtyIds: [1] }
    const patient = { patientProfileId: 4, userId: 9, healthInsurance: null, emergencyContactName: null, emergencyContactPhone: null, bloodType: null, allergies: null, weight: null }
    apiRequest
      .mockResolvedValueOnce({ data: profile })
      .mockResolvedValueOnce({ data: doctor })
      .mockResolvedValueOnce({ data: patient })

    await expect(updateMyProfile('jwt', { firstName: 'Ana', lastName: 'Pérez', phone: '', birthDate: null, address: '' })).resolves.toEqual(profile)
    await expect(createDoctorProfileForCurrentUser('jwt', { medicalLicenseNumber: 'MED-3', specialtyIds: [1] })).resolves.toEqual(doctor)
    await expect(updateMyPatientProfile('jwt', patient)).resolves.toEqual(patient)
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/doctors/me', expect.objectContaining({ method: 'POST' }))
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/patient-profiles/me', expect.objectContaining({ method: 'PUT' }))
  })
})
