import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MensajesContacto from '../../pages/recepcion/MensajesContacto'
import { getContactMessages, type ContactMessage } from '../../services/contact-messages.service'

const authMock = vi.hoisted(() => ({ session: { token: 'reception-token' } }))

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => authMock }))
vi.mock('../../components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}))
vi.mock('../../components/layout/Breadcrumbs', () => ({ default: () => null }))
vi.mock('../../services/contact-messages.service', () => ({ getContactMessages: vi.fn() }))

const message: ContactMessage = {
  contactMessageId: 1,
  name: 'Ana Pérez',
  email: 'ana@example.com',
  subject: 'Consulta',
  message: 'Necesito información.',
  createdAt: '2026-12-05T15:30:00',
}

describe('Bandeja de mensajes de contacto', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getContactMessages).mockResolvedValue([message])
  })

  it('muestra mensajes y permite actualizar la bandeja', async () => {
    const user = userEvent.setup()
    render(<MensajesContacto />)

    expect(await screen.findByRole('heading', { name: 'Consulta' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ana@example.com' })).toHaveAttribute('href', 'mailto:ana@example.com')
    expect(screen.getByText('Necesito información.')).toBeInTheDocument()
    expect(getContactMessages).toHaveBeenCalledWith('reception-token')

    await user.click(screen.getByRole('button', { name: 'Actualizar' }))
    expect(getContactMessages).toHaveBeenCalledTimes(2)
  })

  it('muestra el estado vacío', async () => {
    vi.mocked(getContactMessages).mockResolvedValue([])
    render(<MensajesContacto />)
    expect(await screen.findByText('Aún no se han recibido mensajes.')).toBeInTheDocument()
  })

  it('presenta el error de API y permite volver a intentar', async () => {
    const user = userEvent.setup()
    vi.mocked(getContactMessages).mockRejectedValueOnce(new Error('Servicio no disponible'))
    render(<MensajesContacto />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Servicio no disponible')
    await user.click(screen.getByRole('button', { name: 'Actualizar' }))
    expect(await screen.findByRole('heading', { name: 'Consulta' })).toBeInTheDocument()
  })
})
