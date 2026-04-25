import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './lib/api';
import { useLocalStorage } from './lib/storage';
import { fallbackData } from './data/fallbackData';
import AppShell from './components/AppShell.jsx';
import HomePage from './pages/HomePage.jsx';
import ConfiguratorPage from './pages/ConfiguratorPage.jsx';
import CheckoutPage from './pages/CheckoutPage.jsx';
import ReservationPage from './pages/ReservationPage.jsx';
import SuccessPage from './pages/SuccessPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import './styles.css';

const GramoContext = createContext(null);

export function useGramo() {
  const context = useContext(GramoContext);
  if (!context) throw new Error('useGramo must be used inside GramoProvider');
  return context;
}

function GramoProvider({ children }) {
  const [data, setData] = useState(fallbackData);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useLocalStorage('gramo_cart', []);
  const [promoCode, setPromoCode] = useLocalStorage('gramo_promo_code', '');

  async function refresh() {
    setLoading(true);
    try {
      const remote = await api('/api/bootstrap');
      setData({ ...fallbackData, ...remote, settings: { ...fallbackData.settings, ...(remote.settings || {}) } });
    } catch (error) {
      console.warn('Using fallback GRAMO data:', error.message);
      setData(fallbackData);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  const value = useMemo(() => ({ data, setData, loading, refresh, cart, setCart, promoCode, setPromoCode }), [data, loading, cart, setCart, promoCode, setPromoCode]);
  return <GramoContext.Provider value={value}>{children}</GramoContext.Provider>;
}

function App() {
  return (
    <BrowserRouter>
      <GramoProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/configure/:categoryId" element={<ConfiguratorPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/reserve" element={<ReservationPage />} />
            <Route path="/success/:type/:id" element={<SuccessPage />} />
          </Route>
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/dashboard" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </GramoProvider>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')).render(<App />);
