import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home';
import Waiter from './pages/Waiter';
import Kitchen from './pages/Kitchen';
import Bar from './pages/Bar';
import Admin from './pages/Admin';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/camarero" element={<Waiter />} />
        <Route path="/cocina" element={<Kitchen />} />
        <Route path="/barra" element={<Bar />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
