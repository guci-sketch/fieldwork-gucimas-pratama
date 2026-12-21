import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { TechnicianGpsGate } from "@/app/providers/TechnicianGpsGate";
import { AuthProvider, useAuth } from "@/app/providers/AuthContext";

const AdminDashboard = lazy(() =>
    import("@/widgets/admin/AdminDashboard").then(m => ({ default: m.AdminDashboard }))
);
const ExecutorHome = lazy(() =>
    import("@/widgets/executor/ExecutorHome").then(m => ({ default: m.ExecutorHome }))
);
const LoginForm = lazy(() =>
    import("@/widgets/auth/LoginForm").then(m => ({ default: m.LoginPage }))
);
const ResetPasswordPage = lazy(() =>
    import("@/pages/auth/ResetPasswordPage").then(m => ({ default: m.ResetPasswordPage }))
);
const SignupPage = lazy(() =>
    import("@/pages/auth/SignupPage").then(m => ({ default: m.SignupPage }))
);

const PageLoader = () => (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-primary)]">
        <span className="w-8 h-8 border-2 border-[var(--border-subtle)] border-t-[var(--accent)] rounded-full animate-spin" />
    </div>
);

const Shell = () => {
    const { user, status, logout } = useAuth();

    if (status === 'checking') {
        return <PageLoader />;
    }

    if (status === 'unauthenticated' || !user) {
        return <Navigate to="/login" replace />;
    }

    if (user.role === 'TEKNISI_LAPANGAN') {
        return <TechnicianGpsGate key={`${user.companyId}:${user.uid}`} onLogout={logout}><ExecutorHome /></TechnicianGpsGate>;
    }
    if (user.role === 'ADMIN') return <AdminDashboard />;
    return (
        <main className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-primary)] text-[var(--text-primary)]">
            <section className="max-w-sm space-y-4" role="alert">
                <h1 className="text-xl font-semibold">Akses tidak tersedia</h1>
                <p>Fieldwork hanya mendukung Admin Operasional dan Teknisi Lapangan. Gunakan aplikasi ERP untuk peran lainnya.</p>
                <button className="rounded-lg px-4 py-2 bg-[#1A5C38] text-white" onClick={() => void logout().catch(() => undefined)}>Keluar akun</button>
            </section>
        </main>
    );
};

const AuthRoute = ({ component: Component }: { component: React.ComponentType }) => {
    const { user, status } = useAuth();
    if (status === 'checking') {
        return <PageLoader />;
    }
    if (status === 'authenticated' && user) {
        return <Navigate to="/" replace />;
    }
    return <Component />;
};

export function App() {
    return (
        <MotionConfig reducedMotion="user">
            <BrowserRouter>
                <AuthProvider>
                    <Suspense fallback={<PageLoader />}>
                        <Routes>
                            <Route path="/reset-password" element={<ResetPasswordPage />} />
                            <Route path="/login" element={<AuthRoute component={LoginForm} />} />
                            <Route path="/signup" element={<AuthRoute component={SignupPage} />} />
                            <Route path="/*" element={<Shell />} />
                        </Routes>
                    </Suspense>
                </AuthProvider>
            </BrowserRouter>
        </MotionConfig>
    );
}

export default App;
