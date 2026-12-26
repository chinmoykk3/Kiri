import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from './features/auth/AuthContext.jsx';
import { CartProvider } from './features/checkout/CartContext.jsx';
import { Layout } from './components/Layout.jsx';
import { MarketplacePage } from './features/marketplace/MarketplacePage.jsx';
import { StorefrontPage } from './features/marketplace/StorefrontPage.jsx';
import { CartPage } from './features/checkout/CartPage.jsx';
import { OrdersPage } from './features/checkout/OrdersPage.jsx';
import { OrderStatusPage } from './features/checkout/OrderStatusPage.jsx';
import { LoginPage } from './features/auth/LoginPage.jsx';
import { RegisterPage } from './features/auth/RegisterPage.jsx';
import { VerifyEmailPage } from './features/auth/VerifyEmailPage.jsx';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage.jsx';
import { VendorDashboardPage } from './features/vendor/VendorDashboardPage.jsx';
import { VendorBillingPage } from './features/vendor/VendorBillingPage.jsx';
import { AdminDashboardPage } from './features/admin/AdminDashboardPage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<MarketplacePage />} />
            <Route path="/s/:slug" element={<StorefrontPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/orders/:id" element={<OrderStatusPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/vendor" element={<VendorDashboardPage />} />
            <Route path="/vendor/billing" element={<VendorBillingPage />} />
            <Route path="/admin" element={<AdminDashboardPage />} />
          </Routes>
        </Layout>
      </CartProvider>
    </AuthProvider>
  );
}
