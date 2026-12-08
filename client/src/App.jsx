import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Bus,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  ClipboardList,
  Download,
  GraduationCap,
  Home,
  IndianRupee,
  Languages,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  RefreshCw,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { api } from './api';
import { t } from './i18n';
import {
  applyAppUpdate,
  enablePushNotifications,
  initPwa,
  isIosSafari,
  promptInstallApp,
  syncPushSubscriptionRoleIfGranted,
} from './pwa';
import HomePortal from './components/HomePortal';
import AdmissionModule from './components/AdmissionModule';
import StudentsModule from './components/StudentsModule';
import FeesModule from './components/FeesModule';
import AttendanceModule from './components/AttendanceModule';
import HolidaysModule from './components/HolidaysModule';
import NoticesAdminModule from './components/NoticesAdminModule';
import SettingsModule from './components/SettingsModule';
import AdminCrmModule from './components/AdminCrmModule';
import ParentPortalModule from './components/ParentPortalModule';
import HomeworkTimetableModule from './components/HomeworkTimetableModule';
import LeavesModule from './components/LeavesModule';
import TransportModule from './components/TransportModule';
import LoginModal from './components/LoginModal';
import WhatsAppFeedModal from './components/WhatsAppFeedModal';

function getStaffSections(role, permissions, lang) {
  if (role === 'admin') {
    return [
      {
        heading: 'Overview',
        items: [
          { id: 'home', label: t(lang, 'dashboard'), icon: LayoutDashboard },
          { id: 'crm', label: t(lang, 'crm'), icon: Shield },
        ],
      },
      {
        heading: 'Academics & Daily',
        items: [
          { id: 'attendance', label: t(lang, 'attendance'), icon: CalendarCheck },
          { id: 'homework', label: t(lang, 'homework'), icon: BookOpen },
          { id: 'leaves', label: t(lang, 'leaves'), icon: CalendarOff },
        ],
      },
      {
        heading: 'Office & Finance',
        items: [
          { id: 'admission', label: t(lang, 'admission'), icon: ClipboardList },
          { id: 'students', label: t(lang, 'students'), icon: Users },
          { id: 'fees', label: t(lang, 'fees'), icon: IndianRupee },
        ],
      },
      {
        heading: 'Campus & Settings',
        items: [
          { id: 'transport', label: t(lang, 'transport'), icon: Bus },
          { id: 'holidays', label: t(lang, 'holidays'), icon: CalendarDays },
          { id: 'notices', label: t(lang, 'notices'), icon: Megaphone },
          { id: 'settings', label: t(lang, 'settings'), icon: Settings },
        ],
      },
    ];
  }

  // Teacher scoped sections
  const overviewItems = [{ id: 'home', label: t(lang, 'home'), icon: LayoutDashboard }];
  const academicItems = [{ id: 'attendance', label: t(lang, 'attendance'), icon: CalendarCheck }];
  if (permissions?.manageHomework || permissions?.manageTimetable) {
    academicItems.push({ id: 'homework', label: t(lang, 'homework'), icon: BookOpen });
  }
  if (permissions?.reviewLeaves) {
    academicItems.push({ id: 'leaves', label: t(lang, 'leaves'), icon: CalendarOff });
  }

  const officeItems = [];
  if (permissions?.viewStudents) officeItems.push({ id: 'students', label: t(lang, 'students'), icon: Users });
  if (permissions?.viewFees) officeItems.push({ id: 'fees', label: t(lang, 'fees'), icon: IndianRupee });
  if (permissions?.viewAdmissions) officeItems.push({ id: 'admission', label: t(lang, 'admission'), icon: ClipboardList });

  const campusItems = [];
  if (permissions?.viewTransport) campusItems.push({ id: 'transport', label: t(lang, 'transport'), icon: Bus });
  if (permissions?.viewHolidays) campusItems.push({ id: 'holidays', label: t(lang, 'holidays'), icon: CalendarDays });
  if (permissions?.viewNotices) campusItems.push({ id: 'notices', label: t(lang, 'notices'), icon: Megaphone });

  return [
    { heading: 'Overview', items: overviewItems },
    { heading: 'Academics', items: academicItems },
    ...(officeItems.length > 0 ? [{ heading: 'Students & Office', items: officeItems }] : []),
    ...(campusItems.length > 0 ? [{ heading: 'Campus', items: campusItems }] : []),
  ];
}

function getTopNavItems(role, permissions, publicConfig, lang) {
  if (role === 'parent') {
    const items = [
      { id: 'parent-portal', label: t(lang, 'myChild') },
      { id: 'home', label: t(lang, 'home') },
    ];
    if (publicConfig?.admissionsOpen) items.push({ id: 'admission', label: t(lang, 'admission') });
    if (permissions?.showHolidays) items.push({ id: 'holidays', label: t(lang, 'holidays') });
    return items;
  }

  // Guest / Public website
  const items = [{ id: 'home', label: t(lang, 'home') }];
  if (publicConfig?.admissionsOpen) items.push({ id: 'admission', label: t(lang, 'admission') });
  if (publicConfig?.showHolidaysPublic) items.push({ id: 'holidays', label: t(lang, 'holidays') });
  if (publicConfig?.showNoticesPublic) items.push({ id: 'notices', label: t(lang, 'notices') });
  return items;
}

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [parentSection, setParentSection] = useState('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lang, setLang] = useState('en');

  // CRM Auth state
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState('guest');
  const [user, setUser] = useState(null);
  const [childrenList, setChildrenList] = useState([]);
  const [permissions, setPermissions] = useState({});
  const [publicConfig, setPublicConfig] = useState({
    schoolName: 'SVN Public School',
    campusAddress: 'Suras • svnpublic.school',
    admissionsOpen: true,
    showPublicResultLookup: false,
    showHolidaysPublic: true,
    showNoticesPublic: true,
  });
  const [publicPortalData, setPublicPortalData] = useState({});

  const [overview, setOverview] = useState(null);
  const [notices, setNotices] = useState([]);
  const [waLogs, setWaLogs] = useState([]);
  const [whatsappMode, setWhatsappMode] = useState('simulator');
  const [waWebConnected, setWaWebConnected] = useState(false);
  const [waWebPhone, setWaWebPhone] = useState('');
  const [feedOpen, setFeedOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginInitialRole, setLoginInitialRole] = useState('admin');

  const isStaff = role === 'admin' || role === 'teacher';

  const staffSections = useMemo(
    () => (isStaff ? getStaffSections(role, permissions, lang) : []),
    [isStaff, role, permissions, lang]
  );

  const navItems = useMemo(() => {
    if (isStaff) {
      return staffSections.flatMap((s) => s.items);
    }
    return getTopNavItems(role, permissions, publicConfig, lang);
  }, [isStaff, staffSections, role, permissions, publicConfig, lang]);

  const refreshGlobalData = async () => {
    try {
      const me = await api.getMe();
      const nextRole = me.authenticated ? me.role : 'guest';
      setRole(nextRole);
      setUser(me.user || null);
      setChildrenList(me.children || []);
      setPermissions(me.permissions || {});
      if (me.publicConfig) setPublicConfig(me.publicConfig);

      const canViewWa = nextRole === 'admin' || (nextRole === 'teacher' && me.permissions?.viewWhatsappLogs);
      const [ov, nts, logs, health, pubData] = await Promise.all([
        api.overview().catch(() => null),
        api.getNotices().catch(() => []),
        canViewWa ? api.getWhatsappLogs().catch(() => []) : Promise.resolve([]),
        api.health().catch(() => ({ whatsappMode: 'simulator' })),
        api.getPublicPortal().catch(() => ({})),
      ]);
      setOverview(ov);
      setNotices(nts);
      setWaLogs(logs);
      setWhatsappMode(health.whatsappMode || 'simulator');
      setWaWebConnected(Boolean(health.waWebConnected));
      setWaWebPhone(health.waWebPhone || '');
      setPublicPortalData(pubData || {});
      void syncPushSubscriptionRoleIfGranted();
    } catch {
      // Keep safe guest defaults if backend is temporarily unreachable
    } finally {
      setAuthReady(true);
    }
  };

  const [pwaUpdateAvailable, setPwaUpdateAvailable] = useState(false);
  const [pwaInstallAvailable, setPwaInstallAvailable] = useState(false);
  const [pushPerm, setPushPerm] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [pwaBannerDismissed, setPwaBannerDismissed] = useState(false);

  useEffect(() => {
    refreshGlobalData();
    const cleanup = initPwa({
      onUpdateAvailable: (avail) => setPwaUpdateAvailable(avail),
      onInstallAvailable: (avail) => setPwaInstallAvailable(avail),
    });
    return cleanup;
  }, []);

  useEffect(() => {
    if (!authReady) return;
    const allowedIds = new Set(navItems.map((i) => i.id));
    if (!allowedIds.has(activeTab)) {
      setActiveTab(role === 'parent' ? 'parent-portal' : 'home');
    }
  }, [authReady, role, navItems, activeTab]);

  const handleNavigate = (tabId) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenLogin = (presetRole = 'admin') => {
    setLoginInitialRole(presetRole);
    setLoginOpen(true);
  };

  const handleLoginSuccess = async (loginRes) => {
    await refreshGlobalData();
    if (loginRes.role === 'parent') {
      setActiveTab('parent-portal');
      setParentSection('all');
    } else {
      setActiveTab('home');
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setActiveTab('home');
    await refreshGlobalData();
  };

  const canShowWhatsappFeed = role === 'admin' || (role === 'teacher' && permissions?.viewWhatsappLogs);

  const roleBadgeLabel =
    role === 'admin'
      ? 'Admin CRM'
      : role === 'teacher'
        ? `Teacher • ${user?.assignedClassesText || 'Staff'}`
        : role === 'parent'
          ? `Parent • ${user?.fullName || ''}`
          : '';

  const renderMainContent = () => (
    <>
      {activeTab === 'home' && (
        <HomePortal
          role={role}
          user={user}
          permissions={permissions}
          publicConfig={publicConfig}
          publicPortalData={publicPortalData}
          overview={overview}
          notices={notices}
          lang={lang}
          onNavigate={handleNavigate}
          onOpenWhatsAppFeed={() => {
            refreshGlobalData();
            setFeedOpen(true);
          }}
          onOpenLogin={handleOpenLogin}
        />
      )}

      {activeTab === 'parent-portal' && role === 'parent' && (
        <ParentPortalModule
          user={user}
          childrenList={childrenList}
          permissions={permissions}
          lang={lang}
          activeSection={parentSection}
          onSelectSection={setParentSection}
          onDataChanged={refreshGlobalData}
        />
      )}

      {activeTab === 'crm' && role === 'admin' && (
        <AdminCrmModule onDataChanged={refreshGlobalData} />
      )}

      {activeTab === 'admission' && (
        <AdmissionModule
          role={role}
          permissions={permissions}
          admissionsOpen={publicConfig.admissionsOpen}
          onDataChanged={refreshGlobalData}
        />
      )}

      {activeTab === 'students' && (role === 'admin' || (role === 'teacher' && permissions?.viewStudents)) && (
        <StudentsModule
          role={role}
          permissions={permissions}
          onDataChanged={refreshGlobalData}
          onNavigateFees={() => handleNavigate('fees')}
        />
      )}

      {activeTab === 'fees' && (role === 'admin' || (role === 'teacher' && permissions?.viewFees)) && (
        <FeesModule
          role={role}
          permissions={permissions}
          onDataChanged={refreshGlobalData}
          onOpenSettings={role === 'admin' ? () => handleNavigate('settings') : undefined}
        />
      )}

      {activeTab === 'attendance' && isStaff && (
        <AttendanceModule
          role={role}
          permissions={permissions}
          user={user}
          onDataChanged={refreshGlobalData}
          onOpenHolidays={
            role === 'admin' || permissions?.viewHolidays ? () => handleNavigate('holidays') : undefined
          }
        />
      )}

      {activeTab === 'homework' && isStaff && (
        <HomeworkTimetableModule
          role={role}
          user={user}
          permissions={permissions}
          onDataChanged={refreshGlobalData}
        />
      )}

      {activeTab === 'leaves' && (role === 'admin' || (role === 'teacher' && permissions?.reviewLeaves)) && (
        <LeavesModule onDataChanged={refreshGlobalData} />
      )}

      {activeTab === 'transport' && (role === 'admin' || (role === 'teacher' && permissions?.viewTransport)) && (
        <TransportModule role={role} onDataChanged={refreshGlobalData} />
      )}

      {activeTab === 'holidays' && (
        <HolidaysModule role={role} permissions={permissions} onDataChanged={refreshGlobalData} />
      )}

      {activeTab === 'notices' && (
        <NoticesAdminModule
          role={role}
          permissions={permissions}
          notices={notices}
          onDataChanged={refreshGlobalData}
          onOpenSettings={role === 'admin' ? () => handleNavigate('settings') : undefined}
        />
      )}

      {activeTab === 'settings' && role === 'admin' && (
        <SettingsModule onDataChanged={refreshGlobalData} />
      )}
    </>
  );

  return (
    <div className="notebook-bg min-h-dvh flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
          <div className="flex items-center gap-2.5">
            {isStaff && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-expanded={mobileMenuOpen}
                aria-label="Toggle CRM sidebar"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
              </button>
            )}

            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                handleNavigate(role === 'parent' ? 'parent-portal' : 'home');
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
                  {publicConfig.schoolName || 'SVN Public School'}
                </span>
                <span className="block text-[11px] font-medium text-slate-500">
                  {publicConfig.campusAddress || 'Suras • svnpublic.school'}
                </span>
              </div>
            </a>
          </div>

          {/* Public / Parent Top Navigation */}
          {!isStaff && (
            <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleNavigate(item.id)}
                    className={`min-h-10 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${
                      active
                        ? 'bg-blue-50 text-blue-700 underline decoration-blue-700 decoration-2 underline-offset-4'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
              {role === 'guest' && (
                <>
                  <a
                    href="#fee-chart-section"
                    onClick={() => setActiveTab('home')}
                    className="min-h-10 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center"
                  >
                    Fee Chart
                  </a>
                  <a
                    href="#gallery-section"
                    onClick={() => setActiveTab('home')}
                    className="min-h-10 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center"
                  >
                    Gallery
                  </a>
                </>
              )}
            </nav>
          )}

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            {/* Bilingual Toggle (EN / हिंदी) */}
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
              title="Switch English / Hindi"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Languages className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>{lang === 'en' ? 'हिंदी' : 'EN'}</span>
            </button>

            {canShowWhatsappFeed && (
              <button
                type="button"
                onClick={() => {
                  refreshGlobalData();
                  setFeedOpen(true);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <MessageCircle className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span className="hidden sm:inline">WA Live</span>
                <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[11px] text-white">
                  {overview?.whatsappCount ?? waLogs.length}
                </span>
              </button>
            )}

            {role === 'guest' ? (
              <button
                type="button"
                onClick={() => handleOpenLogin('admin')}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-800"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{t(lang, 'login')}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span
                  className={`hidden items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold sm:inline-flex ${
                    role === 'admin'
                      ? 'bg-indigo-100 text-indigo-800'
                      : role === 'teacher'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {role === 'admin' && <Shield className="h-3.5 w-3.5" aria-hidden="true" />}
                  {role === 'teacher' && <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>{roleBadgeLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Log out"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{t(lang, 'logout')}</span>
                </button>
              </div>
            )}

            {!isStaff && (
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
            )}
          </div>
        </div>

        {/* Mobile Nav Drawer (Public & Parent) */}
        {!isStaff && mobileMenuOpen && (
          <nav id="mobile-nav-menu" aria-label="Mobile Primary" className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
            <ul className="space-y-1">
              {navItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={activeTab === item.id ? 'page' : undefined}
                    onClick={() => handleNavigate(item.id)}
                    className={`flex min-h-11 w-full items-center rounded-xl px-4 text-left text-sm font-semibold ${
                      activeTab === item.id ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      {/* PWA Update Now + Install App + Push Notifications Bar */}
      {pwaUpdateAvailable && (
        <div className="border-b border-amber-300/80 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 px-4 py-2.5 text-xs text-amber-950 shadow-2xs sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-bold">
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-amber-500" />
              New App Update Available — Latest features &amp; fixes ready!
            </span>
            <button
              type="button"
              onClick={applyAppUpdate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 px-3.5 py-1.5 font-bold text-white shadow-sm transition active:scale-95 hover:from-amber-700 hover:to-orange-700"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Update Now</span>
            </button>
          </div>
        </div>
      )}

      {!pwaBannerDismissed && (pwaInstallAvailable || pushPerm === 'default' || isIosSafari()) && (
        <div className="border-b border-blue-200/80 bg-gradient-to-r from-blue-50 via-indigo-50/80 to-emerald-50/60 px-4 py-2.5 text-xs text-slate-900 backdrop-blur-sm sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-sm text-white shadow-xs">
                📱
              </span>
              <span className="font-semibold leading-snug text-slate-800">
                {isIosSafari()
                  ? 'iPhone App: Safari Share (□↑) → "Add to Home Screen" tap karein, phir Notifications ON karein.'
                  : 'SVN School App install karein aur Notices, Homework, Attendance & Fees ke instant notifications paayein.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {pwaInstallAvailable && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await promptInstallApp();
                    if (ok) setPwaInstallAvailable(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 font-bold text-white shadow-xs transition active:scale-95 hover:bg-blue-800"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Install App</span>
                </button>
              )}
              {pushPerm === 'default' && (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={async () => {
                    setPushBusy(true);
                    try {
                      await enablePushNotifications();
                      setPushPerm('granted');
                    } catch {
                      setPushPerm(typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied');
                    } finally {
                      setPushBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 font-bold text-white shadow-xs transition active:scale-95 hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pushBusy ? 'Enabling...' : 'Allow Notifications'}</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss app prompt"
                onClick={() => setPwaBannerDismissed(true)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-white/70 hover:text-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Layout: Left Sidebar for Staff CRM vs Full-Width for Public/Parent */}
      {isStaff ? (
        <div className="flex w-full flex-1 gap-6 px-4 py-6 sm:px-6 lg:px-10">
          {/* Desktop Left Sidebar */}
          <aside
            aria-label="CRM Workspace Navigation"
            className="hidden w-60 shrink-0 flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex h-fit sticky top-24"
          >
            {staffSections.map((group) => (
              <div key={group.heading} className="space-y-1">
                <p className="px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {group.heading}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => handleNavigate(item.id)}
                      className={`flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-bold transition ${
                        active
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>

          {/* Mobile Staff Sidebar Drawer */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-40 flex lg:hidden">
              <div
                className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
                onClick={() => setMobileMenuOpen(false)}
                aria-hidden="true"
              />
              <aside className="relative z-50 flex w-72 max-w-[82vw] flex-col gap-4 overflow-y-auto bg-white p-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="font-display text-sm font-extrabold text-slate-900">{roleBadgeLabel}</span>
                  <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close sidebar" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
                {staffSections.map((group) => (
                  <div key={group.heading} className="space-y-1">
                    <p className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">{group.heading}</p>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavigate(item.id)}
                          className={`flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-bold ${
                            active ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </aside>
            </div>
          )}

          <main className="min-w-0 flex-1">{renderMainContent()}</main>
        </div>
      ) : (
        <main className="w-full flex-1 px-4 py-8 sm:px-6 lg:px-10">
          {renderMainContent()}
        </main>
      )}

      {/* Mobile Bottom Navigation Bar for Parents */}
      {role === 'parent' && (
        <nav
          aria-label="Parent Mobile Navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200/90 bg-white/95 px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.12)] backdrop-blur-md md:hidden"
        >
          {[
            { id: 'all', tab: 'parent-portal', label: 'Dashboard', icon: Home },
            ...(permissions.showHomework ? [{ id: 'homework', tab: 'parent-portal', label: 'Homework', icon: BookOpen }] : []),
            ...(permissions.showFees ? [{ id: 'fees', tab: 'parent-portal', label: 'Fees', icon: IndianRupee }] : []),
            { id: 'school', tab: 'home', label: 'School', icon: GraduationCap },
          ].map((btn) => {
            const Icon = btn.icon;
            const active =
              btn.tab === 'home'
                ? activeTab === 'home'
                : activeTab === 'parent-portal' && parentSection === btn.id;
            return (
              <button
                key={btn.label}
                type="button"
                onClick={() => {
                  setActiveTab(btn.tab);
                  if (btn.tab === 'parent-portal') setParentSection(btn.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center gap-0.5 rounded-xl px-3.5 py-1.5 text-[10px] font-bold transition active:scale-95 ${
                  active ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Mobile Bottom Navigation Bar for Staff (Admin & Teachers) */}
      {isStaff && (
        <nav
          aria-label="Staff Mobile Navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200/90 bg-white/95 px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.12)] backdrop-blur-md lg:hidden"
        >
          {[
            { id: 'home', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
            ...(role === 'admin' || permissions?.viewStudents ? [{ id: 'students', label: 'Students', icon: Users }] : []),
            ...(role === 'admin' || permissions?.viewFees ? [{ id: 'fees', label: 'Fees', icon: IndianRupee }] : []),
          ].map((btn) => {
            const Icon = btn.icon;
            const active = activeTab === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleNavigate(btn.id)}
                className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-bold transition active:scale-95 ${
                  active ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{btn.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px] font-bold transition active:scale-95 ${
              mobileMenuOpen ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span>Menu</span>
          </button>
        </nav>
      )}

      {/* Footer */}
      <footer className={`border-t border-slate-200 bg-white/90 py-6 text-center text-xs text-slate-500 ${role === 'parent' || isStaff ? 'pb-22 lg:pb-6' : ''}`}>
        <div className="w-full px-4 sm:px-6 lg:px-10">
          <p className="font-semibold text-slate-700">
            {publicConfig.schoolName || 'SVN Public School'} — Complete School Website & Role-Based CRM
          </p>
          <p className="mt-1">
            Admin CRM Controls • Teacher Homework & Attendance • Parent App Portal • UPI Receipts & WhatsApp Automation
          </p>
        </div>
      </footer>

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        initialRole={loginInitialRole}
      />

      {canShowWhatsappFeed && (
        <WhatsAppFeedModal
          open={feedOpen}
          onClose={() => setFeedOpen(false)}
          logs={waLogs}
          whatsappMode={whatsappMode}
          waWebConnected={waWebConnected}
          waWebPhone={waWebPhone}
          role={role}
          permissions={permissions}
          onMessageSent={refreshGlobalData}
          onOpenSettings={role === 'admin' ? () => handleNavigate('settings') : undefined}
        />
      )}
    </div>
  );
}
