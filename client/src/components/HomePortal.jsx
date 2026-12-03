import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Building2,
  Bus,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cpu,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  IndianRupee,
  KeyRound,
  Library,
  MapPin,
  Megaphone,
  MessageCircle,
  Phone,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  Zap,
} from 'lucide-react';
import { t } from '../i18n';

function safeHttpUrl(rawUrl, fallback = '', allowRelative = false) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return fallback;
  if (allowRelative && trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : fallback;
  } catch {
    return fallback;
  }
}

const FACILITIES = [
  { icon: Cpu, title: 'Smart Computer Lab', desc: '1:1 modern PCs with guided coding & digital literacy from Class 1.' },
  { icon: FlaskConical, title: 'Science & Activity Labs', desc: 'Hands-on Physics, Chemistry & Biology practicals for conceptual clarity.' },
  { icon: Library, title: 'Rich Library & Reading Room', desc: '3,000+ textbooks, storybooks, and Olympiad preparation guides.' },
  { icon: ShieldCheck, title: 'CCTV & Safe Campus', desc: '24×7 monitored campus gates, verified staff, and instant absent WhatsApp alerts.' },
  { icon: Bus, title: 'GPS-Tracked School Buses', desc: 'Dedicated vans & buses covering Suras and nearby villages safely.' },
  { icon: Sparkles, title: 'Sports & Cultural Club', desc: 'Annual sports meet, yoga, robotics fair, and public speaking stages.' },
];

const TESTIMONIALS = [
  {
    name: 'Vivek Sharma',
    detail: 'Parent of Aarav (Class 5)',
    quote: 'Subah bacha school na jaye toh 10 baje WhatsApp par alert aa jaata hai, aur UPI se 10 second me fee receipt mil jaati hai.',
  },
  {
    name: 'Sunita Das',
    detail: 'Parent of Meera (Class 5)',
    quote: 'Teachers roz portal par homework aur timetable update kar dete hain. Bacchon ki padhai aur discipline dono bahut behtar hain.',
  },
  {
    name: 'Ramesh Patel',
    detail: 'Parent of Devansh (Class 10)',
    quote: 'Transparent fee structure, regular tests, aur PDF report cards ghar baithe mil jaate hain — best smart school in our area.',
  },
];

const FAQS = [
  {
    q: 'What are the school timings and weekly holidays?',
    a: 'Regular school hours are 08:00 AM to 02:00 PM (Monday to Saturday). Every Sunday and declared festival dates are automatic school holidays.',
  },
  {
    q: 'How do parents receive homework, absent alerts, and fee receipts?',
    a: 'Parents get their own secure login to view daily homework, timetable, attendance, and can pay fees via UPI QR with instant official PDF receipts.',
  },
  {
    q: 'What documents are needed for new admission?',
    a: 'Submit the Online Admission Form first to get an instant Application Number. Keep Birth Certificate, 2 passport photos, Aadhaar copy, and previous school TC (for Class 2+) ready for verification.',
  },
];

export default function HomePortal({
  role = 'guest',
  user = null,
  permissions = {},
  publicConfig = {},
  publicPortalData = {},
  overview,
  notices = [],
  lang = 'en',
  onNavigate,
  onOpenWhatsAppFeed,
  onOpenLogin,
}) {
  const isAdmin = role === 'admin';
  const isTeacher = role === 'teacher';
  const isParent = role === 'parent';
  const isStaff = isAdmin || isTeacher;

  const feeStructures = publicPortalData.feeStructures || [];
  const galleryItems = publicPortalData.galleryItems || [];
  const teachersShowcase = publicPortalData.teachersShowcase || [];
  const transportRoutes = publicPortalData.transportRoutes || [];

  const staffCards = [];
  if (isAdmin || permissions.viewAdmissions) {
    staffCards.push({
      id: 'admission',
      step: '01',
      title: t(lang, 'admission'),
      desc: 'Review applications, verify documents & enroll new students.',
      icon: ClipboardList,
      color: 'bg-blue-50 text-blue-700 border-blue-100',
    });
  }
  if (isAdmin || permissions.viewFees) {
    staffCards.push({
      id: 'fees',
      step: '02',
      title: t(lang, 'fees'),
      desc: 'UPI QR fee collection, auto-reminders & instant PDF receipts.',
      icon: IndianRupee,
      color: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    });
  }
  staffCards.push({
    id: 'attendance',
    step: '03',
    title: t(lang, 'attendance'),
    desc: 'Quick absent-only entry with automated parent WhatsApp alerts.',
    icon: CalendarCheck,
    color: 'bg-amber-50 text-amber-700 border-amber-100',
  });
  if (isAdmin || permissions.manageHomework || permissions.manageTimetable) {
    staffCards.push({
      id: 'homework',
      step: '04',
      title: t(lang, 'homework'),
      desc: 'Post daily homework & update weekly class timetables.',
      icon: BookOpen,
      color: 'bg-sky-50 text-sky-700 border-sky-100',
    });
  }
  if (isAdmin || permissions.reviewLeaves) {
    staffCards.push({
      id: 'leaves',
      step: '05',
      title: t(lang, 'leaves'),
      desc: 'Approve or reject parent leave applications in 1 click.',
      icon: CalendarOff,
      color: 'bg-rose-50 text-rose-700 border-rose-100',
    });
  }
  if (isAdmin) {
    staffCards.push({
      id: 'crm',
      step: 'CRM',
      title: t(lang, 'crm'),
      desc: 'Control Teacher & Parent visibility, fee chart, gallery & promotion.',
      icon: Shield,
      color: 'bg-purple-50 text-purple-700 border-purple-100',
    });
  }

  // ==========================================
  // STAFF CRM DASHBOARD (ADMIN & TEACHER)
  // ==========================================
  if (isStaff) {
    return (
      <div className="space-y-8">
        <section className="rounded-3xl bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 px-6 py-8 text-white shadow-lg sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-50">
                <Zap className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span>{isAdmin ? 'Principal / Admin CRM' : `Teacher Workspace • ${user?.assignedClassesText || 'Staff'}`}</span>
              </span>
              <h1 className="mt-3 font-display text-2xl font-extrabold sm:text-4xl">
                Welcome, {user?.fullName || 'Staff'}
              </h1>
              <p className="mt-1 text-sm text-blue-100">
                {publicConfig.schoolName} • Session {publicConfig.academicYear || '2026–27'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate(isAdmin ? 'crm' : 'attendance')}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-5 text-xs font-bold text-blue-700 shadow-sm hover:bg-blue-50"
              >
                {isAdmin ? <Shield className="h-4 w-4" aria-hidden="true" /> : <GraduationCap className="h-4 w-4" aria-hidden="true" />}
                <span>{isAdmin ? 'Open CRM Controls' : 'Mark Today Attendance'}</span>
              </button>
              {(isAdmin || permissions.viewWhatsappLogs) && (
                <button
                  type="button"
                  onClick={onOpenWhatsAppFeed}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-500/20 px-4 text-xs font-bold text-white hover:bg-emerald-500/30"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>WA Live ({overview?.whatsappCount ?? 0})</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {isAdmin && overview && (
          <section aria-labelledby="metrics-heading" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Students / Teachers</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                {overview.totalStudents} / {overview.totalTeachers ?? 0}
              </p>
              <p className="mt-0.5 text-xs text-blue-700">{overview.totalAdmissions} admission enquiries</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Fees Collected</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-emerald-700">
                ₹{Number(overview.paidFeesAmount || 0).toLocaleString('en-IN')}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {overview.pendingFeesCount} pending (₹{Number(overview.pendingFeesAmount || 0).toLocaleString('en-IN')})
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Absent Today</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                {overview.todayHoliday?.isHoliday ? 'Holiday' : overview.absentToday}
              </p>
              <p className="mt-0.5 text-xs text-amber-700">
                {overview.todayHoliday?.isHoliday ? overview.todayHoliday.reason : 'Auto WhatsApp alerts active'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">WhatsApp Logs</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-blue-700">{overview.whatsappCount}</p>
              <p className="mt-0.5 text-xs text-slate-600">Automated notifications</p>
            </div>
          </section>
        )}

        {isTeacher && overview && (
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">Assigned Students</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">{overview.totalStudents}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">Absent Today</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                {overview.todayHoliday?.isHoliday ? 'Holiday' : overview.absentToday}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">Notices</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-blue-700">{overview.noticesCount}</p>
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-4 font-display text-lg font-bold text-slate-900">Quick Modules</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {staffCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigate(card.id)}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${card.color}`}>
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="text-xs font-extrabold text-slate-400 group-hover:text-blue-600">{card.step}</span>
                    </div>
                    <h3 className="mt-3 font-display text-base font-bold text-slate-900">{card.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{card.desc}</p>
                  </div>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-blue-700">
                    <span>Open</span>
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // ==========================================
  // PUBLIC SCHOOL WEBSITE (GUEST & PARENT HOME)
  // ==========================================
  const waHelpHref = `https://wa.me/${String(publicConfig.schoolPhone || '919876543210').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(
    `Namaste! I want admission & fee details for ${publicConfig.schoolName || 'SVN Public School'}.`
  )}`;

  return (
    <div className="space-y-14">
      {/* 1. Hero Banner + 4 Trust Stats */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-800 via-blue-700 to-indigo-800 px-6 py-10 text-white shadow-xl sm:px-10 sm:py-14">
        <div className="pointer-events-none absolute -right-10 -bottom-10 hidden opacity-15 md:block" aria-hidden="true">
          <img src="/logo.jpeg" alt="" className="h-72 w-72 rounded-full object-contain" />
        </div>

        <div className="relative z-10 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-blue-50">
              <Zap className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>{publicConfig.heroBadge || 'Admissions Open • Session 2026–27'}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-100">
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{publicConfig.affiliationInfo || 'Nursery to Class 10'}</span>
            </span>
          </div>

          <div className="mt-5 flex items-center gap-4">
            <img
              src="/logo.jpeg"
              alt="SVN Public School Crest"
              className="h-16 w-16 shrink-0 rounded-full border-2 border-white/80 bg-white object-contain p-1 shadow-lg sm:h-20 sm:w-20"
            />
            <div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl">
                {publicConfig.heroTitle || publicConfig.schoolName || 'SVN Public School'}
              </h1>
              <p className="mt-1 text-xs font-bold uppercase tracking-widest text-blue-200 sm:text-sm">
                {publicConfig.heroSubtitle || 'Suras • Smart Automated Campus'}
              </p>
            </div>
          </div>

          <p className="mt-4 text-base leading-relaxed text-blue-100 sm:text-lg">
            {publicConfig.heroDescription}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {publicConfig.admissionsOpen && (
              <button
                type="button"
                onClick={() => onNavigate('admission')}
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-blue-800 shadow-md transition hover:bg-blue-50"
              >
                <span>{t(lang, 'applyNow')}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {isParent ? (
              <button
                type="button"
                onClick={() => onNavigate('parent-portal')}
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/40 bg-emerald-500/30 px-6 py-3 text-sm font-bold text-white backdrop-blur-xs hover:bg-emerald-500/40"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Open {t(lang, 'myChild')} Dashboard</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenLogin?.('parent')}
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/35 bg-white/10 px-6 py-3 text-sm font-bold text-white backdrop-blur-xs transition hover:bg-white/20"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>{t(lang, 'login')} (Parent / Staff)</span>
              </button>
            )}

            <a
              href="#fee-chart-section"
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/25 px-5 py-3 text-sm font-semibold text-blue-50 hover:bg-white/10"
            >
              <IndianRupee className="h-4 w-4" aria-hidden="true" />
              <span>Fee Structure</span>
            </a>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-xs">
              <p className="font-display text-xl font-extrabold">Est. {publicConfig.establishedYear || '2009'}</p>
              <p className="text-xs text-blue-100">Trusted Legacy</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-xs">
              <p className="font-display text-xl font-extrabold">100%</p>
              <p className="text-xs text-blue-100">Annual Pass Record</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-xs">
              <p className="font-display text-xl font-extrabold">Smart CRM</p>
              <p className="text-xs text-blue-100">Homework & UPI Portal</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-xs">
              <p className="font-display text-xl font-extrabold">{transportRoutes.length || 2} Routes</p>
              <p className="text-xs text-blue-100">Safe Bus Transport</p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Principal's Message & Campus Facilities */}
      <section className="grid gap-8 lg:grid-cols-12">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 flex flex-col justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(lang, 'principalHeading')}</span>
            </span>
            <h2 className="mt-3 font-display text-xl font-extrabold text-slate-900">
              {publicConfig.principalName || 'Dr. Mahendra Pratap Singh'}
            </h2>
            <p className="text-xs font-semibold text-blue-700">Principal, {publicConfig.schoolName}</p>
            <blockquote className="mt-4 border-l-4 border-blue-600 pl-4 text-sm leading-relaxed text-slate-600">
              “{publicConfig.principalMessage}”
            </blockquote>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Clock className="h-4 w-4 text-blue-700" aria-hidden="true" />
              {publicConfig.schoolTimings || '08:00 AM – 02:00 PM'}
            </span>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">
            {t(lang, 'facilitiesHeading')}
          </h2>
          <div className="grid gap-3.5 sm:grid-cols-2">
            {FACILITIES.map((fac) => {
              const Icon = fac.icon;
              return (
                <div key={fac.title} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="font-bold text-slate-900 text-sm">{fac.title}</h3>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">{fac.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Qualified Faculty Showcase */}
      {teachersShowcase.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">
              {t(lang, 'facultyHeading')}
            </h2>
            <p className="text-sm text-slate-600">Dedicated mentors guiding every student personally.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {teachersShowcase.map((tc) => (
              <div key={tc.id} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-display text-base font-extrabold text-indigo-800">
                  {tc.full_name.split(' ').map((w) => w[0]).join('').slice(0, 2)}
                </div>
                <div className="min-w-0">
                  <h3 className="truncate font-bold text-slate-900">{tc.full_name}</h3>
                  <p className="text-xs font-medium text-blue-700">{tc.subject || 'Senior Faculty'}</p>
                  <p className="text-[11px] text-slate-500">Classes: {tc.assigned_classes || 'All'}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Class-Wise Fee Structure */}
      {feeStructures.length > 0 && (
        <section id="fee-chart-section" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">
                {t(lang, 'feeChartHeading')} ({publicConfig.academicYear || '2026–27'})
              </h2>
              <p className="text-sm text-slate-600">100% transparent fee chart — zero hidden charges.</p>
            </div>
            {publicConfig.admissionsOpen && (
              <button
                type="button"
                onClick={() => onNavigate('admission')}
                className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
              >
                Apply Online →
              </button>
            )}
          </div>

          <div tabIndex={0} role="region" aria-label="Class-wise Fee Structure" className="table-wrapper">
            <table className="svn-table">
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Age Criteria</th>
                  <th>Monthly Tuition</th>
                  <th>Computer / Lab</th>
                  <th>Annual Charges</th>
                </tr>
              </thead>
              <tbody>
                {feeStructures.map((row) => (
                  <tr key={row.id}>
                    <th className="font-bold text-blue-800">{row.class_name}</th>
                    <td data-label="Age">{row.age_criteria || '—'}</td>
                    <td data-label="Monthly Tuition" className="font-bold text-slate-900">
                      ₹{Number(row.monthly_tuition).toLocaleString('en-IN')}/mo
                    </td>
                    <td data-label="Lab Fee">₹{Number(row.computer_lab_fee).toLocaleString('en-IN')}/mo</td>
                    <td data-label="Annual">₹{Number(row.annual_charges).toLocaleString('en-IN')}/yr</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 5. Campus Gallery & Events */}
      {galleryItems.length > 0 && (
        <section id="gallery-section" className="space-y-4">
          <div>
            <h2 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">
              {t(lang, 'galleryHeading')}
            </h2>
            <p className="text-sm text-slate-600">Highlights from academics, science exhibitions, sports & campus life.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {galleryItems.map((item, idx) => {
              const gradients = [
                'from-blue-600 to-indigo-700',
                'from-emerald-600 to-teal-700',
                'from-amber-500 to-orange-600',
                'from-purple-600 to-indigo-700',
              ];
              return (
                <article key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                  {safeHttpUrl(item.image_url, '', true) ? (
                    <img src={safeHttpUrl(item.image_url, '', true)} alt={item.title} className="h-36 w-full object-cover" />
                  ) : (
                    <div className={`flex h-32 items-end bg-gradient-to-br ${gradients[idx % gradients.length]} p-4 text-white`}>
                      <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                        {item.category}
                      </span>
                    </div>
                  )}
                  <div className="p-4">
                    <p className="text-[11px] font-semibold text-slate-400">{item.event_date}</p>
                    <h3 className="mt-1 font-bold text-slate-900 text-sm">{item.title}</h3>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-3">{item.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. Transport Routes + Public Notices */}
      <div className="grid gap-6 lg:grid-cols-2">
        {transportRoutes.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <Bus className="h-5 w-5 text-amber-600" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">{t(lang, 'transportHeading')}</h2>
            </div>
            <div className="space-y-3">
              {transportRoutes.map((r) => (
                <div key={r.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>{r.route_name}</span>
                    <span className="text-emerald-700">₹{r.monthly_fee}/mo</span>
                  </div>
                  <p className="mt-1 text-slate-600">Stops: {r.stops_text}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {(isParent || permissions.showNotices) && (
          <section aria-labelledby="notices-board-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-blue-700" aria-hidden="true" />
              <h2 id="notices-board-heading" className="font-display text-lg font-bold text-slate-900">
                {t(lang, 'noticesHeading')}
              </h2>
            </div>
            <div className="space-y-3">
              {notices.slice(0, 4).map((notice) => (
                <article key={notice.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-bold text-blue-800">{notice.audience}</span>
                    <span className="text-slate-500">{new Date(notice.created_at).toLocaleDateString('en-IN')}</span>
                  </div>
                  <h3 className="mt-1.5 font-bold text-slate-900 text-sm">{notice.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">{notice.body}</p>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* 7. Parent Testimonials */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">
          What Parents Say About {publicConfig.schoolName}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {TESTIMONIALS.map((item) => (
            <blockquote key={item.name} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex gap-1 text-amber-500">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className="h-4 w-4 fill-current" aria-hidden="true" />
                ))}
              </div>
              <p className="text-sm leading-relaxed text-slate-700">“{item.quote}”</p>
              <footer className="text-xs">
                <strong className="block text-slate-900">{item.name}</strong>
                <span className="text-slate-500">{item.detail}</span>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>

      {/* 8. FAQ & Contact / Location */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7 space-y-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-slate-900">{t(lang, 'faqHeading')}</h2>
          </div>
          <div className="divide-y divide-slate-200">
            {FAQS.map((faq) => (
              <details key={faq.q} className="group py-3">
                <summary className="cursor-pointer list-none font-bold text-sm text-slate-900 flex items-center justify-between">
                  <span>{faq.q}</span>
                  <span className="text-blue-700 group-open:rotate-45 transition">+</span>
                </summary>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-6 shadow-xs lg:col-span-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">Visit Campus / Admission Desk</h2>
            <p className="flex items-start gap-2 text-xs text-slate-700">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
              <span>{publicConfig.campusAddress || 'Suras • svnpublic.school'}</span>
            </p>
            <p className="flex items-center gap-2 text-xs text-slate-700">
              <Phone className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
              <span>{publicConfig.schoolPhone || '+91 98765 43210'}</span>
            </p>
            <p className="flex items-center gap-2 text-xs text-slate-700">
              <Clock className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
              <span>{publicConfig.schoolTimings || '08:00 AM – 02:00 PM'}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={safeHttpUrl(publicConfig.googleMapUrl, 'https://maps.google.com')}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-blue-300 bg-white px-4 text-xs font-bold text-blue-800 hover:bg-blue-50"
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Google Map</span>
            </a>
            <a
              href={waHelpHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#25D366] px-4 text-xs font-bold text-white hover:bg-[#1fb857]"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>WhatsApp Enquiry</span>
            </a>
          </div>
        </div>
      </section>

      {/* Floating WhatsApp Help Button on Public View */}
      {role === 'guest' && (
        <a
          href={waHelpHref}
          target="_blank"
          rel="noreferrer"
          aria-label="Chat with SVN Public School on WhatsApp"
          className="fixed right-5 bottom-5 z-20 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-xs font-extrabold text-white shadow-lg transition hover:scale-105 hover:bg-[#1fb857]"
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          <span className="hidden sm:inline">Admission Help</span>
        </a>
      )}
    </div>
  );
}
