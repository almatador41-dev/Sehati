import { Calendar, FileHeart, Home, MapPin } from 'lucide-react';
import type { Language, TabId } from '../types/sehati';
import { t } from '../data/i18n';

interface TopNavProps {
  lang: Language;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onQuickBook: () => void;
}

export function TopNav({ lang, activeTab, onSelectTab, onQuickBook }: TopNavProps) {
  const dict = t(lang);

  const navItems: { id: TabId; label: string; icon: typeof Home }[] = [
    { id: 'home', label: dict.nav.home, icon: Home },
    { id: 'appointments', label: dict.nav.appointments, icon: Calendar },
    { id: 'pharmacies', label: dict.nav.pharmacies, icon: MapPin },
    { id: 'records', label: dict.nav.records, icon: FileHeart },
  ];

  return (
    <>
      {/* Desktop & Tablet Top Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#FFFFFF]/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="min-h-[44px] whitespace-nowrap shrink-0 text-xl font-bold tracking-tight text-[#0F766E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] dark:text-[#14B8A6]"
          >
            {dict.brand}
          </button>

          {/* Zone 2: 4 Single-line Text Navigation Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-semibold"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative min-h-[44px] whitespace-nowrap shrink-0 px-1 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] ${
                    isActive
                      ? 'text-[#0F766E] dark:text-[#14B8A6]'
                      : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#0F766E] dark:bg-[#14B8A6]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onQuickBook}
              className="min-h-[42px] whitespace-nowrap shrink-0 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#0D655E] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
            >
              {dict.actions.bookVisit}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar (Natural Thumb Zone, 64px height) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/90 bg-[#FFFFFF]/95 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-slate-950/95"
      >
        <div className="grid h-16 grid-cols-4 items-center px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#0F766E] ${
                  isActive
                    ? 'text-[#0F766E] dark:text-[#14B8A6]'
                    : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.25 : 1.75} />
                <span className="mt-1 whitespace-nowrap text-[11px] font-semibold tracking-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
