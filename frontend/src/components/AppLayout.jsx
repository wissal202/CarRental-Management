import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar.jsx'
import Topbar from './Topbar.jsx'

export default function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="app-shell">
      <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
      {menuOpen && <button className="sidebar-scrim" onClick={() => setMenuOpen(false)} aria-label="Fermer le menu" />}
      <div className="app-main">
        <Topbar onMenuClick={() => setMenuOpen(true)} />
        <main className="page-content"><Outlet /></main>
        <footer className="app-footer"><span>© 2025 Rentalo Management</span><span>Plateforme de gestion de flotte</span></footer>
      </div>
    </div>
  )
}
