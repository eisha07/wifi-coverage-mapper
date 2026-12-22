import { Link, Route, Routes } from 'react-router';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { AsyncState } from './components/ui.jsx';
import HomePage from './pages/HomePage.jsx';
import ReportFormPage from './pages/ReportFormPage.jsx';
import ReportDetailPage from './pages/ReportDetailPage.jsx';
import SummaryPage from './pages/SummaryPage.jsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';

function NotFound() {
  return (
    <div className="container section">
      <AsyncState empty emptyTitle="Page not found" emptyText="That page doesn't exist."
        emptyAction={<Link className="btn btn-primary btn-small" to="/">Go to the map</Link>} />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="summary" element={<SummaryPage />} />
        <Route path="reports/:id" element={<ReportDetailPage />} />
        <Route path="report/new" element={<ProtectedRoute><ReportFormPage key="new" /></ProtectedRoute>} />
        <Route path="report/:id/edit" element={<ProtectedRoute><ReportFormPage key="edit" /></ProtectedRoute>} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
