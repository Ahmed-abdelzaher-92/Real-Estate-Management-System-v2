import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PublicLayout } from './layouts/PublicLayout';
import { DashboardLayout } from './layouts/DashboardLayout';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { Loading } from './components/ui/Display';
import { healthApi } from './services';
import { useAsync } from './hooks/useAsync';
import { Register } from './pages/public/Auth';

// Pages are code-split per role so a customer never downloads the admin bundle.
const Home = lazy(() => import('./pages/public/Home'));
const Search = lazy(() => import('./pages/public/Search'));
const PropertyDetails = lazy(() => import('./pages/public/PropertyDetails'));
const AuthLogin = lazy(() => import('./pages/public/Auth').then((m) => ({ default: m.Login })));
const MyRequests = lazy(() => import('./pages/client/MyRequests'));
const MyInstallments = lazy(() => import('./pages/client/MyInstallments'));
const Favorites = lazy(() => import('./pages/client/Favorites'));
const Profile = lazy(() => import('./pages/client/Profile'));
const AgentDashboard = lazy(() => import('./pages/agent/Dashboard'));
const ManageProperties = lazy(() => import('./pages/agent/Properties'));
const PropertyForm = lazy(() => import('./pages/agent/PropertyForm'));
const AgentRequests = lazy(() => import('./pages/agent/Requests'));
const AgentInquiries = lazy(() => import('./pages/agent/Inquiries'));
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminTransactions = lazy(() => import('./pages/admin/Transactions'));
const TransactionDetail = lazy(() => import('./pages/admin/TransactionDetail'));
const AdminReports = lazy(() => import('./pages/admin/Reports'));
const AdminUsers = lazy(() => import('./pages/admin/Users'));
const ActivityLogs = lazy(() => import('./pages/admin/Activity'));
const AdminPayments = lazy(() => import('./pages/admin/Payments'));
const AdminReviews = lazy(() => import('./pages/admin/Reviews'));
const StaffClients = lazy(() => import('./pages/staff/Clients'));
const ContractPage = lazy(() => import('./pages/shared/Contract'));

const Visits = lazy(() => import('./pages/shared/Visits'));
const Notifications = lazy(() => import('./pages/shared/Notifications'));
const Receipt = lazy(() => import('./pages/shared/Receipt'));

function LoginPage() {
  const health = useAsync(() => healthApi.get().catch(() => null), []);
  return <AuthLogin demo={health.data?.driver === 'sqlite-demo'} />;
}

export default function App() {
  return (
    <Suspense fallback={<Loading height={400} />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/search" element={<Search />} />
          <Route path="/properties/:id" element={<PropertyDetails />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<Register />} />
          <Route element={<ProtectedRoute roles={['client']} />}>
            <Route path="/requests" element={<MyRequests />} />
            <Route path="/payments" element={<MyInstallments />} />
            <Route path="/visits" element={<Visits role="client" />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/receipts/:id" element={<Receipt />} />
            <Route path="/favorites" element={<Favorites />} />
            <Route path="/profile" element={<Profile />} />
          </Route>
          <Route element={<ProtectedRoute roles={['client', 'agent', 'admin']} />}>
            <Route path="/contract/:transactionId" element={<ContractPage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute roles={['agent']} />}>
          <Route path="/agent" element={<DashboardLayout kind="agent" />}>
            <Route index element={<AgentDashboard />} />
            <Route path="properties" element={<ManageProperties />} />
            <Route path="listings" element={<Navigate to="/agent/properties" replace />} />
            <Route path="new" element={<PropertyForm />} />
            <Route path="edit/:id" element={<PropertyForm edit />} />
            <Route path="requests" element={<AgentRequests />} />
            <Route path="inquiries" element={<AgentInquiries />} />
            <Route path="clients" element={<StaffClients />} />
            <Route path="contract/:transactionId" element={<ContractPage />} />
            <Route path="visits" element={<Visits role="agent" />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="receipts/:id" element={<Receipt />} />
            <Route path="profile" element={<Profile />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute roles={['admin']} />}>
          <Route path="/admin" element={<DashboardLayout kind="admin" />}>
            <Route index element={<AdminDashboard />} />
            <Route path="transactions" element={<AdminTransactions />} />
            <Route path="transactions/:id" element={<TransactionDetail />} />
            <Route path="reports" element={<AdminReports />} />
            <Route path="reviews" element={<AdminReviews />} />
            <Route path="clients" element={<StaffClients />} />
            <Route path="contract/:transactionId" element={<ContractPage />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="activity" element={<ActivityLogs />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="visits" element={<Visits role="admin" />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="receipts/:id" element={<Receipt />} />
            <Route path="profile" element={<Profile />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
