import { useCallback, useEffect, useRef, useState } from 'react'

export function useMobileMenu<T extends HTMLElement>() {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuContainer = useRef<T>(null)

  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const openMenu = useCallback(() => setMenuOpen(true), [])
  const toggleMenu = useCallback(() => setMenuOpen((current) => !current), [])

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') closeMenu()
    }

    function closeOnResize() {
      if (window.innerWidth >= 1024) closeMenu()
    }

    document.addEventListener('keydown', closeOnEscape)
    window.addEventListener('resize', closeOnResize)

    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('resize', closeOnResize)
    }
  }, [closeMenu])

  return { menuOpen, menuContainer, closeMenu, openMenu, toggleMenu }
}
