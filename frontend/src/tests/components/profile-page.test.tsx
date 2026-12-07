import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Perfil from '../../pages/shared/Perfil'
import {
  createDoctorProfileForCurrentUser,
  getActiveSpecialties,
  getDoctorProfileForCurrentUser,
  getMyPatientProfile,
  getProfileCompletion,
  updateMyPatientProfile,
  updateMyProfile,
} from '../../services/profile-onboarding.service'
import type { User } from '../../types/user'

const authMock = vi.hoisted(() => ({
  user: undefined as User | undefined,
  session: { token: 'profile-token' },
  startSession: vi.fn(),
}))

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => authMock }))
vi.mock('../../components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}))
vi.mock('../../components/layout/Breadcrumbs', () => ({ default: () => null }))
vi.mock('../../services/profile-onboarding.service', () => ({
  createDoctorProfileForCurrentUser: vi.fn(),
  getActiveSpecialties: vi.fn(),
  getDoctorProfileForCurrentUser: vi.fn(),
  getMyPatientProfile: vi.fn(),
  getProfileCompletion: vi.fn(),
  updateMyPatientProfile: vi.fn(),
  updateMyProfile: vi.fn(),
}))

const patient: User = {
  userId: 21, authUserId: 210, run: '12345678-5', firstName: 'Paula', lastName: 'Rojas',
  email: 'paula@example.com', password: '', role: 'PATIENT', active: true,
  phone: '912345678', birthDate: '1990-01-01', address: 'Santiago',
}
const doctor: User = { ...patient, userId: 22, role: 'DOCTOR' }

describe('Página de perfil', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authMock.user = patient
    vi.mocked(getProfileCompletion).mockResolvedValue({ role: 'PATIENT', complete: true, missingFields: [] })
    vi.mocked(getMyPatientProfile).mockResolvedValue({
      patientProfileId: 2, userId: patient.userId,
      healthInsurance: 'Fonasa', emergencyContactName: 'Luis', emergencyContactPhone: '987654321',
      bloodType: 'O+', allergies: 'Polen', weight: 65,
    })
    vi.mocked(updateMyPatientProfile).mockImplementation(async (_token, details) => ({
      patientProfileId: 2,
      userId: patient.userId,
      healthInsurance: details.healthInsurance ?? null,
      emergencyContactName: details.emergencyContactName ?? null,
      emergencyContactPhone: details.emergencyContactPhone ?? null,
      bloodType: details.bloodType ?? null,
      allergies: details.allergies ?? null,
      weight: details.weight,
    }))
    vi.mocked(updateMyProfile).mockResolvedValue({
      userId: patient.userId, authUserId: patient.authUserId, run: patient.run,
      email: patient.email, active: patient.active,
      firstName: patient.firstName, lastName: patient.lastName, phone: '900000000',
      birthDate: patient.birthDate ?? null, address: 'Providencia',
    })
    vi.mocked(getActiveSpecialties).mockResolvedValue([{ specialtyId: 4, specialtyName: 'Cardiología', active: true }])
    vi.mocked(getDoctorProfileForCurrentUser).mockRejectedValue(new Error('Aún no creado'))
    vi.mocked(createDoctorProfileForCurrentUser).mockResolvedValue({
      doctorId: 5, userId: doctor.userId, active: true, medicalLicenseNumber: 'MED-123', specialtyIds: [4],
    })
  })

  it('carga y guarda datos personales y opcionales del paciente', async () => {
    const user = userEvent.setup()
    render(<Perfil />)

    expect(await screen.findByDisplayValue('Fonasa')).toBeInTheDocument()
    await user.clear(screen.getAllByLabelText(/Teléfono/)[0])
    await user.type(screen.getAllByLabelText(/Teléfono/)[0], '900000000')
    await user.click(screen.getByRole('button', { name: 'Guardar datos personales' }))
    await waitFor(() => expect(updateMyProfile).toHaveBeenCalledWith('profile-token', expect.objectContaining({
      phone: '900000000', address: 'Santiago',
    })))
    expect(authMock.startSession).toHaveBeenCalled()
    expect(await screen.findByRole('status')).toHaveTextContent('Tu perfil está completo')

    await user.click(screen.getByText('Datos opcionales para tu atención'))
    await user.clear(screen.getByLabelText('Previsión'))
    await user.type(screen.getByLabelText('Previsión'), 'Isapre')
    fireEvent.change(screen.getByLabelText('Peso (kg, opcional)'), { target: { value: '' } })
    await user.click(screen.getByRole('button', { name: 'Guardar datos opcionales' }))
    await waitFor(() => expect(updateMyPatientProfile).toHaveBeenCalledWith('profile-token', expect.objectContaining({
      healthInsurance: 'Isapre', weight: null,
    })))
    expect(await screen.findByRole('status')).toHaveTextContent('Datos opcionales de atención guardados')
  })

  it('muestra errores al cargar o guardar información', async () => {
    vi.mocked(getProfileCompletion).mockRejectedValueOnce(new Error('No disponible'))
    const { unmount } = render(<Perfil />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No disponible')
    unmount()

    vi.mocked(getProfileCompletion).mockResolvedValue({ role: 'PATIENT', complete: false, missingFields: ['phone'] })
    vi.mocked(updateMyProfile).mockRejectedValue(new Error('No se pudo guardar'))
    render(<Perfil />)
    await screen.findByRole('button', { name: 'Guardar datos personales' })
    await userEvent.click(screen.getByRole('button', { name: 'Guardar datos personales' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
  })

  it('permite crear el perfil profesional de un médico', async () => {
    authMock.user = doctor
    vi.mocked(getProfileCompletion).mockResolvedValue({
      role: 'DOCTOR', complete: false, missingFields: ['doctorProfile'],
    })
    const user = userEvent.setup()
    render(<Perfil />)

    await user.type(await screen.findByLabelText('Número de registro profesional'), 'MED-123')
    await user.click(screen.getByLabelText('Cardiología'))
    await user.click(screen.getByRole('button', { name: 'Guardar perfil profesional' }))
    await waitFor(() => expect(createDoctorProfileForCurrentUser).toHaveBeenCalledWith('profile-token', {
      medicalLicenseNumber: 'MED-123', specialtyIds: [4],
    }))
    expect(await screen.findByRole('status')).toHaveTextContent('Perfil profesional guardado')
  })

  it('muestra el perfil médico existente cuando ya está creado', async () => {
    authMock.user = doctor
    vi.mocked(getProfileCompletion).mockResolvedValue({
      role: 'DOCTOR', complete: false, missingFields: ['doctorProfile'],
    })
    vi.mocked(getDoctorProfileForCurrentUser).mockResolvedValue({
      doctorId: 5, userId: doctor.userId, active: true, medicalLicenseNumber: 'MED-123', specialtyIds: [],
    })
    render(<Perfil />)

    expect(await screen.findByText('Perfil profesional ya registrado.')).toBeInTheDocument()
  })
})
