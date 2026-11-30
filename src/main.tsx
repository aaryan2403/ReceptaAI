import { StrictMode, lazy } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import './index.css'

import { publicRoutes } from './routes/publicRoutes.tsx'
import NotFound from './pages/NotFound.tsx'
import Loading from './components/RouteLoading.tsx'
import { RouteHead } from './seo/head.ts'

const ProtectedRoute = lazy(() => import('./components/ProtectedRoute.tsx'))
const AdminRoute = lazy(() => import('./components/AdminRoute.tsx'))

// Signed-in and admin pages load on demand so public marketing pages
// don't download dashboard, Supabase and voice SDK code up front.
const Login = lazy(() => import('./pages/Login.tsx'))
const Dashboard = lazy(() => import('./pages/Dashboard.tsx'))
const Calls = lazy(() => import('./pages/Calls.tsx'))
const Agent = lazy(() => import('./pages/Agent.tsx'))
const Billing = lazy(() => import('./pages/Billing.tsx'))
const Settings = lazy(() => import('./pages/Settings.tsx'))
const ResetPassword = lazy(() => import('./pages/ResetPassword.tsx'))
const Admin = lazy(() => import('./pages/Admin.tsx'))
const AdminOperationsPage = lazy(() => import('./pages/AdminOperationsPage.tsx'))
const CustomerRequests = lazy(() => import('./pages/CustomerRequests.tsx'))
const AdminRequests = lazy(() => import('./pages/AdminRequests.tsx'))
const Demo = lazy(() => import('./pages/Demo.tsx'))


const app = (
  <StrictMode>
    <BrowserRouter>
      <RouteHead />
      <Routes>
        {/* Public (prerendered) */}
        {publicRoutes.map(route => <Route key={route.path} path={route.path} element={route.element} />)}
        <Route path="/product" element={<Navigate to="/our-product" replace />} />
        <Route path="/demo" element={<Loading><Demo /></Loading>} />

        <Route
          path="/login"
          element={<Loading><Login /></Loading>}
        />

        <Route
          path="/reset-password"
          element={<Loading><ResetPassword /></Loading>}
        />

        {/* =====================================================
            CLIENT DASHBOARD
           ===================================================== */}

        {/* Every signed-in customer can view the workspace.
            Billing controls receptionist service, not page access. */}
        <Route
          path="/dashboard"
          element={
            <Loading><ProtectedRoute>
              <Loading><Dashboard /></Loading>
            </ProtectedRoute></Loading>
          }
        />

        {/* Dashboard pages remain available after billing ends. */}
        <Route
          path="/dashboard/calls"
          element={
            <Loading><ProtectedRoute>
              <Loading><Calls /></Loading>
            </ProtectedRoute></Loading>
          }
        />

        {/* Old calendar links now open Calls. */}
        <Route
          path="/dashboard/calendar"
          element={
            <Loading><ProtectedRoute>
              <Navigate to="/dashboard/calls" replace />
            </ProtectedRoute></Loading>
          }
        />

        <Route
          path="/dashboard/employees"
          element={
            <Loading><ProtectedRoute>
              <Navigate to="/dashboard/calls" replace />
            </ProtectedRoute></Loading>
          }
        />

        <Route
          path="/dashboard/employee-hours"
          element={
            <Loading><ProtectedRoute>
              <Navigate to="/dashboard/calls" replace />
            </ProtectedRoute></Loading>
          }
        />

        {/* Dashboard pages remain available after billing ends. */}
        <Route
          path="/dashboard/agent"
          element={
            <Loading><ProtectedRoute>
              <Loading><Agent /></Loading>
            </ProtectedRoute></Loading>
          }
        />

        {/* Billing stays reachable for logged-in users.
            This is important for cancelled customers later. */}
        <Route
          path="/dashboard/billing"
          element={
            <Loading><ProtectedRoute>
              <Loading><Billing /></Loading>
            </ProtectedRoute></Loading>
          }
        />

        {/* Settings stays reachable for pending,
            active and cancelled users. */}
        <Route
          path="/dashboard/settings"
          element={
            <Loading><ProtectedRoute>
              <Loading><Settings /></Loading>
            </ProtectedRoute></Loading>
          }
        />

        {/* Available to both Standard and Pro customers. */}
        <Route
          path="/dashboard/requests"
          element={
            <Loading><ProtectedRoute>
              <Loading><CustomerRequests /></Loading>
            </ProtectedRoute></Loading>
          }
        />

        {/* =====================================================
            RECEPTA ADMIN
           ===================================================== */}

        <Route
          path="/admin"
          element={
            <Loading><AdminRoute>
              <Loading><Admin /></Loading>
            </AdminRoute></Loading>
          }
        />

        <Route
          path="/admin/client/:id"
          element={
            <Loading><AdminRoute>
              <Navigate to="/admin" replace />
            </AdminRoute></Loading>
          }
        />

        <Route
          path="/admin/requests"
          element={
            <Loading><AdminRoute>
              <Loading><AdminRequests /></Loading>
            </AdminRoute></Loading>
          }
        />

        <Route path="/admin/operations" element={<Loading><AdminRoute><Loading><AdminOperationsPage /></Loading></AdminRoute></Loading>} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
)

// Public pages arrive as prerendered HTML and are hydrated; the app shell
// used for private routes has an empty root and is rendered normally.
const container = document.getElementById('root')!
if (container.hasChildNodes()) hydrateRoot(container, app)
else createRoot(container).render(app)
