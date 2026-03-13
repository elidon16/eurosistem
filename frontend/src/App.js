import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "./components/ui/sonner";
import { LanguageProvider } from "./contexts/LanguageContext";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import MainLayout from "./components/MainLayout";
import LoginPage from "./pages/LoginPage";
import SupervisorDashboard from "./pages/SupervisorDashboard";
import CapoCantiereDashboard from "./pages/CapoCantiereDashboard";
import OperaioDashboard from "./pages/OperaioDashboard";
import CantieriPage from "./pages/CantieriPage";
import CantiereDetailPage from "./pages/CantiereDetailPage";
import UsersPage from "./pages/UsersPage";
import UserDetailPage from "./pages/UserDetailPage";
import ProductsPage from "./pages/ProductsPage";
import ReportPage from "./pages/ReportPage";
import FeedbackPage from "./pages/FeedbackPage";
import SettingsPage from "./pages/SettingsPage";
import InvoicesPage from "./pages/InvoicesPage";
import ChatPage from "./pages/ChatPage";
import AlertsPage from "./pages/AlertsPage";
import AssignmentsPage from "./pages/AssignmentsPage";
import SpeseAmministrativePage from "./pages/SpeseAmministrativePage";
import CostReportPage from "./pages/CostReportPage";
import NotificationsPage from "./pages/NotificationsPage";
import PayrollPage from "./pages/PayrollPage";
import AttendanceReportPage from "./pages/AttendanceReportPage";
import SuppliersPage from "./pages/SuppliersPage";
import SupplierDetailPage from "./pages/SupplierDetailPage";
import WarehousesPage from "./pages/WarehousesPage";
import PurchaseInvoicesPage from "./pages/PurchaseInvoicesPage";
import PurchaseInvoiceDetailPage from "./pages/PurchaseInvoiceDetailPage";
import PreventiviPage from "./pages/PreventiviPage";
import AIAssistantPage from "./pages/AIAssistantPage";
import CassaPage from "./pages/CassaPage";
import ScadenzarioPage from "./pages/ScadenzarioPage";
import CheckInMapPage from "./pages/CheckInMapPage";
import DocumentiCompletezzaPage from "./pages/DocumentiCompletezzaPage";
import SubappaltiPage from "./pages/SubappaltiPage";
import MissingMaterialsPage from "./pages/MissingMaterialsPage";
import VehiclesPage from "./pages/VehiclesPage";
import VehicleDetailPage from "./pages/VehicleDetailPage";
import EquipmentPage from "./pages/EquipmentPage";
import EquipmentDetailPage from "./pages/EquipmentDetailPage";
import PagatAdministrativePage from "./pages/PagatAdministrativePage";
import ExchangeRatePage from "./pages/ExchangeRatePage";
import AttendanceDashboardPage from "./pages/AttendanceDashboardPage";
import LeaveManagementPage from "./pages/LeaveManagementPage";
import AIReportsPage from "./pages/AIReportsPage";
import AIAdvancedPage from "./pages/AIAdvancedPage";
import PreventiviSmartPage from "./pages/PreventiviSmartPage";
import AIDashboardPage from "./pages/AIDashboardPage";
import CertificatesPage from "./pages/CertificatesPage";
import VehicleGPSPage from "./pages/VehicleGPSPage";
import SmartNotificationsPage from "./pages/SmartNotificationsPage";

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { isAuthenticated, user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }
  
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  
  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  
  return <MainLayout>{children}</MainLayout>;
};

const DashboardRouter = () => {
  const { user } = useAuth();
  
  // Dirigente, Supervisor, Finanze use Supervisor Dashboard (with role-based data filtering)
  if (user?.role === 'dirigente' || user?.role === 'supervisor' || user?.role === 'finanze') {
    return <SupervisorDashboard />;
  } else if (user?.role === 'capo_cantiere') {
    return <CapoCantiereDashboard />;
  } else {
    return <OperaioDashboard />;
  }
};

const AuthRedirect = () => {
  const { isAuthenticated, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }
  
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  
  return <LoginPage />;
};

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<AuthRedirect />} />
      
      <Route path="/dashboard" element={
        <ProtectedRoute>
          <DashboardRouter />
        </ProtectedRoute>
      } />
      
      <Route path="/cantieri" element={
        <ProtectedRoute>
          <CantieriPage />
        </ProtectedRoute>
      } />
      
      <Route path="/cantieri/:id" element={
        <ProtectedRoute>
          <CantiereDetailPage />
        </ProtectedRoute>
      } />
      
      <Route path="/users" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor']}>
          <UsersPage />
        </ProtectedRoute>
      } />
      
      <Route path="/users/:id" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor', 'finanze']}>
          <UserDetailPage />
        </ProtectedRoute>
      } />
      
      <Route path="/assignments" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor']}>
          <AssignmentsPage />
        </ProtectedRoute>
      } />
      
      <Route path="/products" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <ProductsPage />
        </ProtectedRoute>
      } />
      
      <Route path="/invoices" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <InvoicesPage />
        </ProtectedRoute>
      } />
      
      <Route path="/preventivi" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <PreventiviPage />
        </ProtectedRoute>
      } />
      
      <Route path="/fixed-costs" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <SpeseAmministrativePage />
        </ProtectedRoute>
      } />
      
      <Route path="/exchange-rate" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <ExchangeRatePage />
        </ProtectedRoute>
      } />
      
      <Route path="/pagat-administrative" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <PagatAdministrativePage />
        </ProtectedRoute>
      } />
      
      <Route path="/cassa" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <CassaPage />
        </ProtectedRoute>
      } />
      
      <Route path="/scadenzario" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <ScadenzarioPage />
        </ProtectedRoute>
      } />
      
      <Route path="/checkin-map" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor']}>
          <CheckInMapPage />
        </ProtectedRoute>
      } />
      
      <Route path="/attendance-dashboard" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor', 'finanze']}>
          <AttendanceDashboardPage />
        </ProtectedRoute>
      } />
      
      <Route path="/ai-reports" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <AIReportsPage />
        </ProtectedRoute>
      } />
      
      <Route path="/ai-advanced" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze', 'supervisor']}>
          <AIAdvancedPage />
        </ProtectedRoute>
      } />
      
      <Route path="/preventivi-smart" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <PreventiviSmartPage />
        </ProtectedRoute>
      } />
      
      <Route path="/ai-dashboard" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <AIDashboardPage />
        </ProtectedRoute>
      } />
      
      <Route path="/certificates" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze', 'supervisor']}>
          <CertificatesPage />
        </ProtectedRoute>
      } />
      
      <Route path="/vehicle-gps" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor']}>
          <VehicleGPSPage />
        </ProtectedRoute>
      } />
      
      <Route path="/smart-notifications" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze', 'supervisor']}>
          <SmartNotificationsPage />
        </ProtectedRoute>
      } />
      
      <Route path="/leave-management" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor', 'finanze', 'operaio']}>
          <LeaveManagementPage />
        </ProtectedRoute>
      } />
      
      <Route path="/vehicles" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze', 'supervisor']}>
          <VehiclesPage />
        </ProtectedRoute>
      } />
      
      <Route path="/vehicles/:id" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze', 'supervisor']}>
          <VehicleDetailPage />
        </ProtectedRoute>
      } />
      
      <Route path="/equipment" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze', 'supervisor']}>
          <EquipmentPage />
        </ProtectedRoute>
      } />
      
      <Route path="/equipment/:id" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze', 'supervisor']}>
          <EquipmentDetailPage />
        </ProtectedRoute>
      } />
      
      <Route path="/cost-report" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <CostReportPage />
        </ProtectedRoute>
      } />
      
      <Route path="/payroll" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <PayrollPage />
        </ProtectedRoute>
      } />
      
      <Route path="/attendance-report" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze', 'supervisor']}>
          <AttendanceReportPage />
        </ProtectedRoute>
      } />
      
      <Route path="/notifications" element={
        <ProtectedRoute>
          <NotificationsPage />
        </ProtectedRoute>
      } />
      
      <Route path="/report" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor', 'finanze']}>
          <ReportPage />
        </ProtectedRoute>
      } />
      
      <Route path="/feedback" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor']}>
          <FeedbackPage />
        </ProtectedRoute>
      } />
      
      <Route path="/alerts" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor']}>
          <AlertsPage />
        </ProtectedRoute>
      } />
      
      <Route path="/chat" element={
        <ProtectedRoute>
          <ChatPage />
        </ProtectedRoute>
      } />
      
      <Route path="/settings" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor', 'finanze']}>
          <SettingsPage />
        </ProtectedRoute>
      } />
      
      <Route path="/suppliers" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <SuppliersPage />
        </ProtectedRoute>
      } />
      
      <Route path="/suppliers/:id" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <SupplierDetailPage />
        </ProtectedRoute>
      } />
      
      <Route path="/warehouses" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze', 'supervisor']}>
          <WarehousesPage />
        </ProtectedRoute>
      } />
      
      <Route path="/purchase-invoices" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <PurchaseInvoicesPage />
        </ProtectedRoute>
      } />
      
      <Route path="/purchase-invoices/:id" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <PurchaseInvoiceDetailPage />
        </ProtectedRoute>
      } />
      
      <Route path="/ai-assistant" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <AIAssistantPage />
        </ProtectedRoute>
      } />
      
      <Route path="/documenti-completezza" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <DocumentiCompletezzaPage />
        </ProtectedRoute>
      } />
      
      <Route path="/subappalti" element={
        <ProtectedRoute allowedRoles={['dirigente', 'finanze']}>
          <SubappaltiPage />
        </ProtectedRoute>
      } />
      
      <Route path="/materials" element={
        <ProtectedRoute allowedRoles={['dirigente', 'supervisor', 'finanze', 'capo_cantiere']}>
          <MissingMaterialsPage />
        </ProtectedRoute>
      } />
      
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <AppRoutes />
            <Toaster position="top-right" richColors />
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
