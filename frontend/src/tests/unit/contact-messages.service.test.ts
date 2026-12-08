import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getContactMessages, sendContactMessage } from '../../services/contact-messages.service'

const { apiRequest } = vi.hoisted(() => ({ apiRequest: vi.fn() }))
vi.mock('../../services/api-client', () => ({ apiRequest }))

describe('contact-messages.service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('envía un mensaje de contacto y devuelve el registro creado', async () => {
    const input = { name: 'Ana Pérez', email: 'ana@example.cl', subject: 'Consulta', message: 'Necesito información' }
    const created = { contactMessageId: 3, ...input, createdAt: '2026-12-07T12:00:00' }
    apiRequest.mockResolvedValue({ data: created })

    await expect(sendContactMessage(input)).resolves.toEqual(created)
    expect(apiRequest).toHaveBeenCalledWith('/contact-messages', { method: 'POST', body: input })
  })

  it('carga mensajes con autenticación', async () => {
    apiRequest.mockResolvedValue({ data: [{ contactMessageId: 3, name: 'Ana' }] })
    await expect(getContactMessages('jwt')).resolves.toEqual([{ contactMessageId: 3, name: 'Ana' }])
    expect(apiRequest).toHaveBeenCalledWith('/contact-messages', { token: 'jwt' })
  })
})
