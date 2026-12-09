import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../lib/api'
import { useAppStore } from '../store/useAppStore'
import App from '../App'

afterEach(() => vi.restoreAllMocks())

it('opens the public route without consuming a code and accepts on explicit submission', async () => {
  const post = vi.spyOn(api, 'post').mockRejectedValueOnce(new Error('This invitation is unavailable.'))
    .mockResolvedValueOnce({ status: 204 })
  useAppStore.setState({ isAuthenticated: false, isBootstrapped: true, userRole: 'MEMBER', currentUser: null })
  render(<MemoryRouter initialEntries={['/invitation']}><App /></MemoryRouter>)
  const code = await screen.findByLabelText('Code from your invitation email')
  expect(post).not.toHaveBeenCalled()
  const token = 'A'.repeat(43)
  fireEvent.change(code, { target: { value: token } })
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Test Recipient' } })
  fireEvent.change(screen.getByLabelText(/Choose a password/), { target: { value: 'password-for-test' } })
  fireEvent.click(screen.getByRole('button', { name: 'Accept and create account' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('invitation is unavailable')
  fireEvent.click(screen.getByRole('button', { name: 'Accept and create account' }))
  expect(await screen.findByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login')
  expect(post).toHaveBeenCalledWith('/auth/invitations/accept', { code: token, name: 'Test Recipient', password: 'password-for-test' })
})
