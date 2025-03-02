import React, { createContext, useContext, useEffect, useState } from 'react';

export type Language = 'en' | 'ur';

const DICTIONARY: Record<Language, Record<string, string>> = {
  en: {
    brand: 'MyRental',
    tagline: 'Marketplace',
    navExplore: 'Explore',
    navCategories: 'Categories',
    navHost: 'Become a Host',
    navLogin: 'Log in',
    navSignup: 'Sign up',
    navDashboard: 'Dashboard',
    navMyListings: 'My Listings',
    navMyBookings: 'My Bookings',
    navMessages: 'Messages',
    navProfile: 'Profile',
    navEmergency: 'Emergency Contacts',
    navDisputes: 'Dispute Center',
    navSubscription: 'Membership',
    navVerification: 'Verification',
    navSettings: 'Settings',
    navHelp: 'Help & Support',
    navLogout: 'Log out',
    heroTitle1: 'Rent Anything,',
    heroTitle2: 'Anywhere in Pakistan',
    heroSubtitle:
      'Verified residences, luxury vehicles, bridal couture, cinema rigs, yachts, and specialist crews across 8 curated categories.',
    searchWhere: 'Where',
    searchWherePlaceholder: 'Lahore, Islamabad, Karachi...',
    searchCategory: 'Category',
    searchAllCategories: 'All 8 Categories',
    searchCheckIn: 'Start date',
    searchCheckOut: 'End date',
    searchButton: 'Search',
    exploreCategories: 'Explore by Category',
    featuredListings: 'Featured Listings',
    seeAll: 'See all listings',
    howItWorks: 'How MyRental Works',
    plansTitle: 'Free & Premium Membership',
    switchLangLabel: 'اردو',
  },
  ur: {
    brand: 'مائی رینٹل',
    tagline: 'مارکیٹ پلیس',
    navExplore: 'تلاش کریں',
    navCategories: 'اقسام',
    navHost: 'میزبان بنیں',
    navLogin: 'لاگ ان',
    navSignup: 'سائن اپ',
    navDashboard: 'ڈیش بورڈ',
    navMyListings: 'میری فہرستیں',
    navMyBookings: 'میری بکنگز',
    navMessages: 'پیغامات',
    navProfile: 'پروفائل',
    navEmergency: 'ایمرجنسی رابطے',
    navDisputes: 'تنازعات کا حل',
    navSubscription: 'ممبرشپ',
    navVerification: 'تصدیق',
    navSettings: 'سیٹنگز',
    navHelp: 'مدد اور معاونت',
    navLogout: 'لاگ آؤٹ',
    heroTitle1: 'کچھ بھی کرایہ پر لیں،',
    heroTitle2: 'پاکستان میں کہیں بھی',
    heroSubtitle:
      '8 مصدقہ اقسام میں رہائش گاہیں، گاڑیاں، دلہن ملبوسات، سنیما آلات، یاٹ اور ماہرین کا عملہ۔',
    searchWhere: 'شہر یا علاقہ',
    searchWherePlaceholder: 'لاہور، اسلام آباد، کراچی...',
    searchCategory: 'قسم',
    searchAllCategories: 'تمام 8 اقسام',
    searchCheckIn: 'آغاز تاریخ',
    searchCheckOut: 'اختتام تاریخ',
    searchButton: 'تلاش کریں',
    exploreCategories: 'اقسام کے مطابق تلاش کریں',
    featuredListings: 'نمایاں فہرستیں',
    seeAll: 'تمام فہرستیں دیکھیں',
    howItWorks: 'مائی رینٹل کیسے کام کرتا ہے',
    plansTitle: 'مفت اور پریمیم ممبرشپ',
    switchLangLabel: 'English',
  },
};

interface I18nContextValue {
  lang: Language;
  isRtl: boolean;
  toggleLang: () => void;
  setLang: (lang: Language) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Language>('en');

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  }, [lang]);

  const toggleLang = () => setLang((prev) => (prev === 'en' ? 'ur' : 'en'));
  const t = (key: string) => DICTIONARY[lang][key] ?? DICTIONARY.en[key] ?? key;

  return (
    <I18nContext.Provider value={{ lang, isRtl: lang === 'ur', toggleLang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
