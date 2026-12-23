import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Clients from './pages/Clients.jsx'
import Vehicles from './pages/Vehicles.jsx'
import Locations from './pages/Locations.jsx'
import Contrats from './pages/Contrats.jsx'
import Paiements from './pages/Paiements.jsx'
import Parametres from './pages/Parametres.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="clients" element={<Clients />} />
          <Route path="vehicules" element={<Vehicles />} />
          <Route path="locations" element={<Locations />} />
          <Route path="contrats" element={<Contrats />} />
          <Route path="paiements" element={<Paiements />} />
          <Route path="parametres" element={<Parametres />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
