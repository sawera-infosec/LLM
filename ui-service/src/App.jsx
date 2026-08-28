import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';

import Login      from './pages/Login';
import Register   from './pages/Register';
import Dashboard  from './pages/Dashboard';
import Datasets   from './pages/Datasets';
import Tokenizer  from './pages/Tokenizer';
import Training   from './pages/Training';
import Playground from './pages/Playground';
import Settings   from './pages/Settings';
import Analytics  from './pages/Analytics';
import Models     from './pages/Models';

import SidebarLayout  from './components/SidebarLayout';
import ProtectedRoute from './components/ProtectedRoute';
import PageTransition from './components/PageTransition';

const AnimatedRoutes = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        {/* Public */}
        <Route path="/login"    element={<PageTransition><Login /></PageTransition>} />
        <Route path="/register" element={<PageTransition><Register /></PageTransition>} />

        {/* Protected — with sidebar */}
        <Route element={<ProtectedRoute />}>
          <Route element={<SidebarLayout />}>
            <Route path="/"           element={<PageTransition><Dashboard /></PageTransition>} />
            <Route path="/analytics"  element={<PageTransition><Analytics /></PageTransition>} />
            <Route path="/datasets"   element={<PageTransition><Datasets /></PageTransition>} />
            <Route path="/tokenizer"  element={<PageTransition><Tokenizer /></PageTransition>} />
            <Route path="/training"   element={<PageTransition><Training /></PageTransition>} />
            <Route path="/playground" element={<PageTransition><Playground /></PageTransition>} />
            <Route path="/settings"   element={<PageTransition><Settings /></PageTransition>} />
            <Route path="/models"     element={<PageTransition><Models /></PageTransition>} />
          </Route>
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  );
};

const App = () => (
  <ThemeProvider>
    <AuthProvider>
      <BrowserRouter>
        <AnimatedRoutes />
      </BrowserRouter>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
