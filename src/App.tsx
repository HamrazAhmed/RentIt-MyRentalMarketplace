import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { I18nProvider } from './context/I18nContext';
import { ToastProvider } from './context/ToastContext';
import { AdBanner } from './components/AdBanner';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomePage } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { CategoryPage } from './pages/CategoryPage';
import { ListingDetailPage } from './pages/ListingDetailPage';
import { BookingPage } from './pages/BookingPage';
import { PaymentPage } from './pages/PaymentPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { CreateListingPage } from './pages/CreateListingPage';
import { MyListingsPage } from './pages/MyListingsPage';
import { MessagesPage } from './pages/MessagesPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { VerificationPage } from './pages/VerificationPage';
import { SubscriptionPage } from './pages/SubscriptionPage';
import { EmergencyContactsPage } from './pages/EmergencyContactsPage';
import { DisputesPage } from './pages/DisputesPage';
import { HelpPage, SafetyGuidelinesPage, SettingsPage } from './pages/InfoPages';
import {
  ContactSupportPage,
  PrivacyPolicyPage,
  RefundPolicyPage,
  TermsOfServicePage,
} from './pages/LegalPages';

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <div className="min-h-screen flex flex-col bg-[#FAFAF9] text-[#111827] overflow-x-clip">
              <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-lg focus:bg-stone-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
              >
                Skip to main content
              </a>
              <AdBanner />
              <Header />
              <main id="main-content" className="flex-1" tabIndex={-1}>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/search" element={<SearchPage />} />
                  <Route path="/category/:slug" element={<CategoryPage />} />
                  <Route path="/listing/:id" element={<ListingDetailPage />} />
                  <Route path="/booking/:listingId" element={<BookingPage />} />
                  <Route path="/payment/:bookingId" element={<PaymentPage />} />
                  <Route path="/my-bookings" element={<MyBookingsPage />} />
                  <Route path="/create-listing" element={<CreateListingPage />} />
                  <Route path="/my-listings" element={<MyListingsPage />} />
                  <Route path="/messages" element={<MessagesPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/admin" element={<DashboardPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/verification" element={<VerificationPage />} />
                  <Route path="/subscription" element={<SubscriptionPage />} />
                  <Route path="/emergency-contacts" element={<EmergencyContactsPage />} />
                  <Route path="/disputes" element={<DisputesPage />} />
                  <Route path="/safety-guidelines" element={<SafetyGuidelinesPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/help" element={<HelpPage />} />
                  <Route path="/terms" element={<TermsOfServicePage />} />
                  <Route path="/privacy" element={<PrivacyPolicyPage />} />
                  <Route path="/refund-policy" element={<RefundPolicyPage />} />
                  <Route path="/contact" element={<ContactSupportPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </main>
              <Footer />
            </div>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
