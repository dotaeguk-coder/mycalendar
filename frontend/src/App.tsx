import { Navigate, Route, Routes } from 'react-router';
import { ProtectedRoute } from './features/auth/index.ts';
import { AccountPage } from './pages/AccountPage.tsx';
import { AppShell } from './pages/AppShell.tsx';
import { CategoryPage } from './pages/CategoryPage.tsx';
import { CalendarPage } from './pages/CalendarPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { ScheduleDetailPage } from './pages/ScheduleDetailPage.tsx';
import { ScheduleFormPage } from './pages/ScheduleFormPage.tsx';
import { ScheduleListPage } from './pages/ScheduleListPage.tsx';
import { SharingPage } from './pages/SharingPage.tsx';
import { SignupPage } from './pages/SignupPage.tsx';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/" element={<Navigate to="/calendar" replace />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/list" element={<ScheduleListPage />} />
          <Route path="/sharing" element={<SharingPage />} />
          <Route path="/schedules/new" element={<ScheduleFormPage />} />
          <Route path="/schedules/:scheduleId" element={<ScheduleDetailPage />} />
          <Route path="/schedules/:scheduleId/edit" element={<ScheduleFormPage />} />
          <Route path="/categories" element={<CategoryPage />} />
          <Route path="/account" element={<AccountPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/calendar" replace />} />
    </Routes>
  );
}
