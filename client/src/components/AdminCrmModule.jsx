import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Edit3,
  Eye,
  Globe,
  GraduationCap,
  Image,
  KeyRound,
  Plus,
  Save,
  Shield,
  Sliders,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../api';
import ModalDialog from './ModalDialog';

const ALL_CLASSES = [
  'Nursery',
  'KG',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
];

const TEACHER_TOGGLES = [
  {
    key: 'viewAllClasses',
    label: 'View ALL Classes (Unrestricted)',
    desc: 'OFF = Teacher sees only their assigned classes. ON = Teacher sees every class in school.',
  },
  {
    key: 'viewStudents',
    label: 'View Students Directory',
    desc: 'Show the Students tab and student contact list for their classes.',
  },
  {
    key: 'addEditStudents',
    label: 'Add / Edit / Delete Students',
    desc: 'Allow teachers to add new students or edit student profiles in their classes.',
  },
  {
    key: 'markAttendance',
    label: 'Mark Daily Attendance',
    desc: 'Allow teachers to mark students absent or present.',
  },
  {
    key: 'sendAbsentWhatsapp',
    label: 'Auto-Send Parent Absent WhatsApp Alerts',
    desc: 'When teachers mark absent, automatically send WhatsApp alert to parents.',
  },
  {
    key: 'manageHomework',
    label: 'Post & Manage Daily Homework',
    desc: 'Allow teachers to publish daily homework for their assigned classes.',
  },
  {
    key: 'manageTimetable',
    label: 'Edit Class Timetable',
    desc: 'Allow teachers to update period schedules for their classes.',
  },
  {
    key: 'reviewLeaves',
    label: 'Review Parent Leave Requests',
    desc: 'Allow teachers to approve or reject leave applications from parents.',
  },
  {
    key: 'viewTransport',
    label: 'View School Bus / Transport Routes',
    desc: 'Show transport routes & driver contacts to teachers.',
  },
  {
    key: 'viewFees',
    label: 'View Fee Invoices & Pending Dues',
    desc: 'Show Fees tab (read-only unless Collect Fees is enabled below).',
  },
  {
    key: 'collectFees',
    label: 'Collect Fees & Send Fee Reminders',
    desc: 'Allow teachers to confirm UPI/cash fee payments and send single reminders.',
  },
  {
    key: 'viewHolidays',
    label: 'View Holiday Calendar',
    desc: 'Show school holidays & Sunday off schedule.',
  },
  {
    key: 'manageHolidays',
    label: 'Declare / Delete Holidays',
    desc: 'Allow teachers to add festival holidays or toggle Sunday rules.',
  },
  {
    key: 'viewNotices',
    label: 'View School Notices',
    desc: 'Show published school notices.',
  },
  {
    key: 'broadcastNotices',
    label: 'Broadcast New Notices on WhatsApp',
    desc: 'Allow teachers to compose and broadcast school notices to parents.',
  },
  {
    key: 'viewAdmissions',
    label: 'View Admission Applications',
    desc: 'Show incoming admission applications (read-only).',
  },
  {
    key: 'viewWhatsappLogs',
    label: 'View School WhatsApp Live Feed',
    desc: 'Allow teachers to open the WhatsApp Live message feed modal.',
  },
];

const PARENT_TOGGLES = [
  {
    key: 'showAttendance',
    label: 'Show Child Attendance & Absent Dates',
    desc: 'Parents can view their child’s attendance & absent alert dates inside Parent Portal.',
  },
  {
    key: 'showHomework',
    label: 'Show Daily Homework',
    desc: 'Parents can view class homework posted by teachers.',
  },
  {
    key: 'showTimetable',
    label: 'Show Class Timetable',
    desc: 'Parents can view their child’s weekly class schedule.',
  },
  {
    key: 'allowLeaveRequests',
    label: 'Allow Parent Leave Applications',
    desc: 'Parents can submit leave requests online and track approval status.',
  },
  {
    key: 'showTransport',
    label: 'Show School Bus / Transport Route',
    desc: 'Parents can view their child’s assigned bus route and driver phone.',
  },
  {
    key: 'showFees',
    label: 'Show Fee Invoices, UPI Pay & PDF Receipts',
    desc: 'Parents can view pending/paid fees, scan UPI QR, pay online, and download receipts.',
  },
  {
    key: 'showNotices',
    label: 'Show School Notices',
    desc: 'Parents see circulars meant for All Parents or their child’s class.',
  },
  {
    key: 'showHolidays',
    label: 'Show Holiday Calendar',
    desc: 'Show upcoming festival holidays and Sunday off rules.',
  },
  {
    key: 'showWhatsappHistory',
    label: 'Show Personal WhatsApp Alert Inbox',
    desc: 'Parents can see WhatsApp alerts sent specifically to their registered phone number.',
  },
  {
    key: 'allowOnlineAdmission',
    label: 'Allow Online Admission Form',
    desc: 'Show the public/parent Online Admission application form.',
  },
  {
    key: 'allowRollNoParentLogin',
    label: 'Allow Legacy Roll-No Login (When Password Not Set)',
    desc: 'OFF (Recommended) = Parents MUST use Admin-set Username/Mobile + Password; blocks Roll-No-only access completely.',
  },
];

const EMPTY_USER_FORM = {
  username: '',
  fullName: '',
  role: 'teacher',
  phone: '',
  assignedClasses: ['Class 5'],
  allClasses: false,
  subject: '',
  password: '',
  isActive: true,
};

export default function AdminCrmModule({ onDataChanged }) {
  const [subTab, setSubTab] = useState('visibility'); // 'visibility' | 'staff' | 'portal'
  const [teacherPerms, setTeacherPerms] = useState({});
  const [parentPerms, setParentPerms] = useState({});
  const [users, setUsers] = useState([]);
  const [cmsForm, setCmsForm] = useState({
    schoolName: '',
    schoolTagline: '',
    schoolPhone: '',
    campusAddress: '',
    academicYear: '',
    heroBadge: '',
    heroTitle: '',
    heroSubtitle: '',
    heroDescription: '',
    admissionsOpen: true,
    principalName: '',
    principalMessage: '',
    affiliationInfo: '',
    establishedYear: '',
    schoolTimings: '',
    googleMapUrl: '',
  });
  const [feeStructures, setFeeStructures] = useState([]);
  const [galleryItems, setGalleryItems] = useState([]);
  const [galleryForm, setGalleryForm] = useState({ title: '', category: 'Campus', description: '', imageUrl: '', eventDate: '' });
  const [promoteForm, setPromoteForm] = useState({ fromClass: 'Class 5', toClass: 'Class 6' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  // Staff modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState(EMPTY_USER_FORM);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [perms, usersList, settings, feesList, galList] = await Promise.all([
        api.getCrmPermissions(),
        api.getCrmUsers(),
        api.getSettings(),
        api.getFeeStructures().catch(() => []),
        api.getGallery().catch(() => []),
      ]);
      setTeacherPerms(perms.teacher || {});
      setParentPerms(perms.parent || {});
      setUsers(usersList || []);
      setFeeStructures(feesList || []);
      setGalleryItems(galList || []);
      setCmsForm({
        schoolName: settings.schoolName || '',
        schoolTagline: settings.schoolTagline || '',
        schoolPhone: settings.schoolPhone || '',
        campusAddress: settings.campusAddress || '',
        academicYear: settings.academicYear || '',
        heroBadge: settings.heroBadge || '',
        heroTitle: settings.heroTitle || '',
        heroSubtitle: settings.heroSubtitle || '',
        heroDescription: settings.heroDescription || '',
        admissionsOpen: Boolean(settings.admissionsOpen),
        principalName: settings.principalName || '',
        principalMessage: settings.principalMessage || '',
        affiliationInfo: settings.affiliationInfo || '',
        establishedYear: settings.establishedYear || '',
        schoolTimings: settings.schoolTimings || '',
        googleMapUrl: settings.googleMapUrl || '',
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSavePermissions = async (role, permsObj) => {
    setSaving(true);
    setBanner('');
    setError('');
    try {
      await api.updateCrmPermissions(role, permsObj);
      setBanner(
        `${role === 'teacher' ? 'Teacher' : 'Parent'} visibility & permissions saved! Changes apply immediately.`
      );
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openAddUser = () => {
    setEditingUser(null);
    setUserForm(EMPTY_USER_FORM);
    setError('');
    setUserModalOpen(true);
  };

  const openEditUser = (u) => {
    setEditingUser(u);
    const isAll = !u.assigned_classes || u.assigned_classes === 'All';
    setUserForm({
      username: u.username,
      fullName: u.full_name,
      role: u.role,
      phone: u.phone || '',
      assignedClasses: isAll
        ? []
        : u.assigned_classes
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean),
      allClasses: isAll,
      subject: u.subject || '',
      password: '',
      isActive: Boolean(u.is_active),
    });
    setError('');
    setUserModalOpen(true);
  };

  const toggleClassChip = (cls) => {
    setUserForm((prev) => {
      const exists = prev.assignedClasses.includes(cls);
      const next = exists ? prev.assignedClasses.filter((c) => c !== cls) : [...prev.assignedClasses, cls];
      return { ...prev, allClasses: false, assignedClasses: next };
    });
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const assignedStr =
        userForm.role === 'admin' || userForm.allClasses || userForm.assignedClasses.length === 0
          ? 'All'
          : userForm.assignedClasses.join(',');

      if (editingUser) {
        await api.updateCrmUser(editingUser.id, {
          fullName: userForm.fullName,
          role: userForm.role,
          phone: userForm.phone,
          assignedClasses: assignedStr,
          subject: userForm.subject,
          isActive: userForm.isActive,
          ...(userForm.password.trim() ? { password: userForm.password.trim() } : {}),
        });
        setBanner(`Updated account for ${userForm.fullName}.`);
      } else {
        await api.createCrmUser({
          username: userForm.username,
          fullName: userForm.fullName,
          role: userForm.role,
          phone: userForm.phone,
          assignedClasses: assignedStr,
          subject: userForm.subject,
          password: userForm.password,
          isActive: userForm.isActive,
        });
        setBanner(`Created ${userForm.role} account "${userForm.username}" for ${userForm.fullName}.`);
      }
      setUserModalOpen(false);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Delete ${u.role} account "${u.full_name}" (${u.username})?`)) return;
    setError('');
    try {
      await api.deleteCrmUser(u.id);
      setBanner(`Deleted account ${u.full_name}.`);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveCms = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setBanner('');
    try {
      await api.updateSettings(cmsForm);
      setBanner('Portal branding & public website content updated!');
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangeAdminPassword = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setBanner('');
    try {
      await api.changePassword(pwForm);
      setPwForm({ currentPassword: '', newPassword: '' });
      setBanner('Admin password updated successfully!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800">
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Admin CRM Control Center</span>
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Roles, Visibility & School Portal CMS
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Control exactly what Teachers and Parents can see & edit, manage Teacher logins, and customize the school website.
          </p>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs w-fit">
        {[
          { id: 'visibility', label: 'Teacher & Parent Visibility', icon: Eye },
          { id: 'staff', label: 'Staff & Teacher Logins', icon: Users },
          { id: 'portal', label: 'Website CMS & Security', icon: Globe },
          { id: 'school-cms', label: 'Fee Chart, Gallery & Promotion', icon: Image },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                setBanner('');
                setError('');
              }}
              className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${
                active ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {banner && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{banner}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading CRM configuration...</p>
      ) : subTab === 'visibility' ? (
        <div className="grid gap-8 lg:grid-cols-2">
          {/* Teacher Visibility Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">What Teachers See & Do</h2>
                  <p className="text-xs text-slate-500">Applies to all logged-in Teacher accounts</p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSavePermissions('teacher', teacherPerms)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-blue-700 px-4 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Teacher Rules</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {TEACHER_TOGGLES.map((item) => {
                const checked = Boolean(teacherPerms[item.key]);
                return (
                  <label
                    key={item.key}
                    className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition ${
                      checked ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div>
                      <span className="block text-sm font-bold text-slate-900">{item.label}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{item.desc}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setTeacherPerms((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="mt-1 h-5 w-5 shrink-0 accent-blue-700"
                    />
                  </label>
                );
              })}
            </div>
          </section>

          {/* Parent Visibility Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                  <Sliders className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">What Parents & Guests See</h2>
                  <p className="text-xs text-slate-500">Controls Parent Portal & Public sections</p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSavePermissions('parent', parentPerms)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Parent Rules</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {PARENT_TOGGLES.map((item) => {
                const checked = Boolean(parentPerms[item.key]);
                return (
                  <label
                    key={item.key}
                    className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition ${
                      checked ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div>
                      <span className="block text-sm font-bold text-slate-900">{item.label}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{item.desc}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setParentPerms((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="mt-1 h-5 w-5 shrink-0 accent-emerald-600"
                    />
                  </label>
                );
              })}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
              <p className="font-bold text-slate-800">How Parent Login Works:</p>
              <p className="mt-1">
                Admin sets each student’s <strong>Parent Username &amp; Password</strong> in the <strong>Students</strong> tab. Parents sign in with their <strong>Username or Registered Mobile Number + Password</strong> and automatically see ONLY their own child’s records. If they forget their password, they can reset it via OTP on their registered mobile number.
              </p>
            </div>
          </section>
        </div>
      ) : subTab === 'staff' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Admin & Teacher Accounts ({users.length})
              </h2>
              <p className="text-xs text-slate-500">
                Assign specific classes to each teacher, reset passwords, or disable access anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddUser}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white shadow-sm hover:bg-blue-800"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Add Teacher / Staff</span>
            </button>
          </div>

          <div tabIndex={0} role="region" aria-label="Staff and Teacher Accounts" className="table-wrapper">
            <table className="svn-table">
              <thead>
                <tr>
                  <th>Name & Subject</th>
                  <th>Username / Phone</th>
                  <th>Role</th>
                  <th>Assigned Classes</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <th>
                      <div className="font-bold text-slate-900">{u.full_name}</div>
                      <div className="text-xs font-normal text-slate-500">{u.subject || '—'}</div>
                    </th>
                    <td data-label="Login">
                      <div className="font-mono text-xs font-bold text-blue-700">{u.username}</div>
                      <div className="text-xs text-slate-500">{u.phone || 'No phone'}</div>
                    </td>
                    <td data-label="Role">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                          u.role === 'admin'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td data-label="Classes">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {u.assigned_classes || 'All'}
                      </span>
                    </td>
                    <td data-label="Status">
                      {u.is_active ? (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td data-label="Actions">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          aria-label={`Edit ${u.full_name}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u)}
                          aria-label={`Delete ${u.full_name}`}
                          className="inline-flex items-center rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : subTab === 'portal' ? (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* CMS Form */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Website Branding & Hero Content (CMS)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Change school name, hero headline, academic year, or open/close online admissions anytime.
            </p>

            <form onSubmit={handleSaveCms} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cms-name" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    School Name
                  </label>
                  <input
                    id="cms-name"
                    type="text"
                    value={cmsForm.schoolName}
                    onChange={(e) => setCmsForm((p) => ({ ...p, schoolName: e.target.value }))}
                    className="svn-input"
                  />
                </div>
                <div>
                  <label htmlFor="cms-year" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Academic Session
                  </label>
                  <input
                    id="cms-year"
                    type="text"
                    value={cmsForm.academicYear}
                    onChange={(e) => setCmsForm((p) => ({ ...p, academicYear: e.target.value }))}
                    className="svn-input"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cms-address" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Campus Address / Domain Label
                  </label>
                  <input
                    id="cms-address"
                    type="text"
                    value={cmsForm.campusAddress}
                    onChange={(e) => setCmsForm((p) => ({ ...p, campusAddress: e.target.value }))}
                    className="svn-input"
                  />
                </div>
                <div>
                  <label htmlFor="cms-phone" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Office Helpline Phone
                  </label>
                  <input
                    id="cms-phone"
                    type="tel"
                    value={cmsForm.schoolPhone}
                    onChange={(e) => setCmsForm((p) => ({ ...p, schoolPhone: e.target.value }))}
                    className="svn-input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cms-badge" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Hero Top Badge
                </label>
                <input
                  id="cms-badge"
                  type="text"
                  value={cmsForm.heroBadge}
                  onChange={(e) => setCmsForm((p) => ({ ...p, heroBadge: e.target.value }))}
                  className="svn-input"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cms-hero-title" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Hero Main Title
                  </label>
                  <input
                    id="cms-hero-title"
                    type="text"
                    value={cmsForm.heroTitle}
                    onChange={(e) => setCmsForm((p) => ({ ...p, heroTitle: e.target.value }))}
                    className="svn-input"
                  />
                </div>
                <div>
                  <label htmlFor="cms-hero-sub" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Hero Subtitle
                  </label>
                  <input
                    id="cms-hero-sub"
                    type="text"
                    value={cmsForm.heroSubtitle}
                    onChange={(e) => setCmsForm((p) => ({ ...p, heroSubtitle: e.target.value }))}
                    className="svn-input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cms-hero-desc" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Welcome Description
                </label>
                <textarea
                  id="cms-hero-desc"
                  value={cmsForm.heroDescription}
                  onChange={(e) => setCmsForm((p) => ({ ...p, heroDescription: e.target.value }))}
                  className="svn-input"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cms-principal-name" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Principal Name
                  </label>
                  <input
                    id="cms-principal-name"
                    type="text"
                    value={cmsForm.principalName}
                    onChange={(e) => setCmsForm((p) => ({ ...p, principalName: e.target.value }))}
                    className="svn-input"
                  />
                </div>
                <div>
                  <label htmlFor="cms-affiliation" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Affiliation / Board Badge
                  </label>
                  <input
                    id="cms-affiliation"
                    type="text"
                    value={cmsForm.affiliationInfo}
                    onChange={(e) => setCmsForm((p) => ({ ...p, affiliationInfo: e.target.value }))}
                    className="svn-input"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cms-principal-msg" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Principal&apos;s Message (Shown on Public Website)
                </label>
                <textarea
                  id="cms-principal-msg"
                  value={cmsForm.principalMessage}
                  onChange={(e) => setCmsForm((p) => ({ ...p, principalMessage: e.target.value }))}
                  className="svn-input"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="cms-est" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Established Year
                  </label>
                  <input
                    id="cms-est"
                    type="text"
                    value={cmsForm.establishedYear}
                    onChange={(e) => setCmsForm((p) => ({ ...p, establishedYear: e.target.value }))}
                    className="svn-input"
                  />
                </div>
                <div>
                  <label htmlFor="cms-timings" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    School Timings
                  </label>
                  <input
                    id="cms-timings"
                    type="text"
                    value={cmsForm.schoolTimings}
                    onChange={(e) => setCmsForm((p) => ({ ...p, schoolTimings: e.target.value }))}
                    className="svn-input"
                  />
                </div>
                <div>
                  <label htmlFor="cms-map" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Google Map URL
                  </label>
                  <input
                    id="cms-map"
                    type="url"
                    value={cmsForm.googleMapUrl}
                    onChange={(e) => setCmsForm((p) => ({ ...p, googleMapUrl: e.target.value }))}
                    className="svn-input"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-sm font-bold text-blue-900">
                <input
                  type="checkbox"
                  checked={cmsForm.admissionsOpen}
                  onChange={(e) => setCmsForm((p) => ({ ...p, admissionsOpen: e.target.checked }))}
                  className="h-4 w-4 accent-blue-700"
                />
                <span>Online Admissions Open (Public Form Active)</span>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{saving ? 'Saving...' : 'Save Website Content'}</span>
              </button>
            </form>
          </section>

          {/* Admin Password Change */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 h-fit">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-blue-700" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">Change Admin Password</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Update your personal Admin login password at any time.
            </p>

            <form onSubmit={handleChangeAdminPassword} className="mt-5 space-y-4">
              <div>
                <label htmlFor="adm-cur-pw" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Current Password
                </label>
                <input
                  id="adm-cur-pw"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                  className="svn-input"
                />
              </div>
              <div>
                <label htmlFor="adm-new-pw" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  New Password (min 6 chars)
                </label>
                <input
                  id="adm-new-pw"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                  className="svn-input"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Update Admin Password</span>
              </button>
            </form>
          </section>
        </div>
      ) : (
        <div className="space-y-8">
          {/* 1-Click Academic Year Class Promotion */}
          <section className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-6 shadow-xs">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="h-5 w-5 text-indigo-700" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">1-Click Academic Year Class Promotion</h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Move all students from one class to the next class at the end of the session.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <select
                value={promoteForm.fromClass}
                onChange={(e) => setPromoteForm((p) => ({ ...p, fromClass: e.target.value }))}
                className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold"
              >
                {ALL_CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <span className="text-sm font-bold text-slate-500">→</span>
              <select
                value={promoteForm.toClass}
                onChange={(e) => setPromoteForm((p) => ({ ...p, toClass: e.target.value }))}
                className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold"
              >
                {ALL_CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm(`Promote ALL students in ${promoteForm.fromClass} to ${promoteForm.toClass}?`)) return;
                  const res = await api.promoteStudents(promoteForm);
                  setBanner(`Promoted ${res.promotedCount} student(s) from ${promoteForm.fromClass} to ${promoteForm.toClass}.`);
                  onDataChanged?.();
                }}
                className="min-h-11 rounded-xl bg-indigo-700 px-5 text-xs font-bold text-white hover:bg-indigo-800"
              >
                Promote Class Now
              </button>
            </div>
          </section>

          <div className="grid gap-8 lg:grid-cols-12">
            {/* Public Fee Structure Editor */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">Public Class-Wise Fee Chart</h2>
              <p className="text-xs text-slate-500">Changes appear live on the Public Website Fee Structure table.</p>
              <div className="table-wrapper">
                <table className="svn-table">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Tuition (₹/mo)</th>
                      <th>Annual (₹)</th>
                      <th>Lab (₹)</th>
                      <th>Save</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feeStructures.map((row) => (
                      <tr key={row.id}>
                        <th className="text-xs font-bold">{row.class_name}</th>
                        <td>
                          <input
                            type="number"
                            value={row.monthly_tuition}
                            onChange={(e) =>
                              setFeeStructures((prev) =>
                                prev.map((r) => (r.id === row.id ? { ...r, monthly_tuition: Number(e.target.value) } : r))
                              )
                            }
                            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            value={row.annual_charges}
                            onChange={(e) =>
                              setFeeStructures((prev) =>
                                prev.map((r) => (r.id === row.id ? { ...r, annual_charges: Number(e.target.value) } : r))
                              )
                            }
                            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            value={row.computer_lab_fee}
                            onChange={(e) =>
                              setFeeStructures((prev) =>
                                prev.map((r) => (r.id === row.id ? { ...r, computer_lab_fee: Number(e.target.value) } : r))
                              )
                            }
                            className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.updateFeeStructure(row.id, {
                                monthlyTuition: row.monthly_tuition,
                                annualCharges: row.annual_charges,
                                computerLabFee: row.computer_lab_fee,
                                ageCriteria: row.age_criteria,
                              });
                              setBanner(`Updated fee chart for ${row.class_name}.`);
                              onDataChanged?.();
                            }}
                            className="rounded-lg bg-blue-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-800"
                          >
                            Save
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Campus Gallery Manager */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 space-y-4 h-fit">
              <h2 className="font-display text-lg font-bold text-slate-900">Campus Gallery & Events</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.createGallery(galleryForm);
                  setGalleryForm({ title: '', category: 'Campus', description: '', imageUrl: '', eventDate: '' });
                  setBanner('Added event to Public Campus Gallery!');
                  await loadAll();
                  onDataChanged?.();
                }}
                className="space-y-3"
              >
                <input type="text" required placeholder="Event / Photo Title" value={galleryForm.title} onChange={(e) => setGalleryForm((p) => ({ ...p, title: e.target.value }))} className="svn-input" />
                <div className="grid gap-2 sm:grid-cols-2">
                  <select value={galleryForm.category} onChange={(e) => setGalleryForm((p) => ({ ...p, category: e.target.value }))} className="svn-input">
                    <option value="Campus">Campus</option>
                    <option value="Academics">Academics</option>
                    <option value="Sports">Sports</option>
                    <option value="Achievements">Achievements</option>
                  </select>
                  <input type="date" value={galleryForm.eventDate} onChange={(e) => setGalleryForm((p) => ({ ...p, eventDate: e.target.value }))} className="svn-input" />
                </div>
                <div className="space-y-2">
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-3 py-2.5 text-xs font-bold text-blue-800 hover:bg-blue-50">
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          const img = new Image();
                          img.onload = () => {
                            const maxW = 1000;
                            const scale = img.width > maxW ? maxW / img.width : 1;
                            const canvas = document.createElement('canvas');
                            canvas.width = Math.round(img.width * scale);
                            canvas.height = Math.round(img.height * scale);
                            const ctx = canvas.getContext('2d');
                            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                            const compressed = canvas.toDataURL('image/jpeg', 0.78);
                            setGalleryForm((p) => ({ ...p, imageUrl: compressed }));
                          };
                          img.src = String(reader.result || '');
                        };
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                    />
                    <span>📷 Upload Photo from Phone / PC</span>
                  </label>

                  {galleryForm.imageUrl?.startsWith('data:image/') ? (
                    <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-2">
                      <img src={galleryForm.imageUrl} alt="Preview" className="h-12 w-12 rounded-lg object-cover border border-slate-200" />
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="font-bold text-emerald-900">✓ Photo ready to upload</p>
                        <p className="text-[11px] text-emerald-700">Auto-compressed for fast loading</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setGalleryForm((p) => ({ ...p, imageUrl: '' }))}
                        className="rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <input type="url" placeholder="Or paste Image URL (optional)" value={galleryForm.imageUrl} onChange={(e) => setGalleryForm((p) => ({ ...p, imageUrl: e.target.value }))} className="svn-input" />
                  )}
                </div>
                <textarea placeholder="Short description..." value={galleryForm.description} onChange={(e) => setGalleryForm((p) => ({ ...p, description: e.target.value }))} className="svn-input" />
                <button type="submit" className="min-h-11 w-full rounded-xl bg-blue-700 px-4 text-xs font-bold text-white hover:bg-blue-800">
                  + Add Gallery Item
                </button>
              </form>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                {galleryItems.map((g) => (
                  <div key={g.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900">{g.title}</p>
                      <p className="text-[11px] text-slate-500">{g.category} • {g.event_date}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteGallery(g.id);
                        await loadAll();
                      }}
                      aria-label={`Delete ${g.title}`}
                      className="rounded-lg border border-red-200 p-1 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Add / Edit Staff Modal */}
      <ModalDialog
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        titleId="staff-modal-title"
        title={editingUser ? `Edit Staff: ${editingUser.full_name}` : 'Add Teacher / Staff Account'}
        subtitle="Set login username, password, and assigned classes."
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-name" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Full Name *
              </label>
              <input
                id="staff-name"
                type="text"
                required
                placeholder="e.g. Sunita Verma"
                value={userForm.fullName}
                onChange={(e) => setUserForm((p) => ({ ...p, fullName: e.target.value }))}
                className="svn-input"
              />
            </div>

            <div>
              <label htmlFor="staff-role" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Role *
              </label>
              <select
                id="staff-role"
                value={userForm.role}
                onChange={(e) => setUserForm((p) => ({ ...p, role: e.target.value }))}
                className="svn-input"
              >
                <option value="teacher">Teacher</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-username" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Username *
              </label>
              <input
                id="staff-username"
                type="text"
                required
                disabled={Boolean(editingUser)}
                placeholder="e.g. teacher3"
                value={userForm.username}
                onChange={(e) => setUserForm((p) => ({ ...p, username: e.target.value }))}
                className="svn-input font-mono disabled:bg-slate-100"
              />
            </div>

            <div>
              <label htmlFor="staff-phone" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Phone / WhatsApp
              </label>
              <input
                id="staff-phone"
                type="tel"
                placeholder="+91 98111 10003"
                value={userForm.phone}
                onChange={(e) => setUserForm((p) => ({ ...p, phone: e.target.value }))}
                className="svn-input"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-subject" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Subject / Designation
              </label>
              <input
                id="staff-subject"
                type="text"
                placeholder="e.g. Class 6 Teacher"
                value={userForm.subject}
                onChange={(e) => setUserForm((p) => ({ ...p, subject: e.target.value }))}
                className="svn-input"
              />
            </div>

            <div>
              <label htmlFor="staff-pw" className="mb-1 block text-xs font-bold uppercase text-slate-600">
                {editingUser ? 'Reset Password (optional)' : 'Login Password *'}
              </label>
              <input
                id="staff-pw"
                type="password"
                required={!editingUser}
                minLength={editingUser ? undefined : 6}
                placeholder={editingUser ? 'Leave blank to keep unchanged' : 'Min 6 characters'}
                value={userForm.password}
                onChange={(e) => setUserForm((p) => ({ ...p, password: e.target.value }))}
                className="svn-input"
              />
            </div>
          </div>

          {userForm.role === 'teacher' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-600">Assigned Classes</span>
                <label className="flex items-center gap-1.5 text-xs font-bold text-blue-700">
                  <input
                    type="checkbox"
                    checked={userForm.allClasses}
                    onChange={(e) =>
                      setUserForm((p) => ({
                        ...p,
                        allClasses: e.target.checked,
                        assignedClasses: e.target.checked ? [] : p.assignedClasses,
                      }))
                    }
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>All Classes</span>
                </label>
              </div>
              {!userForm.allClasses && (
                <div className="flex flex-wrap gap-1.5">
                  {ALL_CLASSES.map((cls) => {
                    const active = userForm.assignedClasses.includes(cls);
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => toggleClassChip(cls)}
                        aria-pressed={active}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                          active
                            ? 'bg-blue-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                        }`}
                      >
                        {cls}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={userForm.isActive}
              onChange={(e) => setUserForm((p) => ({ ...p, isActive: e.target.checked }))}
              className="h-4 w-4 accent-blue-700"
            />
            <span>Account Active (can log in)</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Saving...' : editingUser ? 'Save Staff Changes' : 'Create Account'}</span>
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
