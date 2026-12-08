import fs from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { getSchoolSettings } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const logoPath = path.resolve(__dirname, '../../logo.jpeg');

function drawHeaderLogo(doc) {
  if (!fs.existsSync(logoPath)) return 48;
  // White circular badge for crisp school emblem inside blue banner
  doc.circle(78, 54, 30).fill('#FFFFFF');
  doc.save();
  doc.circle(78, 54, 28).clip();
  doc.image(logoPath, 50, 26, { width: 56, height: 56 });
  doc.restore();
  return 120;
}

/**
 * Renders an official Fee Receipt PDF into any writable stream.
 */
async function renderFeeReceiptPdf(writable, invoice, student) {
  const settings = await getSchoolSettings();
  const schoolName = (settings?.school_name || 'SVN PUBLIC SCHOOL').toUpperCase();
  const schoolTagline = settings?.school_tagline || 'Affiliated Senior Secondary School • Automated Smart Campus Portal';
  const doc = new PDFDocument({ size: 'A4', margin: 48 });

  doc.pipe(writable);

  // Header Banner
  doc.rect(0, 0, doc.page.width, 108).fill('#1E40AF');
  const textX = drawHeaderLogo(doc);
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(20)
    .text(schoolName, textX, 30);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#DBEAFE')
    .text(schoolTagline, textX, 56, { width: doc.page.width - textX - 170 });
  doc
    .font('Helvetica-Bold')
    .fontSize(10.5)
    .fillColor('#FFFFFF')
    .text('OFFICIAL FEE RECEIPT', textX, 78);

  // Paid Badge
  doc.roundedRect(doc.page.width - 156, 36, 108, 34, 6).fill('#10B981');
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(12)
    .text('PAID / VERIFIED', doc.page.width - 156, 47, { width: 108, align: 'center' });

  // Receipt Meta Box
  let y = 132;
  doc.roundedRect(48, y, doc.page.width - 96, 74, 8).fillAndStroke('#F8FAFC', '#CBD5E1');
  doc.fillColor('#475569').font('Helvetica-Bold').fontSize(9);
  doc.text('RECEIPT NO', 64, y + 14);
  doc.text('BILLING MONTH', 220, y + 14);
  doc.text('PAYMENT DATE', 370, y + 14);

  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11);
  doc.text(invoice.receipt_no || `REC-SVN-${invoice.id}`, 64, y + 30);
  doc.text(invoice.billing_month, 220, y + 30);
  const paidDate = invoice.paid_at ? new Date(invoice.paid_at).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
  doc.text(paidDate, 370, y + 30);

  doc.fillColor('#64748B').font('Helvetica').fontSize(9);
  doc.text(`UPI / Transaction Ref: ${invoice.upi_txn_ref || 'ONLINE-UPI-AUTO'}`, 64, y + 52);

  // Student Details
  y = 228;
  doc.fillColor('#1E3A8A').font('Helvetica-Bold').fontSize(12).text('Student Information', 48, y);
  y += 18;
  doc.roundedRect(48, y, doc.page.width - 96, 86, 8).stroke('#E2E8F0');

  doc.fillColor('#475569').font('Helvetica').fontSize(9.5);
  doc.text('Student Name:', 64, y + 16);
  doc.text('Roll Number:', 64, y + 38);
  doc.text('Parent / Guardian:', 64, y + 60);

  doc.text('Class & Section:', 310, y + 16);
  doc.text('Admission No:', 310, y + 38);
  doc.text('Parent WhatsApp:', 310, y + 60);

  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10);
  doc.text(student.student_name, 160, y + 16);
  doc.text(student.roll_no, 160, y + 38);
  doc.text(student.parent_name, 160, y + 60);

  doc.text(`${student.class_name} - ${student.section}`, 415, y + 16);
  doc.text(student.admission_no, 415, y + 38);
  doc.text(student.parent_whatsapp, 415, y + 60);

  // Fee Breakdown Table
  y = 356;
  doc.fillColor('#1E3A8A').font('Helvetica-Bold').fontSize(12).text('Fee Particulars', 48, y);
  y += 18;

  // Table Header
  doc.rect(48, y, doc.page.width - 96, 30).fill('#1E40AF');
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(10);
  doc.text('Description', 64, y + 10);
  doc.text('Amount (INR)', doc.page.width - 170, y + 10, { width: 106, align: 'right' });

  y += 30;
  const tuition = Math.round(invoice.amount * 0.85);
  const smartPortal = invoice.amount - tuition;

  const rows = [
    [`Monthly Tuition Fee (${invoice.billing_month})`, `Rs. ${tuition.toLocaleString('en-IN')}.00`],
    ['Smart Lab & Campus Facilities Fee', `Rs. ${smartPortal.toLocaleString('en-IN')}.00`],
  ];

  rows.forEach(([desc, amt], idx) => {
    doc.rect(48, y, doc.page.width - 96, 32).fillAndStroke(idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC', '#E2E8F0');
    doc.fillColor('#0F172A').font('Helvetica').fontSize(10);
    doc.text(desc, 64, y + 10);
    doc.text(amt, doc.page.width - 170, y + 10, { width: 106, align: 'right' });
    y += 32;
  });

  // Total Row
  doc.rect(48, y, doc.page.width - 96, 36).fill('#EFF6FF');
  doc.rect(48, y, doc.page.width - 96, 36).stroke('#93C5FD');
  doc.fillColor('#1E3A8A').font('Helvetica-Bold').fontSize(11);
  doc.text('Total Amount Paid', 64, y + 12);
  doc.text(`Rs. ${invoice.amount.toLocaleString('en-IN')}.00`, doc.page.width - 170, y + 12, {
    width: 106,
    align: 'right',
  });

  // Footer
  y += 72;
  doc
    .fillColor('#64748B')
    .font('Helvetica')
    .fontSize(9)
    .text(
      'This is an electronically generated receipt issued automatically by the SVN Public School Smart Portal and sent via WhatsApp. No physical signature is required.',
      48,
      y,
      { width: doc.page.width - 96, align: 'left' }
    );

  doc
    .fillColor('#1E40AF')
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .text('SVN Public School Accounts Office • svnpublic.school', 48, doc.page.height - 64, {
      align: 'center',
      width: doc.page.width - 96,
    });

  doc.end();
}

function safeFilenamePart(value, fallback = 'doc') {
  const cleaned = String(value || '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

/**
 * Streams a crisp official Fee Receipt PDF for the configured school.
 */
export async function streamFeeReceiptPdf(res, invoice, student) {
  res.setHeader('Content-Type', 'application/pdf');
  const rollPart = safeFilenamePart(student.roll_no, 'student');
  const monthPart = safeFilenamePart(invoice.billing_month, 'fee');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="SVN_Fee_Receipt_${rollPart}_${monthPart}.pdf"`
  );
  await renderFeeReceiptPdf(res, invoice, student);
}

/**
 * Builds an official Fee Receipt PDF as a Buffer (for WhatsApp document delivery).
 */
export function buildFeeReceiptPdfBuffer(invoice, student) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const stream = new PassThrough();
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
    renderFeeReceiptPdf(stream, invoice, student).catch(reject);
  });
}

/**
 * Streams a crisp official Annual Report Card PDF for SVN Public School.
 */
export async function streamReportCardPdf(res, result, student) {
  const settings = await getSchoolSettings();
  const schoolName = (settings?.school_name || 'SVN PUBLIC SCHOOL').toUpperCase();
  const schoolTagline = settings?.school_tagline || 'Senior Secondary Affiliated Institution • Academic Excellence Portal';
  const doc = new PDFDocument({ size: 'A4', margin: 48 });

  res.setHeader('Content-Type', 'application/pdf');
  const rollPart = safeFilenamePart(student.roll_no, 'student');
  const yearPart = safeFilenamePart(result.academic_year, 'year');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="SVN_Report_Card_${rollPart}_${yearPart}.pdf"`
  );

  doc.pipe(res);

  // Header Banner
  doc.rect(0, 0, doc.page.width, 110).fill('#1E40AF');
  const textX = drawHeaderLogo(doc);
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(20)
    .text(schoolName, textX, 28);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#DBEAFE')
    .text(schoolTagline, textX, 54, { width: doc.page.width - textX - 170 });
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor('#FFFFFF')
    .text(`${result.exam_name.toUpperCase()} REPORT CARD (${result.academic_year})`, textX, 78);

  // Result Pill
  const passed = result.status === 'PASS';
  doc.roundedRect(doc.page.width - 156, 36, 108, 34, 6).fill(passed ? '#10B981' : '#EF4444');
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(12)
    .text(`${result.status} (${result.percentage}%)`, doc.page.width - 156, 47, {
      width: 108,
      align: 'center',
    });

  // Student Profile Box
  let y = 132;
  doc.roundedRect(48, y, doc.page.width - 96, 86, 8).fillAndStroke('#F8FAFC', '#CBD5E1');
  doc.fillColor('#475569').font('Helvetica').fontSize(9.5);
  doc.text('Student Name:', 64, y + 16);
  doc.text('Roll Number:', 64, y + 38);
  doc.text('Parent Name:', 64, y + 60);

  doc.text('Class & Section:', 315, y + 16);
  doc.text('Admission No:', 315, y + 38);
  doc.text('Academic Year:', 315, y + 60);

  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10.5);
  doc.text(student.student_name, 160, y + 16);
  doc.text(student.roll_no, 160, y + 38);
  doc.text(student.parent_name, 160, y + 60);

  doc.text(`${student.class_name} - ${student.section}`, 420, y + 16);
  doc.text(student.admission_no, 420, y + 38);
  doc.text(result.academic_year, 420, y + 60);

  // Marks Table
  y = 244;
  doc.fillColor('#1E3A8A').font('Helvetica-Bold').fontSize(12).text('Subject-Wise Performance', 48, y);
  y += 18;

  const tableWidth = doc.page.width - 96;
  doc.rect(48, y, tableWidth, 30).fill('#1E40AF');
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(10);
  doc.text('Subject', 64, y + 10);
  doc.text('Max Marks', 270, y + 10, { width: 70, align: 'center' });
  doc.text('Marks Obtained', 355, y + 10, { width: 90, align: 'center' });
  doc.text('Grade', 460, y + 10, { width: 65, align: 'center' });

  y += 30;
  const subjects = JSON.parse(result.subjects_json);
  subjects.forEach((subj, idx) => {
    doc.rect(48, y, tableWidth, 32).fillAndStroke(idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC', '#E2E8F0');
    doc.fillColor('#0F172A').font('Helvetica').fontSize(10.5);
    doc.text(subj.subject, 64, y + 10);
    doc.text(String(subj.max), 270, y + 10, { width: 70, align: 'center' });
    doc.font('Helvetica-Bold').text(String(subj.marks), 355, y + 10, { width: 90, align: 'center' });
    doc.fillColor('#1E40AF').text(subj.grade, 460, y + 10, { width: 65, align: 'center' });
    y += 32;
  });

  // Grand Total Row
  doc.rect(48, y, tableWidth, 36).fill('#EFF6FF');
  doc.rect(48, y, tableWidth, 36).stroke('#93C5FD');
  doc.fillColor('#1E3A8A').font('Helvetica-Bold').fontSize(11);
  doc.text('Grand Total', 64, y + 12);
  doc.text(String(result.max_marks), 270, y + 12, { width: 70, align: 'center' });
  doc.text(String(result.total_marks), 355, y + 12, { width: 90, align: 'center' });
  doc.text(result.grade, 460, y + 12, { width: 65, align: 'center' });

  // Summary Banner
  y += 56;
  doc.roundedRect(48, y, tableWidth, 56, 8).fillAndStroke('#F0FDF4', '#86EFAC');
  doc.fillColor('#166534').font('Helvetica-Bold').fontSize(12);
  doc.text(`Result Status: ${result.status}   •   Overall Percentage: ${result.percentage}%   •   Grade: ${result.grade}`, 64, y + 21);

  // Signatures
  y += 110;
  doc.moveTo(64, y).lineTo(200, y).stroke('#94A3B8');
  doc.moveTo(doc.page.width - 200, y).lineTo(doc.page.width - 64, y).stroke('#94A3B8');

  doc.fillColor('#475569').font('Helvetica-Bold').fontSize(9.5);
  doc.text('Class Teacher', 64, y + 8, { width: 136, align: 'center' });
  doc.text('Principal, SVN Public School', doc.page.width - 200, y + 8, { width: 136, align: 'center' });

  doc
    .fillColor('#64748B')
    .font('Helvetica')
    .fontSize(8.5)
    .text(
      'Generated digitally by SVN Public School Smart Portal • Verify with Roll No at svnpublic.school/results',
      48,
      doc.page.height - 60,
      { width: tableWidth, align: 'center' }
    );

  doc.end();
}
