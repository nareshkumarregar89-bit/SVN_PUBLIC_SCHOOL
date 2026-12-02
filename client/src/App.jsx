import { useEffect, useState } from 'react';
import { Menu, MessageCircle, X } from 'lucide-react';
import { api } from './api';
import HomePortal from './components/HomePortal';
import AdmissionModule from './components/AdmissionModule';
import StudentsModule from './components/StudentsModule';
import FeesModule from './components/FeesModule';
import AttendanceModule from './components/AttendanceModule';
import HolidaysModule from './components/HolidaysModule';
import ResultsModule from './components/ResultsModule';
import NoticesAdminModule from './components/NoticesAdminModule';
import SettingsModule from './components/SettingsModule';
import WhatsAppFeedModal from './components/WhatsAppFeedModal';

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'admission', label: 'Admission' },
  { id: 'students', label: 'Students' },
  { id: 'fees', label: 'Fees' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'holidays', label: 'Holidays' },
  { id: 'results', label: 'Results' },
  { id: 'notices', label: 'Notices' },
  { id: 'settings', label: 'UPI & WA' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [schoolName, setSchoolName] = useState('SVN Public School');
  const [overview, setOverview] = useState(null);
  const [notices, setNotices] = useState([]);
  const [waLogs, setWaLogs] = useState([]);
  const [whatsappMode, setWhatsappMode] = useState('simulator');
  const [feedOpen, setFeedOpen] = useState(false);

  const refreshGlobalData = async () => {
    try {
      const [ov, nts, logs, health] = await Promise.all([
        api.overview(),
        api.getNotices(),
        api.getWhatsappLogs(),
        api.health(),
      ]);
      setOverview(ov);
      setNotices(nts);
      setWaLogs(logs);
      setWhatsappMode(health.whatsappMode);
      if (health.school) setSchoolName(health.school);
    } catch {
      // Initial silent catch; module views handle specific errors
    }
  };

  useEffect(() => {
    refreshGlobalData();
  }, []);

  const handleNavigate = (tabId) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="notebook-bg min-h-dvh flex flex-col">
      {/* Top School Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Brand Crest */}
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate('home');
            }}
            className="flex items-center gap-2.5 rounded-xl focus-visible:outline-blue-700"
          >
            <img
              src="/logo.jpeg"
              alt="SVN Public School Suras Logo"
              className="h-11 w-11 shrink-0 rounded-full border border-slate-200 bg-white object-contain p-0.5 shadow-xs"
            />
            <div>
              <span className="block font-display text-base font-extrabold leading-tight text-slate-900">
                {schoolName}
              </span>
              <span className="block text-[11px] font-medium text-slate-500">Suras • svnpublic.school</span>
            </div>
          </a>

          {/* Primary Navigation */}
          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleNavigate(item.id)}
                  className={`min-h-10 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition xl:px-3 xl:text-sm ${
                    active
                      ? 'bg-blue-50 text-blue-700 underline decoration-blue-700 decoration-2 underline-offset-4'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                refreshGlobalData();
                setFeedOpen(true);
              }}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span className="hidden sm:inline">WhatsApp Live</span>
              <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[11px] text-white">
                {overview?.whatsappCount ?? waLogs.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-menu"
              aria-label="Toggle navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-menu"
            aria-label="Mobile Primary"
            className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden"
          >
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => handleNavigate(item.id)}
                      className={`flex min-h-11 w-full items-center rounded-xl px-4 text-left text-sm font-semibold ${
                        active ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {activeTab === 'home' && (
          <HomePortal
            overview={overview}
            notices={notices}
            onNavigate={handleNavigate}
            onOpenWhatsAppFeed={() => {
              refreshGlobalData();
              setFeedOpen(true);
            }}
          />
        )}
        {activeTab === 'admission' && <AdmissionModule onDataChanged={refreshGlobalData} />}
        {activeTab === 'students' && (
          <StudentsModule
            onDataChanged={refreshGlobalData}
            onNavigateFees={() => handleNavigate('fees')}
          />
        )}
        {activeTab === 'fees' && (
          <FeesModule
            onDataChanged={refreshGlobalData}
            onOpenSettings={() => handleNavigate('settings')}
          />
        )}
        {activeTab === 'attendance' && (
          <AttendanceModule
            onDataChanged={refreshGlobalData}
            onOpenHolidays={() => handleNavigate('holidays')}
          />
        )}
        {activeTab === 'holidays' && <HolidaysModule onDataChanged={refreshGlobalData} />}
        {activeTab === 'results' && <ResultsModule />}
        {activeTab === 'notices' && (
          <NoticesAdminModule notices={notices} onDataChanged={refreshGlobalData} />
        )}
        {activeTab === 'settings' && <SettingsModule onDataChanged={refreshGlobalData} />}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white/90 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-6xl px-4">
          <p className="font-semibold text-slate-700">
            SVN Public School — Automated School Website & Smart Office Portal
          </p>
          <p className="mt-1">
            Admission Confirmations • UPI Fee Reminders & PDF Receipts • 10 AM Absent Alerts • Report Cards • Notice Broadcasts
          </p>
        </div>
      </footer>

      <WhatsAppFeedModal
        open={feedOpen}
        onClose={() => setFeedOpen(false)}
        logs={waLogs}
        whatsappMode={whatsappMode}
      />
    </div>
  );
}
