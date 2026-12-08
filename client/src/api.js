const API_BASE = '/api';

// Clear any legacy localStorage token so session remains strictly HttpOnly cookie-bound
try {
  localStorage.removeItem('svn_crm_token');
} catch {
  // ignore storage failures
}

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  overview: () => request('/overview'),
  getPublicPortal: () => request('/public/portal'),

  // Auth
  getMe: () => request('/auth/me'),
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  changePassword: (payload) =>
    request('/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }),
  requestParentForgotPassword: (mobile) =>
    request('/auth/parent-forgot-password/request', {
      method: 'POST',
      body: JSON.stringify({ mobile }),
    }),
  resetParentPassword: (payload) =>
    request('/auth/parent-forgot-password/reset', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // CRM Admin: Users & Role Visibility Permissions
  getCrmUsers: () => request('/crm/users'),
  createCrmUser: (payload) =>
    request('/crm/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateCrmUser: (id, payload) =>
    request(`/crm/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCrmUser: (id) => request(`/crm/users/${id}`, { method: 'DELETE' }),
  getCrmPermissions: () => request('/crm/permissions'),
  updateCrmPermissions: (role, payload) =>
    request(`/crm/permissions/${role}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // School Settings (UPI & WhatsApp & CMS)
  getSettings: () => request('/settings'),
  updateSettings: (payload) =>
    request('/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  testWhatsApp: (payload) =>
    request('/settings/test-whatsapp', { method: 'POST', body: JSON.stringify(payload) }),

  // Admissions
  getAdmissions: () => request('/admissions'),
  submitAdmission: (payload) =>
    request('/admissions', { method: 'POST', body: JSON.stringify(payload) }),
  updateAdmission: (id, payload) =>
    request(`/admissions/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  updateAdmissionStatus: (id, status) =>
    request(`/admissions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  enrollAdmission: (id, payload = {}) =>
    request(`/admissions/${id}/enroll`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteAdmission: (id) => request(`/admissions/${id}`, { method: 'DELETE' }),

  // Students Directory
  getStudents: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.className) qs.set('className', params.className);
    if (params.search) qs.set('search', params.search);
    if (params.gender && params.gender !== 'All') qs.set('gender', params.gender);
    if (params.category && params.category !== 'All') qs.set('category', params.category);
    const q = qs.toString();
    return request(`/students${q ? `?${q}` : ''}`);
  },
  createStudent: (payload) =>
    request('/students', { method: 'POST', body: JSON.stringify(payload) }),
  updateStudent: (id, payload) =>
    request(`/students/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteStudent: (id) => request(`/students/${id}`, { method: 'DELETE' }),

  // Fees
  getFees: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    const q = qs.toString();
    return request(`/fees${q ? `?${q}` : ''}`);
  },
  createFee: (payload) =>
    request('/fees', { method: 'POST', body: JSON.stringify(payload) }),
  updateFee: (id, payload) =>
    request(`/fees/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteFee: (id) => request(`/fees/${id}`, { method: 'DELETE' }),
  sendFeeReminder: (id) => request(`/fees/${id}/remind`, { method: 'POST' }),
  sendAllDueReminders: () => request('/fees/remind-due', { method: 'POST' }),
  runFeeScheduler: (ignoreCooldown = false) =>
    request('/fees/run-scheduler', {
      method: 'POST',
      body: JSON.stringify({ ignoreCooldown }),
    }),
  payFee: (id, upiTxnRef) =>
    request(`/fees/${id}/pay`, { method: 'POST', body: JSON.stringify({ upiTxnRef }) }),

  // Holidays & Sunday Guard
  getHolidays: (month = '') =>
    request(`/holidays${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  checkHoliday: (date) =>
    request(`/holidays/check?date=${encodeURIComponent(date)}`),
  toggleSundayRule: (enabled) =>
    request('/holidays/sunday-rule', { method: 'PATCH', body: JSON.stringify({ enabled }) }),
  createHoliday: (payload) =>
    request('/holidays', { method: 'POST', body: JSON.stringify(payload) }),
  deleteHoliday: (id) => request(`/holidays/${id}`, { method: 'DELETE' }),

  // Attendance
  getMyChildrenAttendance: () => request('/attendance/my-children'),
  getAttendance: (className, date) =>
    request(`/attendance?className=${encodeURIComponent(className)}&date=${encodeURIComponent(date)}`),
  getAbsentees: (date) =>
    request(`/attendance/absentees?date=${encodeURIComponent(date)}`),
  markAbsent: (payload) =>
    request('/attendance/mark-absent', { method: 'POST', body: JSON.stringify(payload) }),
  markPresent: (studentId, date) =>
    request('/attendance/mark-present', { method: 'POST', body: JSON.stringify({ studentId, date }) }),
  saveAttendance: (date, records) =>
    request('/attendance', { method: 'POST', body: JSON.stringify({ date, records }) }),
  sendAbsentAlerts: (date, className) =>
    request('/attendance/send-absent-alerts', {
      method: 'POST',
      body: JSON.stringify({ date, className }),
    }),

  // Results
  lookupResult: (rollNo) => request(`/results?rollNo=${encodeURIComponent(rollNo)}`),
  getAllResults: () => request('/results'),
  saveResult: (studentId, payload) =>
    request(`/results/${studentId}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // Notices
  getNotices: () => request('/notices'),
  createNotice: (payload) =>
    request('/notices', { method: 'POST', body: JSON.stringify(payload) }),
  updateNotice: (id, payload) =>
    request(`/notices/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteNotice: (id) => request(`/notices/${id}`, { method: 'DELETE' }),

  // WhatsApp Automation Logs & Live WhatsApp Web
  getWhatsappLogs: () => request('/whatsapp-logs'),
  getWaWebStatus: () => request('/whatsapp-web/status'),
  connectWaWeb: (payload = {}) =>
    request('/whatsapp-web/connect', { method: 'POST', body: JSON.stringify(payload) }),
  disconnectWaWeb: (payload = {}) =>
    request('/whatsapp-web/disconnect', { method: 'POST', body: JSON.stringify(payload) }),
  sendCustomWhatsApp: (payload) =>
    request('/whatsapp/send-custom', { method: 'POST', body: JSON.stringify(payload) }),

  // Homework & Timetable
  getHomework: (className = '') =>
    request(`/homework${className ? `?className=${encodeURIComponent(className)}` : ''}`),
  createHomework: (payload) =>
    request('/homework', { method: 'POST', body: JSON.stringify(payload) }),
  deleteHomework: (id) => request(`/homework/${id}`, { method: 'DELETE' }),

  getTimetable: (className = '') =>
    request(`/timetable${className ? `?className=${encodeURIComponent(className)}` : ''}`),
  createTimetable: (payload) =>
    request('/timetable', { method: 'POST', body: JSON.stringify(payload) }),
  deleteTimetable: (id) => request(`/timetable/${id}`, { method: 'DELETE' }),

  // Leave Requests
  getLeaves: () => request('/leaves'),
  createLeave: (payload) =>
    request('/leaves', { method: 'POST', body: JSON.stringify(payload) }),
  reviewLeave: (id, payload) =>
    request(`/leaves/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Transport Routes
  getTransport: () => request('/transport'),
  createTransport: (payload) =>
    request('/transport', { method: 'POST', body: JSON.stringify(payload) }),
  deleteTransport: (id) => request(`/transport/${id}`, { method: 'DELETE' }),
  assignStudentTransport: (studentId, transportRouteId) =>
    request(`/students/${studentId}/transport`, {
      method: 'PATCH',
      body: JSON.stringify({ transportRouteId }),
    }),

  // Gallery, Fee Structures & Promotion
  getGallery: () => request('/gallery'),
  createGallery: (payload) =>
    request('/gallery', { method: 'POST', body: JSON.stringify(payload) }),
  deleteGallery: (id) => request(`/gallery/${id}`, { method: 'DELETE' }),

  getFeeStructures: () => request('/fee-structures'),
  updateFeeStructure: (id, payload) =>
    request(`/fee-structures/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  promoteStudents: (payload) =>
    request('/crm/promote-students', { method: 'POST', body: JSON.stringify(payload) }),

  // Firebase Firestore Hybrid Sync
  getFirebaseStatus: () => request('/firebase/status'),
  syncFirebase: () => request('/firebase/sync', { method: 'POST' }),

  // Mobile PWA Push Notifications
  getVapidPublicKey: () => request('/push/vapid-public-key'),
  subscribePush: (subscription) =>
    request('/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription }) }),
  unsubscribePush: (endpoint) =>
    request('/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint }) }),
};
