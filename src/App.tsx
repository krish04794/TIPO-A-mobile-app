import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { CatalogueContext, usePoll } from './lib/api';
import type { Catalogue } from './types';
import AppShell from './components/AppShell';
import Dashboard from './pages/Dashboard';
import Screener from './pages/Screener';
import IpoPage from './pages/IpoPage';
import About from './pages/About';

const AdminApp = lazy(() => import('./admin/AdminApp'));

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const catalogue = usePoll<Catalogue>(pathname.startsWith('/admin') ? null : '/api/ipos', 60_000);

  // The admin portal has its own layout (no public sidebar or ticker)
  if (pathname.startsWith('/admin')) {
    return (
      <Suspense fallback={null}>
        <AdminApp />
      </Suspense>
    );
  }

  return (
    <CatalogueContext.Provider value={catalogue}>
      <AppShell>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/ipos" element={<Screener />} />
          <Route path="/ipos/:segment" element={<Screener />} />
          <Route path="/ipo/:id" element={<IpoPage />} />
          <Route path="/methodology" element={<About />} />
          <Route path="*" element={<Dashboard />} />
        </Routes>
      </AppShell>
    </CatalogueContext.Provider>
  );
}
