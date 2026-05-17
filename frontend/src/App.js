import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import AppShell from "./components/AppShell";
import ProtectedRoute from "./components/ProtectedRoute";
import ManagerRoute from "./components/ManagerRoute";
import AdminRoute from "./components/AdminRoute";

import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import OtpPage from "./pages/OtpPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import DashboardPage from "./pages/DashboardPage";
import DocumentsPage from "./pages/DocumentsPage";
import NewFolderPage from "./pages/NewFolderPage";
import ReportsPage from "./pages/ReportsPage";
import AdminPanel from "./pages/AdminPanel";
import SettingsPage from "./pages/SettingsPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-otp" element={<OtpPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Protected routes */}
        <Route path="/" element={
          <ProtectedRoute><AppShell><DashboardPage /></AppShell></ProtectedRoute>
        } />

        <Route path="/documents" element={
          <ProtectedRoute><AppShell><DocumentsPage /></AppShell></ProtectedRoute>
        } />

        <Route path="/new-folder" element={
          <ProtectedRoute><AppShell><NewFolderPage /></AppShell></ProtectedRoute>
        } />

        {/* Manager-only routes */}
        <Route path="/reports" element={
          <ManagerRoute><AppShell><ReportsPage /></AppShell></ManagerRoute>
        } />

        {/* Admin-only routes */}
        <Route path="/admin" element={
          <AdminRoute><AppShell><AdminPanel /></AppShell></AdminRoute>
        } />

        <Route path="/settings" element={
          <ProtectedRoute><AppShell><SettingsPage /></AppShell></ProtectedRoute>
        } />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
