import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth, getDefaultRouteForRoles } from './context/AuthContext';
import { ToastProvider } from './components/ui/Toast';
import { RequireAuth } from './components/guards/RequireAuth';
import { RequireRole } from './components/guards/RequireRole';
import { AppShell } from './components/layout/AppShell';
import { LoginPage } from './pages/LoginPage';
import { BedsPage } from './pages/BedsPage';
import { PatientsPage } from './pages/PatientsPage';
import { WaitlistPage } from './pages/WaitlistPage';
import { HousekeepingPage } from './pages/HousekeepingPage';
import { CityPage } from './pages/CityPage';
import { AdminPage } from './pages/AdminPage';

function RoleHomeRedirect() {
  const { roles } = useAuth();
  return <Navigate to={getDefaultRouteForRoles(roles)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/"
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route index element={<RoleHomeRedirect />} />

              <Route
                path="beds"
                element={
                  <RequireRole allowedRoles={['BED_MANAGER', 'NURSE', 'FRONT_DESK', 'HOSPITAL_ADMIN']}>
                    <BedsPage />
                  </RequireRole>
                }
              />

              <Route
                path="waitlist"
                element={
                  <RequireRole allowedRoles={['BED_MANAGER', 'NURSE', 'FRONT_DESK', 'HOSPITAL_ADMIN']}>
                    <WaitlistPage />
                  </RequireRole>
                }
              />

              <Route
                path="patients"
                element={
                  <RequireRole
                    allowedRoles={['FRONT_DESK', 'NURSE', 'DOCTOR', 'BED_MANAGER', 'HOSPITAL_ADMIN']}
                  >
                    <PatientsPage />
                  </RequireRole>
                }
              />

              <Route
                path="housekeeping"
                element={
                  <RequireRole allowedRoles={['HOUSEKEEPING', 'BED_MANAGER', 'HOSPITAL_ADMIN']}>
                    <HousekeepingPage />
                  </RequireRole>
                }
              />

              <Route
                path="city"
                element={
                  <RequireRole
                    allowedRoles={['CITY_VIEWER', 'HOSPITAL_ADMIN', 'BED_MANAGER', 'DOCTOR', 'NURSE']}
                  >
                    <CityPage />
                  </RequireRole>
                }
              />

              <Route
                path="admin"
                element={
                  <RequireRole allowedRoles={['HOSPITAL_ADMIN', 'BED_MANAGER']}>
                    <AdminPage />
                  </RequireRole>
                }
              />
            </Route>

            <Route path="*" element={<RoleHomeRedirect />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
