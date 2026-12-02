const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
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

  // School Settings (UPI & WhatsApp)
  getSettings: () => request('/settings'),
  updateSettings: (payload) =>
    request('/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  testWhatsApp: (payload) =>
    request('/settings/test-whatsapp', { method: 'POST', body: JSON.stringify(payload) }),

  // Admissions
  getAdmissions: () => request('/admissions'),
  submitAdmission: (payload) =>
    request('/admissions', { method: 'POST', body: JSON.stringify(payload) }),
  updateAdmissionStatus: (id, status) =>
    request(`/admissions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  enrollAdmission: (id, payload = {}) =>
    request(`/admissions/${id}/enroll`, { method: 'POST', body: JSON.stringify(payload) }),

  // Students Directory
  getStudents: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.className) qs.set('className', params.className);
    if (params.search) qs.set('search', params.search);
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

  // Notices
  getNotices: () => request('/notices'),
  createNotice: (payload) =>
    request('/notices', { method: 'POST', body: JSON.stringify(payload) }),

  // WhatsApp Automation Logs
  getWhatsappLogs: () => request('/whatsapp-logs'),

  // Admin Passcode Verification
  verifyAdmin: (passcode) =>
    request('/admin/verify', { method: 'POST', body: JSON.stringify({ passcode }) }),
};
