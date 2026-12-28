import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { Footer } from '@/src/components/Footer';
import { Navbar } from '@/src/components/Navbar';
import { ProtectedRoute, ToastBanner } from '@/src/components/ProtectedRoute';
import { AppProvider } from '@/src/context/AppContext';
import { AdminDashboardPage } from '@/src/pages/AdminDashboardPage';
import { AuthPage } from '@/src/pages/AuthPage';
import { DashboardPage } from '@/src/pages/DashboardPage';
import { HomePage } from '@/src/pages/HomePage';
import { InfoPage } from '@/src/pages/InfoPage';
import { MarketplacePage } from '@/src/pages/MarketplacePage';
import { ProductDetailPage } from '@/src/pages/ProductDetailPage';
import { SellerProfilePage } from '@/src/pages/SellerProfilePage';
import { SellPage } from '@/src/pages/SellPage';

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <HashRouter>
          <div className="min-h-screen flex flex-col bg-[#F8FAF9]">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/marketplace" element={<MarketplacePage />} />
                <Route path="/listing/:id" element={<ProductDetailPage />} />
                <Route path="/seller/:uid" element={<SellerProfilePage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/info/:page" element={<InfoPage />} />
                <Route
                  path="/sell"
                  element={
                    <ProtectedRoute>
                      <SellPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/sell/:id"
                  element={
                    <ProtectedRoute>
                      <SellPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute requireAdmin>
                      <AdminDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
            <Footer />
            <ToastBanner />
          </div>
        </HashRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
