import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import LoginPage from "./auth/LoginPage";
import ForgotPasswordPage from "./auth/ForgotPasswordPage";
import AppLayout from "./layouts/AppLayout";
import EmptyScreen from "./pages/EmptyScreen";
import SupportPage from "./pages/support/SupportPage";
import TicketDetailPage from "./pages/support/TicketDetailPage";
import PayrollPage from "./pages/payroll/PayrollPage";
import AttendancePage from "./pages/attendance/AttendancePage";
import LeavePage from "./pages/leave/LeavePage";
import LeavePolicyPage from "./pages/leave/LeavePolicyPage";
import EmployeesPage from "./pages/employees/EmployeesPage";
import AddEmployeePage from "./pages/employees/AddEmployeePage";
import EditEmployeePage from "./pages/employees/EditEmployeePage";
import ViewEmployeePage from "./pages/employees/ViewEmployeePage";
import AddInternPage from "./pages/interns/AddInternPage";
import EditInternPage from "./pages/interns/EditInternPage";
import ViewInternPage from "./pages/interns/ViewInternPage";
import OrgStructurePage from "./pages/departments/OrganizationPage";
import AssetsPage from "./pages/assets/AssetsPage";
import OrganizationPage from "./pages/settings/OrganizationPage";
import RegularizationPage from "./pages/regularization/RegularizationPage";
import AdvanceLoanPage from "./pages/advance-loan/AdvanceLoanPage";
import ExpensesPage from "./pages/expenses/ExpensesPage";
import ResignationPage from "./pages/resignation/ResignationPage";
import MyProfilePage from "./pages/profile/MyProfilePage";
import NotificationsPage from "./pages/notifications/NotificationsPage";
import CorrectionReviewPage from "./pages/corrections/CorrectionReviewPage";
import RegularizationEditPage from "./pages/regularization/RegularizationEditPage";
import { RegularizationConfig } from "./pages/regularization/RegularizationConfig";

import { getAuthToken } from "./lib/authStorage";
import { APP_NAV_ITEMS } from "./layouts/navConfig";
import { vendorDashboardPath } from "./lib/vendorPath";
import { readSessionUser } from "./layouts/sessionUser";


function RequireAuth({ children }: { children: ReactNode }) {
  if (!getAuthToken()) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function LegacyDashboardRedirect() {
  const user = readSessionUser();
  return <Navigate to={vendorDashboardPath(user)} replace />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        <Route
          path="/:vendorSlug"
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route path="employees/new" element={<AddEmployeePage />} />
          <Route path="employees/interns/new" element={<AddInternPage />} />
          <Route
            path="employees/interns/:internId/edit"
            element={<EditInternPage />}
          />
          <Route path="employees/interns/:internId" element={<ViewInternPage />} />
          <Route
            path="employees/:employeeId/edit"
            element={<EditEmployeePage />}
          />
          <Route path="employees/:employeeId" element={<ViewEmployeePage />} />

          <Route path="letters" element={<EmptyScreen />} />
          <Route path="leave/policy" element={<LeavePolicyPage />} />
          <Route path="profile" element={<MyProfilePage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="support" element={<SupportPage />} />
          <Route path="support/:ticketId" element={<TicketDetailPage />} />
          <Route path="profile-corrections" element={<CorrectionReviewPage />} />
          <Route path="regularization/edit" element={<RegularizationEditPage />} />
          <Route path="regularization/settings" element={<RegularizationConfig />} />
          {APP_NAV_ITEMS.map((item) => (
            <Route
              key={item.path}
              path={item.path.replace(/^\//, "")}
              element={
                item.path === "/employees" ? (
                  <EmployeesPage />
                ) : item.path === "/attendance" ? (
                  <AttendancePage />
                ) : item.path === "/leave" ? (
                  <LeavePage />
                ) : item.path === "/departments" ? (
                  <OrgStructurePage />
                ) : item.path === "/assets" ? (
                  <AssetsPage />
                ) : item.path === "/settings" ? (
                  <OrganizationPage />
                ) : item.path === "/regularization" ? (
                  <RegularizationPage />
                ) : item.path === "/advance-loan" ? (
                  <AdvanceLoanPage />
                ) : item.path === "/expenses" ? (
                  <ExpensesPage />
                ) : item.path === "/resignation" ? (
                  <ResignationPage />
                ) : item.path === "/payroll" ? (
                  <PayrollPage />
                ) : item.path === "/profile-corrections" ? (
                  <CorrectionReviewPage />
                ) : (
                  <EmptyScreen />
                )
              }
            />
          ))}
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>

        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <LegacyDashboardRedirect />
            </RequireAuth>
          }
        />

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
