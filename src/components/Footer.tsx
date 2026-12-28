import { Link } from 'react-router-dom';
import { BrandLogo } from '@/src/components/BrandLogo';

export function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200 mt-20">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="md:col-span-2">
            <BrandLogo />
            <p className="mt-3 text-sm text-slate-600 max-w-sm leading-relaxed">
              Everything campus needs. One marketplace. Built for verified college students to buy, sell, rent, and exchange essentials safely on campus.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Marketplace</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link to="/marketplace" className="hover:text-[#14532D] transition-colors">
                  Browse all items
                </Link>
              </li>
              <li>
                <Link to="/marketplace?type=rent" className="hover:text-[#14532D] transition-colors">
                  Rentals
                </Link>
              </li>
              <li>
                <Link to="/marketplace?type=exchange" className="hover:text-[#14532D] transition-colors">
                  Student exchanges
                </Link>
              </li>
              <li>
                <Link to="/sell" className="hover:text-[#14532D] transition-colors">
                  Post a listing
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">CampusKart</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link to="/info/about" className="hover:text-[#14532D] transition-colors">
                  About
                </Link>
              </li>
              <li>
                <Link to="/info/contact" className="hover:text-[#14532D] transition-colors">
                  Contact
                </Link>
              </li>
              <li>
                <Link to="/info/privacy" className="hover:text-[#14532D] transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/info/terms" className="hover:text-[#14532D] transition-colors">
                  Terms of Use
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} CampusKart. Verified student marketplace.</p>
          <p>Prices shown in Indian Rupees (INR).</p>
        </div>
      </div>
    </footer>
  );
}
