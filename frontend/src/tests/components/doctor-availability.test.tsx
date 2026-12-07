import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Disponibilidad from '../../pages/medico/Disponibilidad'
import {
  clearLegacyWeeklySchedules,
  createConcreteSlot,
  deleteConcreteSlot,
  getDoctorScheduleContext,
} from '../../services/doctor-schedules.service'

const authMock = vi.hoisted(() => ({ session: { token: 'doctor-token' } }))

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => authMock }))
vi.mock('../../components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}))
vi.mock('../../components/layout/Breadcrumbs', () => ({ default: () => null }))
vi.mock('../../services/doctor-schedules.service', () => ({
  clearLegacyWeeklySchedules: vi.fn(),
  createConcreteSlot: vi.fn(),
  deleteConcreteSlot: vi.fn(),
  getDoctorScheduleContext: vi.fn(),
}))

const slot = {
  scheduleSlotId: 31,
  doctorId: 8,
  slotDate: '2026-12-09',
  startTime: '10:00:00',
  endTime: '10:30:00',
  slotStatus: 'DISPONIBLE',
  appointmentId: null,
}
const schedule = {
  doctorScheduleId: 3,
  doctorId: 8,
  dayOfWeek: 'LUNES' as const,
  startTime: '09:00:00',
  endTime: '12:00:00',
  active: true,
}

describe('Disponibilidad médica', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.setSystemTime(new Date('2026-12-07T08:00:00'))
    vi.stubGlobal('confirm', vi.fn(() => true))
    vi.mocked(getDoctorScheduleContext).mockResolvedValue({
      doctorId: 8,
      schedules: [],
      slots: [slot],
    })
    vi.mocked(createConcreteSlot).mockResolvedValue(slot)
    vi.mocked(deleteConcreteSlot).mockResolvedValue(undefined)
    vi.mocked(clearLegacyWeeklySchedules).mockResolvedValue(undefined)
  })

  it('carga y muestra horarios próximos, permite eliminar uno disponible', async () => {
    const user = userEvent.setup()
    render(<Disponibilidad />)

    expect(await screen.findByRole('button', { name: 'Eliminar' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Eliminar' }))

    await waitFor(() => expect(deleteConcreteSlot).toHaveBeenCalledWith('doctor-token', 31))
    expect(await screen.findByRole('status')).toHaveTextContent('Horario eliminado')
  })

  it('crea un horario y evita opciones que se traslapan', async () => {
    const user = userEvent.setup()
    vi.mocked(getDoctorScheduleContext).mockResolvedValue({ doctorId: 8, schedules: [], slots: [slot] })
    render(<Disponibilidad />)
    await screen.findByRole('button', { name: 'Eliminar' })

    await user.clear(screen.getByLabelText('Día'))
    await user.type(screen.getByLabelText('Día'), '2026-12-09')
    const timeSelect = screen.getByLabelText('Hora de inicio')
    expect(screen.queryByRole('option', { name: '10:00–10:30' })).not.toBeInTheDocument()
    await user.selectOptions(timeSelect, '11:00')
    await user.click(screen.getByRole('button', { name: 'Agregar al calendario' }))

    await waitFor(() => expect(createConcreteSlot).toHaveBeenCalledWith('doctor-token', {
      doctorId: 8,
      slotDate: '2026-12-09',
      startTime: '11:00',
    }))
    expect(await screen.findByRole('status')).toHaveTextContent('Horario agregado')
  })

  it('solicita confirmación antes de retirar horarios semanales antiguos', async () => {
    const user = userEvent.setup()
    vi.mocked(getDoctorScheduleContext).mockResolvedValue({ doctorId: 8, schedules: [schedule], slots: [] })
    vi.mocked(confirm).mockReturnValue(false)
    render(<Disponibilidad />)
    await screen.findByText(/horario\(s\) semanal\(es\) antiguo\(s\)/)

    await user.selectOptions(screen.getByLabelText('Hora de inicio'), '11:00')
    await user.click(screen.getByRole('button', { name: 'Agregar al calendario' }))

    expect(confirm).toHaveBeenCalledOnce()
    expect(clearLegacyWeeklySchedules).not.toHaveBeenCalled()
    expect(createConcreteSlot).not.toHaveBeenCalled()
  })

  it('muestra errores de carga y de creación', async () => {
    vi.mocked(getDoctorScheduleContext).mockRejectedValueOnce(new Error('Falló la carga'))
    const { unmount } = render(<Disponibilidad />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Falló la carga')
    unmount()

    vi.mocked(getDoctorScheduleContext).mockResolvedValue({ doctorId: 8, schedules: [], slots: [] })
    vi.mocked(createConcreteSlot).mockRejectedValue(new Error('Falló el guardado'))
    render(<Disponibilidad />)
    await screen.findByText(/Aún no has agregado horarios/)
    fireEvent.change(screen.getByLabelText('Hora de inicio'), { target: { value: '11:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar al calendario' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Falló el guardado')
  })
})
