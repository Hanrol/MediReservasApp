import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getAdminDashboardSummary,
  getAdminDoctors,
  getAdminSpecialties,
  getAdminUsers,
  saveAdminDoctor,
  saveAdminSpecialty,
  saveAdminUser,
  setAdminUserStatus,
} from '../../services/admin-api.service'
import type { Doctor } from '../../types/doctor'
import type { Specialty } from '../../types/specialty'
import type { User } from '../../types/user'

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }))
vi.mock('../../services/api-client', () => ({ apiRequest }))

const users = [{ userId: 7, authUserId: 70, run: '12345678-5', email: 'ana@example.com', active: true }]
const authUsers = [{ authUserId: 70, email: 'ana@example.com', enabled: true, roles: ['PATIENT', 'UNKNOWN'] }]
const profiles = [{
  userProfileId: 700,
  userId: 7,
  firstName: 'Ana',
  lastName: 'Pérez',
  phone: '123',
  birthDate: '2000-01-01',
  address: 'Centro',
}]
const specialty: Specialty = { specialtyId: 2, specialtyName: 'Cardiología', description: 'Corazón', active: true }
const user: User = {
  userId: 7, authUserId: 70, run: '12345678-5', firstName: 'Ana', lastName: 'Pérez',
  email: 'ana@example.com', password: '', role: 'PATIENT', roles: ['PATIENT'],
  active: true, phone: '123', birthDate: '2000-01-01', address: 'Centro', userProfileId: 700,
}
const doctor: Doctor = {
  doctorId: 9, userId: 7, firstName: 'Ana', lastName: 'Pérez', run: '12345678-5',
  email: 'ana@example.com', phone: '123', medicalLicenseNumber: 'MED-9',
  specialtyIds: [2], admissionDate: '', active: true,
}

describe('admin-api.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/users') return { data: users }
      if (path === '/auth/users') return { data: authUsers }
      if (path === '/user-profiles') return { data: profiles }
      if (path === '/doctors') return [{ doctorId: 9, userId: 7, medicalLicenseNumber: 'MED-9', active: true, specialtyIds: [2] }]
      if (path === '/specialties' && options?.method === 'POST') return { data: { specialtyId: 3 } }
      if (path === '/specialties') return { data: [specialty] }
      return { data: { specialtyId: 3 } }
    })
  })

  it('combina usuarios, perfiles y roles válidos, y descarta usuarios sin rol reconocido', async () => {
    apiRequest.mockImplementation(async (path: string) => {
      if (path === '/users') return { data: [...users, { ...users[0], userId: 8, authUserId: 80 }] }
      if (path === '/auth/users') return { data: [...authUsers, { authUserId: 80, enabled: true, roles: ['OTHER'] }] }
      if (path === '/user-profiles') return { data: profiles }
      return { data: [] }
    })
    const result = await getAdminUsers('token')
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      firstName: 'Ana', role: 'PATIENT', roles: ['PATIENT'], active: true,
      serviceActive: true, authEnabled: true, userProfileId: 700,
    })
  })

  it('mapea médicos con usuario relacionado y valores por defecto si no existe', async () => {
    apiRequest.mockImplementation(async (path: string) => {
      if (path === '/doctors') return [
        { doctorId: 9, userId: 7, medicalLicenseNumber: 'MED-9', active: true, specialtyIds: null },
        { doctorId: 10, userId: 999, medicalLicenseNumber: 'MED-10', active: false, specialtyIds: null },
      ]
      if (path === '/users') return { data: users }
      if (path === '/auth/users') return { data: authUsers }
      if (path === '/user-profiles') return { data: profiles }
      return { data: [] }
    })
    const result = await getAdminDoctors('token')
    expect(result[0]).toMatchObject({ firstName: 'Ana', specialtyIds: [ ] })
    expect(result[1]).toMatchObject({ firstName: '', run: '', email: '', phone: '', specialtyIds: [] })
  })

  it('lee especialidades y construye resumen administrativo', async () => {
    expect(await getAdminSpecialties('token')).toEqual([specialty])
    expect(await getAdminDashboardSummary('token')).toEqual([
      { value: 1, label: 'Perfiles del sistema' },
      { value: 1, label: 'Usuarios activos' },
      { value: 1, label: 'Especialidades activas' },
    ])
  })

  it('actualiza usuario, perfil opcional y estado', async () => {
    await saveAdminUser('token', user)
    expect(apiRequest).toHaveBeenCalledWith('/users/7', expect.objectContaining({ method: 'PUT' }))
    expect(apiRequest).toHaveBeenCalledWith('/user-profiles/700', expect.objectContaining({ method: 'PUT' }))
    await saveAdminUser('token', { ...user, userProfileId: undefined })
    expect(apiRequest).toHaveBeenCalledTimes(3)
    await setAdminUserStatus('token', user, false)
    expect(apiRequest).toHaveBeenLastCalledWith('/users/7/status', expect.objectContaining({
      method: 'PATCH', body: { active: false },
    }))
  })

  it('crea y actualiza médicos y especialidades, aplicando cambios de estado', async () => {
    await saveAdminDoctor('token', doctor, true)
    expect(apiRequest).toHaveBeenLastCalledWith('/doctors', expect.objectContaining({ method: 'POST' }))
    await saveAdminDoctor('token', doctor, false)
    expect(apiRequest).toHaveBeenLastCalledWith('/doctors/9', expect.objectContaining({ method: 'PUT' }))

    await saveAdminSpecialty('token', { ...specialty, active: false }, true)
    expect(apiRequest).toHaveBeenLastCalledWith('/specialties/3/deactivate', expect.objectContaining({ method: 'PATCH' }))
    await saveAdminSpecialty('token', specialty, false, false)
    expect(apiRequest).toHaveBeenLastCalledWith('/specialties/2/activate', expect.objectContaining({ method: 'PATCH' }))
    await saveAdminSpecialty('token', specialty, false)
    expect(apiRequest).toHaveBeenLastCalledWith('/specialties/2', expect.objectContaining({ method: 'PUT' }))
  })
})
