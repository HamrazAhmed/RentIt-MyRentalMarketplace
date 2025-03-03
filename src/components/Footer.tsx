import { Link } from 'react-router-dom';
import { CATEGORIES } from '../../shared/categories';

export function Footer() {
  return (
    <footer className="border-t border-stone-200 bg-white mt-20">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 md:grid-cols-5">
          <div className="space-y-3 sm:col-span-2 md:col-span-1">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF385C] text-white shrink-0">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M12 3L4 7V13C4 18.2 7.5 21.8 12 23C16.5 21.8 20 18.2 20 13V7L12 3Z"
                    fill="currentColor"
                  />
                </svg>
              </span>
              <span className="font-bold text-lg tracking-tight text-stone-900">
                MyRental Marketplace
              </span>
            </Link>
            <p className="text-sm text-stone-600 leading-relaxed">
              Verified peer-to-peer rentals across Pakistan — from DHA residences and luxury SUVs
              to bridal couture, cinema equipment, and Arabian Sea charters.
            </p>
            <p className="text-xs text-stone-500">
              JazzCash · Easypaisa · Visa / Mastercard · IBFT Escrow
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900">
              Categories
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-stone-600">
              {CATEGORIES.slice(0, 4).map((cat) => (
                <li key={cat.slug}>
                  <Link to={`/category/${cat.slug}`} className="hover:text-stone-900">
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900">
              Specialty Rentals
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-stone-600">
              {CATEGORIES.slice(4).map((cat) => (
                <li key={cat.slug}>
                  <Link to={`/category/${cat.slug}`} className="hover:text-stone-900">
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900">
              Trust & Hosting
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-stone-600">
              <li>
                <Link to="/create-listing" className="hover:text-stone-900">
                  Become a Host
                </Link>
              </li>
              <li>
                <Link to="/subscription" className="hover:text-stone-900">
                  Free vs Premium Plans
                </Link>
              </li>
              <li>
                <Link to="/verification" className="hover:text-stone-900">
                  Identity Verification
                </Link>
              </li>
              <li>
                <Link to="/safety-guidelines" className="hover:text-stone-900">
                  Safety Guidelines
                </Link>
              </li>
              <li>
                <Link to="/disputes" className="hover:text-stone-900">
                  Dispute Resolution Center
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900">
              Legal & Support
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-stone-600">
              <li>
                <Link to="/terms" className="hover:text-stone-900">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-stone-900">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/refund-policy" className="hover:text-stone-900">
                  Refund & Cancellation Policy
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-stone-900">
                  Contact & Support
                </Link>
              </li>
              <li>
                <Link to="/help" className="hover:text-stone-900">
                  Help Center & FAQs
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-stone-100 pt-6 text-xs text-stone-500">
          <p>© {new Date().getFullYear()} MyRental Marketplace Pakistan. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <Link to="/terms" className="hover:text-stone-900">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-stone-900">
              Privacy
            </Link>
            <Link to="/refund-policy" className="hover:text-stone-900">
              Refund Policy
            </Link>
            <Link to="/emergency-contacts" className="hover:text-stone-900">
              Emergency Contacts
            </Link>
            <Link to="/contact" className="hover:text-stone-900">
              Support 24/7
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
