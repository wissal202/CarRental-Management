import { NavLink } from 'react-router-dom'
import Icon from './Icon.jsx'

const navigation = [
  { label: 'Tableau de bord', path: '/', icon: 'dashboard' },
  { label: 'Clients', path: '/clients', icon: 'clients' },
  { label: 'Véhicules', path: '/vehicules', icon: 'vehicles' },
  { label: 'Locations', path: '/locations', icon: 'rental' },
  { label: 'Contrats', path: '/contrats', icon: 'contract' },
  { label: 'Paiements', path: '/paiements', icon: 'payment' },
  { label: 'Paramètres', path: '/parametres', icon: 'settings' },
]

export const pageTitles = Object.fromEntries(navigation.map(({ path, label }) => [path, label]))

export default function Sidebar({ open, onNavigate }) {
  return (
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`} aria-label="Navigation principale">
      <NavLink to="/" className="brand-lockup" onClick={onNavigate}>
        <span className="brand-mark"><Icon name="vehicles" size={23} /></span>
        <span className="brand-copy">
          <strong>rental<span>o</span></strong>
          <small>GESTION DE FLOTTE</small>
        </span>
      </NavLink>

      <div className="sidebar-label">MENU PRINCIPAL</div>
      <nav className="side-nav">
        {navigation.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            onClick={onNavigate}
            className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
          >
            <Icon name={item.icon} size={19} />
            <span>{item.label}</span>
            {item.path === '/locations' && <span className="nav-count">8</span>}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="support-card">
          <div className="support-icon"><Icon name="fuel" size={18} /></div>
          <strong>Besoin d'aide ?</strong>
          <p>Votre espace de gestion est prêt.</p>
          <span className="support-link">Centre d'assistance <Icon name="arrow" size={14} /></span>
        </div>
        <div className="sidebar-version"><span className="online-dot" /> Système opérationnel</div>
      </div>
    </aside>
  )
}
