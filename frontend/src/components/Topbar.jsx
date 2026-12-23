import { useLocation } from 'react-router-dom'
import Icon from './Icon.jsx'
import { pageTitles } from './Sidebar.jsx'

export default function Topbar({ onMenuClick }) {
  const { pathname } = useLocation()
  const title = pageTitles[pathname] || 'Tableau de bord'

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="icon-button mobile-menu" onClick={onMenuClick} aria-label="Ouvrir le menu">
          <Icon name="menu" />
        </button>
        <div>
          <div className="breadcrumb-line">Espace de gestion <span>/</span> <strong>{title}</strong></div>
          <h1 className="topbar-title">{title}</h1>
        </div>
      </div>
      <div className="topbar-actions">
        <div className="topbar-date"><Icon name="calendar" size={17} /><span>{new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</span></div>
        <button className="icon-button notification-button" aria-label="Notifications">
          <Icon name="bell" size={19} /><span className="notification-dot" />
        </button>
        <div className="topbar-divider" />
        <button className="profile-button" aria-label="Profil administrateur">
          <span className="avatar avatar-admin">AM</span>
          <span className="profile-copy"><strong>Admin Manager</strong><small>Administrateur</small></span>
          <Icon name="chevron" size={15} className="profile-chevron" />
        </button>
      </div>
    </header>
  )
}
