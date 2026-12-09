import { lazy, StrictMode, Suspense } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import './index.css'

import { notFoundRoute, publicRoutes } from './routes/publicRoutes'
import ConsentBanner from './components/ConsentBanner'
import { PUBLIC_EXPERIENCE_ENABLED } from './lib/experience/paths'

// Private app pages are code-split: marketing visitors never download dashboard, admin or Supabase code.
const Login = lazy(() => import('./pages/Login.tsx'))
const Dashboard = lazy(() => import('./pages/Dashboard.tsx'))
const Calls = lazy(() => import('./pages/Calls.tsx'))
const Agent = lazy(() => import('./pages/Agent.tsx'))
const Billing = lazy(() => import('./pages/Billing.tsx'))
const Settings = lazy(() => import('./pages/Settings.tsx'))
const ResetPassword = lazy(() => import('./pages/ResetPassword.tsx'))
const Admin = lazy(() => import('./pages/Admin.tsx'))
const AdminOperationsPage = lazy(() => import('./pages/AdminOperationsPage.tsx'))
const AdminCompanyNumbers = lazy(() => import('./pages/AdminCompanyNumbers.tsx'))
const CustomerRequests = lazy(() => import('./pages/CustomerRequests.tsx'))
const AdminRequests = lazy(() => import('./pages/AdminRequests.tsx'))
const ExperienceCentre = lazy(() => import('./pages/ExperienceCentre.tsx'))
const AdminExperience = lazy(() => import('./pages/AdminExperience.tsx'))
const AdminGeminiLive = lazy(() => import('./pages/AdminGeminiLive.tsx'))
const Demo = lazy(() => import('./pages/Demo.tsx'))
const ProtectedRoute = lazy(() => import('./components/ProtectedRoute.tsx'))
const AdminRoute = lazy(() => import('./components/AdminRoute.tsx'))

const app = (
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<div className="routeLoading" aria-busy="true" />}>
        <Routes>
          {/* Public (prerendered at build time) */}
          {publicRoutes}

          {/* Client-only pages, served from the noindex app shell */}
          <Route path="/demo" element={<Demo />} />
          <Route path="/ai-experience-centre" element={PUBLIC_EXPERIENCE_ENABLED ? <ExperienceCentre variant="public" /> : <Navigate to="/" replace />} />
          <Route path="/try-ai" element={<Navigate to={PUBLIC_EXPERIENCE_ENABLED ? '/ai-experience-centre' : '/'} replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* =====================================================
              CLIENT DASHBOARD
             ===================================================== */}

          {/* Every signed-in customer can view the workspace.
              Billing controls receptionist service, not page access. */}
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          {/* Dashboard pages remain available after billing ends. */}
          <Route path="/dashboard/calls" element={<ProtectedRoute><Calls /></ProtectedRoute>} />
          {/* Old calendar links now open Calls. */}
          <Route path="/dashboard/calendar" element={<ProtectedRoute><Navigate to="/dashboard/calls" replace /></ProtectedRoute>} />
          <Route path="/dashboard/employees" element={<ProtectedRoute><Navigate to="/dashboard/calls" replace /></ProtectedRoute>} />
          <Route path="/dashboard/employee-hours" element={<ProtectedRoute><Navigate to="/dashboard/calls" replace /></ProtectedRoute>} />
          <Route path="/dashboard/agent" element={<ProtectedRoute><Agent /></ProtectedRoute>} />
          {/* Billing stays reachable for logged-in users.
              This is important for cancelled customers later. */}
          <Route path="/dashboard/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
          {/* Settings stays reachable for pending, active and cancelled users. */}
          <Route path="/dashboard/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
          {/* Available to both Standard and Pro customers. */}
          <Route path="/dashboard/requests" element={<ProtectedRoute><CustomerRequests /></ProtectedRoute>} />
          {/* AI Experience Centre: on-device demo agents, independent of the live receptionist and billing. */}
          <Route path="/dashboard/experience" element={<ProtectedRoute><ExperienceCentre /></ProtectedRoute>} />

          {/* =====================================================
              RECEPTA ADMIN
             ===================================================== */}
          <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
          <Route path="/admin/client/:id" element={<AdminRoute><Navigate to="/admin" replace /></AdminRoute>} />
          <Route path="/admin/requests" element={<AdminRoute><AdminRequests /></AdminRoute>} />
          <Route path="/admin/operations" element={<AdminRoute><AdminOperationsPage /></AdminRoute>} />
          <Route path="/admin/company-numbers" element={<AdminRoute><AdminCompanyNumbers /></AdminRoute>} />
          <Route path="/admin/experience" element={<AdminRoute><AdminExperience /></AdminRoute>} />
          {/* Private Gemini Live prototype: admin only, intentionally not linked from any navigation. */}
          <Route path="/admin/gemini-live" element={<AdminRoute><AdminGeminiLive /></AdminRoute>} />

          {notFoundRoute}
        </Routes>
      </Suspense>
      <ConsentBanner />
    </BrowserRouter>
  </StrictMode>
)

const container = document.getElementById('root')!
// Prerendered marketing pages are hydrated in place; the app shell (login, dashboard, admin) renders fresh.
if (container.hasAttribute('data-prerendered') && container.firstElementChild) hydrateRoot(container, app)
else createRoot(container).render(app)
