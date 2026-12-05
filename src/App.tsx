import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, isStaff } from './auth';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Cases } from './pages/Cases';
import { CaseDetail } from './pages/CaseDetail';
import { Patients } from './pages/Patients';
import { Concierge } from './pages/Concierge';
import { Billing } from './pages/Billing';
import { Hospitals } from './pages/Hospitals';
import { Team } from './pages/Team';
import { Tasks } from './pages/Tasks';
import { HospitalReferrals } from './pages/HospitalReferrals';
import { PatientHome } from './pages/PatientHome';
import { Referrals } from './pages/Referrals';

export function App() {
  const { user, loading } = useAuth();
  if (loading) return <div className="empty">Loading…</div>;
  if (!user)
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<Layout />}>
        {isStaff(user) && (
          <>
            <Route index element={<Dashboard />} />
            <Route path="cases" element={<Cases />} />
            <Route path="patients" element={<Patients />} />
            <Route path="concierge" element={<Concierge />} />
            <Route path="tasks" element={<Tasks />} />
            <Route path="billing" element={<Billing />} />
            <Route path="hospitals" element={<Hospitals />} />
            <Route path="referrals" element={<Referrals />} />
            <Route path="team" element={<Team />} />
          </>
        )}
        {user.role === 'HOSPITAL_USER' && (
          <>
            <Route index element={<HospitalReferrals />} />
            <Route path="settlements" element={<Billing />} />
          </>
        )}
        {user.role === 'PATIENT' && (
          <>
            <Route index element={<PatientHome />} />
            <Route path="concierge" element={<Concierge />} />
            <Route path="billing" element={<Billing />} />
          </>
        )}
        <Route path="cases/:id" element={<CaseDetail />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
