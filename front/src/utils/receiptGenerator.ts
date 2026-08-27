import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { ReceiptData, PayrollReceiptData, ExpenseVoucherData, InvoicePdfData } from '@/types/receipt';
import { currencyDecimals } from '@/utils/currency';
import { toProxiedUrl } from '@/lib/mediaProxy';

export const generateReceiptPDF = async (receiptData: ReceiptData): Promise<Blob> => {
  const lineItems = receiptData.feeItems || [];
  const subtotal = receiptData.subtotalAmount ?? lineItems.reduce((sum, item) => sum + (item.amount || 0), 0);
  const discountAmount = receiptData.discountAmount ?? 0;
  const effectiveAmount = receiptData.totalAmount ?? receiptData.amount ?? Math.max(0, subtotal - discountAmount);
  const currencyLabel = receiptData.config.currencySymbol || receiptData.config.currency || 'BHD';
  const isAdvance = receiptData.feeMonths && receiptData.feeMonths.length > 1;
  const monthCount = isAdvance ? receiptData.feeMonths!.length : 1;
  const decimals = currencyDecimals(receiptData.config.currency || currencyLabel);
  const money = (value: number) => `${currencyLabel} ${(value || 0).toFixed(decimals)}`;
  const isIncomeReceipt = receiptData.receiptType === 'income';
  const receiptTitle = isIncomeReceipt ? 'INCOME RECEIPT' : 'FEE RECEIPT';
  const partyHeading = isIncomeReceipt ? 'Received From' : 'Student Details';
  const itemColumnLabel = isIncomeReceipt ? 'Description' : 'Fee Item';

  // Create a temporary container for the receipt
  const container = document.createElement('div');
  container.style.position = 'absolute';
  container.style.left = '-9999px';
  container.style.top = '-9999px';
  container.style.width = '800px';
  container.style.backgroundColor = 'white';
  
  const origin = window.location.origin;
  const academyLogoSrc = `${origin}/bill.png`;
  const saveTreeLogoSrc = `${origin}/tree.png`;

  // Create the receipt HTML
  container.innerHTML = `
    <div style="max-width: 800px; margin: 0 auto; background: white; padding: 36px 40px 40px; font-family: Arial, sans-serif;">
      <!-- Header: 3-column layout with logos on sides -->
      <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #1a3a6e; padding-bottom: 20px; margin-bottom: 8px;">
        <!-- Left logo: Friends Academy -->
        <div style="flex-shrink: 0;">
          <img src="${academyLogoSrc}" alt="Friends Academy" style="height: 90px; width: auto; display: block;">
        </div>
        <!-- Center: School Info -->
        <div style="text-align: center; flex: 1; padding: 0 20px;">
          ${receiptData.config.logo ? `<img src="${toProxiedUrl(receiptData.config.logo)}" alt="School Logo" style="height: 48px; margin: 0 auto 8px; display: block; object-fit: contain;">` : ''}
          <h1 style="font-size: 22px; font-weight: bold; color: #1a3a6e; margin: 0 0 5px 0; letter-spacing: 0.5px;">${receiptData.config.schoolName}</h1>
          <p style="color: #555; font-size: 13px; line-height: 1.5; margin: 0 0 4px 0;">${receiptData.config.address}</p>
          ${receiptData.config.website ? `<p style="font-size: 13px; color: #555; margin: 3px 0 0 0;">Website: ${receiptData.config.website}</p>` : ''}
        </div>

      </div>

      <!-- Receipt Title Bar -->
      <div style="background: #1a3a6e; color: white; text-align: center; padding: 10px 16px; border-radius: 4px; margin-bottom: 20px;">
        <h2 style="font-size: 18px; font-weight: 700; margin: 0 0 6px 0; letter-spacing: 1px;">${receiptTitle}</h2>
        <div style="display: flex; justify-content: space-between; font-size: 13px; opacity: 0.95;">
          <span>Receipt No: <strong>${receiptData.receiptNo}</strong></span>
          <span>Date: <strong>${new Date(receiptData.paymentDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</strong></span>
        </div>
      </div>

      ${receiptData.status === 'cancelled' ? `
      <div style="margin-bottom: 20px; padding: 12px 16px; border: 1px solid #dc2626; background: #fef2f2; border-radius: 6px; color: #991b1b;">
        <div style="font-size: 15px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;">&#9888; Cancelled Receipt</div>
        <div style="font-size: 13px; margin-top: 5px;">This payment was cancelled${receiptData.cancelledAt ? ` on ${new Date(receiptData.cancelledAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}` : ''}${receiptData.cancellationReason ? `: ${receiptData.cancellationReason}` : '.'}</div>
      </div>
      ` : ''}

      <!-- Student & Payment Details -->
      <div style="margin-bottom: 20px;">
        <div style="padding: 16px; background: #f0f4fb; border-radius: 8px; border-left: 4px solid #1a3a6e;">
          <h3 style="font-weight: 700; color: #1a3a6e; margin: 0 0 12px 0; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px;">${partyHeading}</h3>
          <div style="font-size: 14px; line-height: 1.8;">
            <div><span style="color: #666;">Name:</span> <strong>${receiptData.studentName}</strong></div>
            <div><span style="color: #666;">Class:</span> <strong>${receiptData.class}</strong></div>
            <div><span style="color: #666;">Admission No:</span> <strong>${receiptData.admissionNo}</strong></div>
            ${receiptData.academicYear ? `<div><span style="color: #666;">Academic Year:</span> <strong>${receiptData.academicYear}</strong></div>` : ''}
            ${isAdvance
              ? `<div><span style="color: #666;">Payment Period:</span> <strong>${receiptData.feeMonths![0]} → ${receiptData.feeMonths![receiptData.feeMonths!.length - 1]} (${monthCount} months)</strong></div>`
              : receiptData.feeMonth
                ? `<div><span style="color: #666;">Month:</span> <strong>${receiptData.feeMonth}</strong></div>`
                : ''
            }
          </div>
        </div>
      </div>

      ${lineItems.length > 0 ? `
      <div style="margin-bottom: 20px; border: 1px solid #d1d9ea; border-radius: 8px; overflow: hidden;">
        <div style="display: grid; grid-template-columns: 1fr 130px; background: #1a3a6e; padding: 11px 16px; font-size: 13px; font-weight: 700; color: #ffffff; letter-spacing: 0.3px;">
          <div>${itemColumnLabel}</div>
          <div style="text-align: right;">Amount</div>
        </div>
        ${isAdvance ? `
        <!-- Advance: show per-month breakdown header -->
        <div style="padding: 8px 16px; background: #e8f0fe; font-size: 12px; color: #1a3a6e; font-weight: 600; border-top: 1px solid #d1d9ea;">
          Per Month Breakdown (applies to each of ${monthCount} months)
        </div>
        ` : ''}
        ${lineItems.map((item, idx) => `
          <div style="display: grid; grid-template-columns: 1fr 130px; padding: 11px 16px; font-size: 14px; border-top: 1px solid #e8eef7; background: ${idx % 2 === 0 ? '#ffffff' : '#f7f9fd'};">
            <div>${item.title}${item.transportDistanceGroup ? ` <span style=\"color: #6b7280; font-size: 12px;\">(${item.transportDistanceGroup})</span>` : ''}</div>
            <div style="text-align: right; font-weight: 600;">${money(item.amount)}</div>
          </div>
        `).join('')}
        ${isAdvance ? `
        <!-- Monthly subtotal row -->
        <div style="display: grid; grid-template-columns: 1fr 130px; padding: 10px 16px; font-size: 13px; font-weight: 600; color: #1a3a6e; border-top: 1px solid #d1d9ea; background: #f0f4fb;">
          <div>Monthly Total × ${monthCount} months</div>
          <div style="text-align: right;">${currencyLabel} ${subtotal.toFixed(3)} × ${monthCount}</div>
        </div>
        ` : ''}
        <div style="display: grid; grid-template-columns: 1fr 130px; padding: 13px 16px; background: #1a3a6e; font-size: 15px; font-weight: 700; color: white; border-top: 2px solid #12296b;">
          <div>TOTAL</div>
          <div style="text-align: right;">${currencyLabel} ${effectiveAmount.toFixed(3)}</div>
        </div>
      </div>
      ` : ''}

      <!-- Amount in Words -->
      <div style="margin-bottom: 20px; padding: 13px 16px; border: 1px solid #d1d9ea; border-radius: 8px; background: #f7f9fd;">
        <div style="font-size: 13px; color: #555; text-transform: uppercase; font-weight: 600; letter-spacing: 0.5px; margin-bottom: 4px;">Amount in Words</div>
        <div style="font-size: 14px; font-weight: 600; color: #1a3a6e;">
          ${currencyLabel} ${effectiveAmount.toLocaleString(undefined, { minimumFractionDigits: 3 })} Only
        </div>
      </div>

      ${receiptData.remarks ? `
      <!-- Remarks -->
      <div style="margin-bottom: 20px; padding: 12px 16px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px;">
        <div style="font-size: 13px; color: #92400e; font-weight: 600; margin-bottom: 3px; text-transform: uppercase; letter-spacing: 0.4px;">Remarks</div>
        <div style="font-size: 14px; color: #333;">${receiptData.remarks}</div>
      </div>
      ` : ''}

      ${receiptData.config.taxNumber ? `
      <!-- Tax Information -->
      <div style="margin-bottom: 20px; font-size: 13px; color: #555; padding: 10px 16px; border: 1px solid #e5e7eb; border-radius: 6px;">
        <div>Tax Number: <strong>${receiptData.config.taxNumber}</strong></div>
        ${receiptData.config.registrationNumber ? `<div style="margin-top: 3px;">Registration Number: <strong>${receiptData.config.registrationNumber}</strong></div>` : ''}
      </div>
      ` : ''}

      <!-- Signature Section -->
      <div style="display: flex; justify-content: flex-end; align-items: flex-end; margin: 40px 0 20px 0;">
        <div style="text-align: center;">
          ${receiptData.config.authorisedSignature ? `<img src="${toProxiedUrl(receiptData.config.authorisedSignature)}" alt="" style="height: 46px; max-width: 160px; object-fit: contain; margin: 0 auto 4px; display: block;">` : ''}
          <div style="border-top: 1px solid #666; width: 140px; margin-bottom: 8px;"></div>
          <span style="font-size: 13px; color: #666;">Authorized Signature</span>
        </div>
      </div>

      <!-- Footer -->
      <div style="text-align: center; border-top: 2px solid #1a3a6e; padding-top: 14px; margin-top: 4px;">
        ${receiptData.config.footerText ? `<p style="font-size: 13px; color: #555; font-style: italic; margin: 0 0 6px 0;">${receiptData.config.footerText}</p>` : ''}
        <p style="font-size: 11px; color: #999; margin: 0;">
          This is a computer generated receipt and does not require a physical signature.
        </p>
      </div>

      <!-- Bottom right: Save Trees logo -->
      <div style="display: flex; justify-content: flex-end; margin-top: 10px;">
        <img src="${saveTreeLogoSrc}" alt="Save Trees Protect Nature" style="width: 44px; height: 44px; object-fit: contain; display: block; opacity: 0.85;">
      </div>
    </div>
  `;

  document.body.appendChild(container);

  try {
    // Generate canvas from HTML
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff'
    });

    // Create PDF
    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgData = canvas.toDataURL('image/png');
    
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    
    // Return as blob
    return pdf.output('blob');
  } finally {
    // Clean up
    document.body.removeChild(container);
  }
};

export const downloadReceipt = async (receiptData: ReceiptData) => {
  try {
    const pdfBlob = await generateReceiptPDF(receiptData);
    
    // Build a human-readable filename: StudentName_AdmissionNo_MonYear.pdf
    const studentSlug = receiptData.studentName.trim().replace(/\s+/g, '_');
    const admissionSlug = (receiptData.admissionNo || '').trim();
    const paymentDate = new Date(receiptData.paymentDate);
    const monthYear = receiptData.feeMonths && receiptData.feeMonths.length > 1
      ? `${receiptData.feeMonths[0].substring(0, 3)}_to_${receiptData.feeMonths[receiptData.feeMonths.length - 1].substring(0, 3)}`
      : paymentDate.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).replace(' ', '_');
    const fileName = `${studentSlug}_${admissionSlug}_${monthYear}.pdf`;

    // Create download link
    const url = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    
    // Trigger download
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    // Clean up
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Error generating receipt:', error);
    throw new Error('Something went wrong while generating the receipt.');
  }
};

export const shareReceipt = async (receiptData: ReceiptData) => {
  try {
    const pdfBlob = await generateReceiptPDF(receiptData);

    const studentSlug = receiptData.studentName.trim().replace(/\s+/g, '_');
    const admissionSlug = receiptData.admissionNo.trim();
    const paymentDate = new Date(receiptData.paymentDate);
    const monthYear = paymentDate.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }).replace(' ', '_');
    const fileName = `${studentSlug}_${admissionSlug}_${monthYear}.pdf`;

    // Use Web Share API if supported (works on mobile for WhatsApp sharing)
    if (navigator.canShare && navigator.share) {
      const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Fee Receipt - ${receiptData.studentName}`,
          text: `Fee receipt for ${receiptData.studentName} (${receiptData.receiptNo})`,
        });
        return;
      }
    }

    // Fallback: download the file
    const url = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (error: any) {
    // User cancelled share — not an error
    if (error?.name === 'AbortError') return;
    console.error('Error sharing receipt:', error);
    throw new Error('Something went wrong while sharing the receipt.');
  }
};

export const generatePayrollReceiptPDF = async (data: PayrollReceiptData): Promise<Blob> => {
  const currency = data.config.currencySymbol || data.config.currency || 'BHD';
  const netSalary = data.netSalary;

  const container = document.createElement('div');
  container.style.position = 'absolute';
  container.style.left = '-9999px';
  container.style.top = '-9999px';
  container.style.width = '800px';
  container.style.backgroundColor = 'white';

  const origin = window.location.origin;
  const academyLogoSrc = `${origin}/bill.png`;
  const saveTreeLogoSrc = `${origin}/tree.png`;

  const payDateFormatted = data.paymentDate
    ? new Date(data.paymentDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';

  const salaryRows = [
    { label: 'Basic Salary', amount: data.basicSalary, color: '#111827' },
    { label: 'Allowances', amount: data.allowances, color: '#15803d' },
    { label: 'Deductions', amount: -data.deductions, color: '#dc2626' },
  ];

  container.innerHTML = `
    <div style="max-width: 800px; margin: 0 auto; background: white; padding: 36px 40px 40px; font-family: Arial, sans-serif;">

      <!-- Header -->
      <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #1a3a6e; padding-bottom: 20px; margin-bottom: 8px;">
        <div style="flex-shrink: 0;">
          <img src="${academyLogoSrc}" alt="Logo" style="height: 90px; width: auto; display: block;">
        </div>
        <div style="text-align: center; flex: 1; padding: 0 20px;">
          ${data.config.logo ? `<img src="${toProxiedUrl(data.config.logo)}" alt="School Logo" style="height: 48px; margin: 0 auto 8px; display: block; object-fit: contain;">` : ''}
          <h1 style="font-size: 22px; font-weight: bold; color: #1a3a6e; margin: 0 0 5px 0; letter-spacing: 0.5px;">${data.config.schoolName}</h1>
          <p style="color: #555; font-size: 13px; line-height: 1.5; margin: 0 0 4px 0;">${data.config.address}</p>
          ${data.config.website ? `<p style="font-size: 13px; color: #555; margin: 3px 0 0 0;">Website: ${data.config.website}</p>` : ''}
        </div>
      </div>

      <!-- Title Bar -->
      <div style="background: #1a3a6e; color: white; text-align: center; padding: 10px 16px; border-radius: 4px; margin-bottom: 20px;">
        <h2 style="font-size: 18px; font-weight: 700; margin: 0 0 6px 0; letter-spacing: 1px;">SALARY SLIP</h2>
        <div style="display: flex; justify-content: space-between; font-size: 13px; opacity: 0.95;">
          <span>Ref No: <strong>${data.receiptNo}</strong></span>
          <span>Period: <strong>${data.month} ${data.year}</strong></span>
          <span>Payment Date: <strong>${payDateFormatted}</strong></span>
        </div>
      </div>

      <!-- Employee Details -->
      <div style="margin-bottom: 20px;">
        <div style="padding: 16px; background: #f0f4fb; border-radius: 8px; border-left: 4px solid #1a3a6e;">
          <h3 style="font-weight: 700; color: #1a3a6e; margin: 0 0 12px 0; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px;">Employee Details</h3>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; font-size: 14px; line-height: 1.8;">
            <div><span style="color: #666;">Name:</span> <strong>${data.staffName}</strong></div>
            ${data.employeeId ? `<div><span style="color: #666;">Employee ID:</span> <strong>${data.employeeId}</strong></div>` : '<div></div>'}
            ${data.designation ? `<div><span style="color: #666;">Designation:</span> <strong>${data.designation}</strong></div>` : ''}
            ${data.department ? `<div><span style="color: #666;">Department:</span> <strong>${data.department}</strong></div>` : ''}
            <div><span style="color: #666;">Payment Method:</span> <strong>${data.paymentMethod === 'bank' ? 'Bank Transfer' : 'Cash'}</strong></div>
            <div><span style="color: #666;">Status:</span> <strong style="text-transform: capitalize;">${data.status}</strong></div>
          </div>
        </div>
      </div>

      <!-- Salary Breakdown -->
      <div style="margin-bottom: 20px; border: 1px solid #d1d9ea; border-radius: 8px; overflow: hidden;">
        <div style="display: grid; grid-template-columns: 1fr 160px; background: #1a3a6e; padding: 11px 16px; font-size: 13px; font-weight: 700; color: #ffffff; letter-spacing: 0.3px;">
          <div>Earnings / Deductions</div>
          <div style="text-align: right;">Amount (${currency})</div>
        </div>
        ${salaryRows.map((row, idx) => `
          <div style="display: grid; grid-template-columns: 1fr 160px; padding: 11px 16px; font-size: 14px; border-top: 1px solid #e8eef7; background: ${idx % 2 === 0 ? '#ffffff' : '#f7f9fd'};">
            <div>${row.label}</div>
            <div style="text-align: right; font-weight: 600; color: ${row.color};">${row.amount < 0 ? `- ${currency} ${Math.abs(row.amount).toFixed(3)}` : `${currency} ${row.amount.toFixed(3)}`}</div>
          </div>
        `).join('')}
        <div style="display: grid; grid-template-columns: 1fr 160px; padding: 13px 16px; background: #1a3a6e; font-size: 15px; font-weight: 700; color: white; border-top: 2px solid #12296b;">
          <div>NET SALARY</div>
          <div style="text-align: right;">${currency} ${netSalary.toFixed(3)}</div>
        </div>
      </div>

      ${data.deductions > 0 && data.deductionDescription ? `
      <!-- Deduction Note -->
      <div style="margin-bottom: 20px; padding: 11px 16px; border: 1px solid #f3cccc; border-radius: 8px; background: #fdf2f2;">
        <div style="font-size: 12px; color: #b91c1c; text-transform: uppercase; font-weight: 600; letter-spacing: 0.5px; margin-bottom: 4px;">Deduction Note</div>
        <div style="font-size: 14px; color: #333;">${data.deductionDescription}</div>
      </div>
      ` : ''}

      <!-- Amount in Words -->
      <div style="margin-bottom: 20px; padding: 13px 16px; border: 1px solid #d1d9ea; border-radius: 8px; background: #f7f9fd;">
        <div style="font-size: 13px; color: #555; text-transform: uppercase; font-weight: 600; letter-spacing: 0.5px; margin-bottom: 4px;">Net Salary in Words</div>
        <div style="font-size: 14px; font-weight: 600; color: #1a3a6e;">${currency} ${netSalary.toLocaleString(undefined, { minimumFractionDigits: 3 })} Only</div>
      </div>

      <!-- Signature -->
      <div style="display: flex; justify-content: space-between; align-items: flex-end; margin: 40px 0 20px 0;">
        <div style="text-align: center;">
          <div style="border-top: 1px solid #666; width: 140px; margin-bottom: 8px;"></div>
          <span style="font-size: 13px; color: #666;">Employee Signature</span>
        </div>
        <div style="text-align: center;">
          ${data.config.authorisedSignature ? `<img src="${toProxiedUrl(data.config.authorisedSignature)}" alt="" style="height: 46px; max-width: 160px; object-fit: contain; margin: 0 auto 4px; display: block;">` : ''}
          <div style="border-top: 1px solid #666; width: 140px; margin-bottom: 8px;"></div>
          <span style="font-size: 13px; color: #666;">Authorized Signature</span>
        </div>
      </div>

      <!-- Footer -->
      <div style="text-align: center; border-top: 2px solid #1a3a6e; padding-top: 14px; margin-top: 4px;">
        ${data.config.footerText ? `<p style="font-size: 13px; color: #555; font-style: italic; margin: 0 0 6px 0;">${data.config.footerText}</p>` : ''}
        <p style="font-size: 11px; color: #999; margin: 0;">This is a computer generated salary slip and does not require a physical signature.</p>
      </div>

      <div style="display: flex; justify-content: flex-end; margin-top: 10px;">
        <img src="${saveTreeLogoSrc}" alt="Save Trees" style="width: 44px; height: 44px; object-fit: contain; display: block; opacity: 0.85;">
      </div>
    </div>
  `;

  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff'
    });

    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgData = canvas.toDataURL('image/png');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

    return pdf.output('blob');
  } finally {
    document.body.removeChild(container);
  }
};

export const downloadPayrollReceipt = async (data: PayrollReceiptData) => {
  try {
    const pdfBlob = await generatePayrollReceiptPDF(data);
    const staffSlug = data.staffName.trim().replace(/\s+/g, '_');
    const fileName = `SalarySlip_${staffSlug}_${data.month}_${data.year}.pdf`;

    const url = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Error generating payroll receipt:', error);
    throw new Error('Something went wrong while generating the salary slip.');
  }
};

export const generateExpenseVoucherPDF = async (data: ExpenseVoucherData): Promise<Blob> => {
  const currency = data.config.currencySymbol || data.config.currency || 'BHD';

  const container = document.createElement('div');
  container.style.position = 'absolute';
  container.style.left = '-9999px';
  container.style.top = '-9999px';
  container.style.width = '800px';
  container.style.backgroundColor = 'white';

  const origin = window.location.origin;
  const academyLogoSrc = `${origin}/bill.png`;
  const saveTreeLogoSrc = `${origin}/tree.png`;

  const dateFormatted = new Date(data.date).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric'
  });

  const periodLabel = data.month && data.year
    ? `${data.month} ${data.year}`
    : data.month || (data.year ? String(data.year) : '');

  container.innerHTML = `
    <div style="max-width: 800px; margin: 0 auto; background: white; padding: 36px 40px 40px; font-family: Arial, sans-serif;">

      <!-- Header -->
      <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #1a3a6e; padding-bottom: 20px; margin-bottom: 8px;">
        <div style="flex-shrink: 0;">
          <img src="${academyLogoSrc}" alt="Logo" style="height: 90px; width: auto; display: block;">
        </div>
        <div style="text-align: center; flex: 1; padding: 0 20px;">
          ${data.config.logo ? `<img src="${toProxiedUrl(data.config.logo)}" alt="Logo" style="height: 48px; margin: 0 auto 8px; display: block; object-fit: contain;">` : ''}
          <h1 style="font-size: 22px; font-weight: bold; color: #1a3a6e; margin: 0 0 5px 0; letter-spacing: 0.5px;">${data.config.schoolName}</h1>
          <p style="color: #555; font-size: 13px; line-height: 1.5; margin: 0 0 4px 0;">${data.config.address}</p>
          ${data.config.website ? `<p style="font-size: 13px; color: #555; margin: 3px 0 0 0;">Website: ${data.config.website}</p>` : ''}
        </div>
      </div>

      <!-- Title Bar -->
      <div style="background: #1a3a6e; color: white; text-align: center; padding: 10px 16px; border-radius: 4px; margin-bottom: 20px; margin-top: 8px;">
        <h2 style="font-size: 18px; font-weight: 700; margin: 0 0 6px 0; letter-spacing: 1px;">PAYMENT VOUCHER</h2>
        <div style="display: flex; justify-content: space-between; font-size: 13px; opacity: 0.95;">
          <span>Voucher No: <strong>${data.voucherNo}</strong></span>
          ${periodLabel ? `<span>Period: <strong>${periodLabel}</strong></span>` : ''}
          <span>Date: <strong>${dateFormatted}</strong></span>
        </div>
      </div>

      <!-- Expense Details -->
      <div style="margin-bottom: 20px; border: 1px solid #d1d9ea; border-radius: 8px; overflow: hidden;">
        <div style="display: grid; grid-template-columns: 180px 1fr; background: #1a3a6e; padding: 11px 16px; font-size: 13px; font-weight: 700; color: #ffffff; letter-spacing: 0.3px;">
          <div>Field</div>
          <div>Details</div>
        </div>
        <div style="display: grid; grid-template-columns: 180px 1fr; padding: 11px 16px; font-size: 14px; border-top: 1px solid #e8eef7; background: #ffffff;">
          <div style="color: #666; font-weight: 600;">Category</div>
          <div style="text-transform: uppercase; font-weight: 500;">${data.category}</div>
        </div>
        <div style="display: grid; grid-template-columns: 180px 1fr; padding: 11px 16px; font-size: 14px; border-top: 1px solid #e8eef7; background: #f7f9fd;">
          <div style="color: #666; font-weight: 600;">Description</div>
          <div>${data.description}</div>
        </div>
        <div style="display: grid; grid-template-columns: 180px 1fr; padding: 11px 16px; font-size: 14px; border-top: 1px solid #e8eef7; background: #ffffff;">
          <div style="color: #666; font-weight: 600;">Payment Method</div>
          <div style="text-transform: uppercase;">${data.paymentMethod === 'bank' ? 'Bank Transfer' : 'Cash'}</div>
        </div>
        <div style="display: grid; grid-template-columns: 180px 1fr; padding: 11px 16px; font-size: 14px; border-top: 1px solid #e8eef7; background: #f7f9fd;">
          <div style="color: #666; font-weight: 600;">Approved By</div>
          <div>${data.approvedBy}</div>
        </div>
        ${data.remarks ? `
        <div style="display: grid; grid-template-columns: 180px 1fr; padding: 11px 16px; font-size: 14px; border-top: 1px solid #e8eef7; background: #ffffff;">
          <div style="color: #666; font-weight: 600;">Remarks</div>
          <div>${data.remarks}</div>
        </div>
        ` : ''}
        <div style="display: grid; grid-template-columns: 180px 1fr; padding: 13px 16px; background: #1a3a6e; font-size: 15px; font-weight: 700; color: white; border-top: 2px solid #12296b;">
          <div>TOTAL AMOUNT</div>
          <div>${currency} ${data.amount.toFixed(3)}</div>
        </div>
      </div>

      <!-- Amount in Words -->
      <div style="margin-bottom: 20px; padding: 13px 16px; border: 1px solid #d1d9ea; border-radius: 8px; background: #f7f9fd;">
        <div style="font-size: 13px; color: #555; text-transform: uppercase; font-weight: 600; letter-spacing: 0.5px; margin-bottom: 4px;">Amount in Words</div>
        <div style="font-size: 14px; font-weight: 600; color: #1a3a6e;">${currency} ${data.amount.toLocaleString(undefined, { minimumFractionDigits: 3 })} Only</div>
      </div>

      <!-- Signatures -->
      <div style="display: flex; justify-content: space-between; align-items: flex-end; margin: 40px 0 20px 0;">
        <div style="text-align: center;">
          <div style="border-top: 1px solid #666; width: 140px; margin-bottom: 8px;"></div>
          <span style="font-size: 13px; color: #666;">Prepared By</span>
        </div>
        <div style="text-align: center;">
          <div style="border-top: 1px solid #666; width: 140px; margin-bottom: 8px;"></div>
          <span style="font-size: 13px; color: #666;">Verified By</span>
        </div>
        <div style="text-align: center;">
          ${data.config.authorisedSignature ? `<img src="${toProxiedUrl(data.config.authorisedSignature)}" alt="" style="height: 46px; max-width: 160px; object-fit: contain; margin: 0 auto 4px; display: block;">` : ''}
          <div style="border-top: 1px solid #666; width: 140px; margin-bottom: 8px;"></div>
          <span style="font-size: 13px; color: #666;">Authorized Signatory</span>
        </div>
      </div>

      <!-- Footer -->
      <div style="text-align: center; border-top: 2px solid #1a3a6e; padding-top: 14px; margin-top: 4px;">
        ${data.config.footerText ? `<p style="font-size: 13px; color: #555; font-style: italic; margin: 0 0 6px 0;">${data.config.footerText}</p>` : ''}
        <p style="font-size: 11px; color: #999; margin: 0;">This is a computer generated voucher and does not require a physical signature.</p>
      </div>

      <div style="display: flex; justify-content: flex-end; margin-top: 10px;">
        <img src="${saveTreeLogoSrc}" alt="Save Trees" style="width: 44px; height: 44px; object-fit: contain; display: block; opacity: 0.85;">
      </div>
    </div>
  `;

  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff'
    });

    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgData = canvas.toDataURL('image/png');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);

    return pdf.output('blob');
  } finally {
    document.body.removeChild(container);
  }
};

export const downloadExpenseVoucher = async (data: ExpenseVoucherData) => {
  try {
    const pdfBlob = await generateExpenseVoucherPDF(data);
    const fileName = `Voucher-${data.voucherNo}.pdf`;

    const url = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Error generating expense voucher:', error);
    throw new Error('Something went wrong while generating the voucher.');
  }
};

export const shareExpenseVoucher = async (data: ExpenseVoucherData) => {
  try {
    const pdfBlob = await generateExpenseVoucherPDF(data);
    const fileName = `Voucher-${data.voucherNo}.pdf`;

    // Use Web Share API if supported (works on mobile for WhatsApp sharing)
    if (navigator.canShare && navigator.share) {
      const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Expense Voucher - ${data.voucherNo}`,
          text: `Expense voucher ${data.voucherNo} - ${data.description}`,
        });
        return;
      }
    }

    // Fallback: download the file
    const url = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (error: any) {
    // User cancelled share — not an error
    if (error?.name === 'AbortError') return;
    console.error('Error sharing expense voucher:', error);
    throw new Error('Something went wrong while sharing the voucher.');
  }
};

export const shareExpenseVouchers = async (dataList: ExpenseVoucherData[]) => {
  try {
    const files: File[] = [];
    for (const data of dataList) {
      const pdfBlob = await generateExpenseVoucherPDF(data);
      files.push(new File([pdfBlob], `Voucher-${data.voucherNo}.pdf`, { type: 'application/pdf' }));
    }

    // Use Web Share API if supported (works on mobile for WhatsApp sharing)
    if (navigator.canShare && navigator.share && navigator.canShare({ files })) {
      await navigator.share({
        files,
        title: 'Expense Vouchers',
        text: `${files.length} expense voucher${files.length > 1 ? 's' : ''}`,
      });
      return;
    }

    // Fallback: download each voucher individually
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  } catch (error: any) {
    // User cancelled share — not an error
    if (error?.name === 'AbortError') return;
    console.error('Error sharing expense vouchers:', error);
    throw new Error('Something went wrong while sharing the vouchers.');
  }
};

const formatInvoiceDate = (value: string | Date) =>
  new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

const invoiceStatusLabel = (status: InvoicePdfData['status']) => {
  if (status === 'paid') return 'PAID';
  if (status === 'cancelled') return 'CANCELLED';
  return 'ISSUED';
};

export const generateInvoicePDF = async (data: InvoicePdfData): Promise<Blob> => {
  const currencyLabel = data.config.currencySymbol || data.config.currency || 'BHD';
  const decimals = currencyDecimals(data.config.currency || currencyLabel);
  const money = (value: number) => `${currencyLabel} ${(value || 0).toFixed(decimals)}`;
  const amountPaid = data.amountPaid ?? 0;
  const balanceDue = data.balanceDue ?? Math.max(0, (data.totalAmount || 0) - amountPaid);
  const displayStatus = data.status === 'issued' && new Date(data.dueDate) < new Date(new Date().toDateString())
    ? 'OVERDUE'
    : invoiceStatusLabel(data.status);

  const container = document.createElement('div');
  container.style.position = 'absolute';
  container.style.left = '-9999px';
  container.style.top = '-9999px';
  container.style.width = '800px';
  container.style.backgroundColor = 'white';

  const origin = window.location.origin;
  const academyLogoSrc = `${origin}/bill.png`;
  const saveTreeLogoSrc = `${origin}/tree.png`;
  const classLabel = data.divisionName ? `${data.className} - ${data.divisionName}` : data.className;

  container.innerHTML = `
    <div style="max-width: 800px; margin: 0 auto; background: white; padding: 36px 40px 40px; font-family: Arial, sans-serif;">
      <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #1a3a6e; padding-bottom: 20px; margin-bottom: 8px;">
        <div style="flex-shrink: 0;">
          <img src="${academyLogoSrc}" alt="Friends Academy" style="height: 90px; width: auto; display: block;">
        </div>
        <div style="text-align: center; flex: 1; padding: 0 20px;">
          ${data.config.logo ? `<img src="${toProxiedUrl(data.config.logo)}" alt="School Logo" style="height: 48px; margin: 0 auto 8px; display: block; object-fit: contain;">` : ''}
          <h1 style="font-size: 22px; font-weight: bold; color: #1a3a6e; margin: 0 0 5px 0; letter-spacing: 0.5px;">${data.config.schoolName}</h1>
          <p style="color: #555; font-size: 13px; line-height: 1.5; margin: 0 0 4px 0;">${data.config.address || ''}</p>
          ${data.config.phone || data.config.email ? `<p style="font-size: 13px; color: #555; margin: 3px 0 0 0;">${[data.config.phone, data.config.email].filter(Boolean).join(' · ')}</p>` : ''}
        </div>
      </div>

      <div style="background: #1a3a6e; color: white; text-align: center; padding: 10px 16px; border-radius: 4px; margin-bottom: 20px;">
        <h2 style="font-size: 18px; font-weight: 700; margin: 0 0 6px 0; letter-spacing: 1px;">INVOICE</h2>
        <div style="display: flex; justify-content: space-between; font-size: 13px; opacity: 0.95;">
          <span>Invoice No: <strong>${data.invoiceNo}</strong></span>
          <span>Status: <strong>${displayStatus}</strong></span>
        </div>
      </div>

      ${data.status === 'cancelled' ? `
      <div style="margin-bottom: 20px; padding: 12px 16px; border: 1px solid #dc2626; background: #fef2f2; border-radius: 6px; color: #991b1b;">
        <div style="font-size: 15px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;">Cancelled Invoice</div>
      </div>
      ` : ''}

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px;">
        <div style="padding: 16px; background: #f0f4fb; border-radius: 8px; border-left: 4px solid #1a3a6e;">
          <h3 style="font-weight: 700; color: #1a3a6e; margin: 0 0 12px 0; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px;">Student</h3>
          <div style="font-size: 14px; line-height: 1.8;">
            <div><span style="color: #666;">Name:</span> <strong>${data.studentName}</strong></div>
            <div><span style="color: #666;">Admission No:</span> <strong>${data.admissionNo}</strong></div>
            <div><span style="color: #666;">Class:</span> <strong>${classLabel}</strong></div>
            <div><span style="color: #666;">Academic Year:</span> <strong>${data.academicYear}</strong></div>
            <div><span style="color: #666;">Fee Month:</span> <strong>${data.feeMonth}</strong></div>
          </div>
        </div>
        <div style="padding: 16px; background: #f7f9fd; border-radius: 8px; border: 1px solid #d1d9ea;">
          <h3 style="font-weight: 700; color: #1a3a6e; margin: 0 0 12px 0; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px;">Dates</h3>
          <div style="font-size: 14px; line-height: 1.8;">
            <div><span style="color: #666;">Invoice Date:</span> <strong>${formatInvoiceDate(data.invoiceDate)}</strong></div>
            <div><span style="color: #666;">Due Date:</span> <strong>${formatInvoiceDate(data.dueDate)}</strong></div>
          </div>
        </div>
      </div>

      <div style="margin-bottom: 20px; border: 1px solid #d1d9ea; border-radius: 8px; overflow: hidden;">
        <div style="display: grid; grid-template-columns: 1fr 130px; background: #1a3a6e; padding: 11px 16px; font-size: 13px; font-weight: 700; color: #ffffff;">
          <div>Fee Item</div>
          <div style="text-align: right;">Amount</div>
        </div>
        ${(data.lineItems || []).map((item, idx) => `
          <div style="display: grid; grid-template-columns: 1fr 130px; padding: 11px 16px; font-size: 14px; border-top: 1px solid #e8eef7; background: ${idx % 2 === 0 ? '#ffffff' : '#f7f9fd'};">
            <div>${item.title}${item.transportDistanceGroup ? ` <span style="color: #6b7280; font-size: 12px;">(${item.transportDistanceGroup})</span>` : ''}</div>
            <div style="text-align: right; font-weight: 600;">${money(item.amount)}</div>
          </div>
        `).join('')}
        <div style="display: grid; grid-template-columns: 1fr 130px; padding: 10px 16px; font-size: 14px; border-top: 1px solid #d1d9ea; background: #f0f4fb;">
          <div>Subtotal</div>
          <div style="text-align: right; font-weight: 600;">${money(data.subtotal)}</div>
        </div>
        ${(data.discountAmount || 0) > 0 ? `
        <div style="display: grid; grid-template-columns: 1fr 130px; padding: 10px 16px; font-size: 14px; border-top: 1px solid #d1d9ea; color: #15803d;">
          <div>Discount${data.discountNote ? ` (${data.discountNote})` : ''}</div>
          <div style="text-align: right; font-weight: 600;">- ${money(data.discountAmount || 0)}</div>
        </div>
        ` : ''}
        <div style="display: grid; grid-template-columns: 1fr 130px; padding: 13px 16px; background: #1a3a6e; font-size: 15px; font-weight: 700; color: white;">
          <div>TOTAL DUE</div>
          <div style="text-align: right;">${money(data.totalAmount)}</div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; margin-bottom: 24px;">
        <div style="padding: 12px; border: 1px solid #d1d9ea; border-radius: 8px;">
          <div style="font-size: 11px; color: #666; text-transform: uppercase;">Amount Paid</div>
          <div style="font-size: 16px; font-weight: 700; margin-top: 4px;">${money(amountPaid)}</div>
        </div>
        <div style="padding: 12px; border: 1px solid #d1d9ea; border-radius: 8px;">
          <div style="font-size: 11px; color: #666; text-transform: uppercase;">Balance Due</div>
          <div style="font-size: 16px; font-weight: 700; margin-top: 4px;">${money(balanceDue)}</div>
        </div>
        <div style="padding: 12px; border: 1px solid #d1d9ea; border-radius: 8px;">
          <div style="font-size: 11px; color: #666; text-transform: uppercase;">Status</div>
          <div style="font-size: 16px; font-weight: 700; margin-top: 4px;">${displayStatus}</div>
        </div>
      </div>

      ${data.notes ? `<p style="font-size: 13px; color: #555; margin: 0 0 20px 0;">Notes: ${data.notes}</p>` : ''}

      <div style="text-align: center; border-top: 2px solid #1a3a6e; padding-top: 14px;">
        ${data.config.footerText ? `<p style="font-size: 13px; color: #555; font-style: italic; margin: 0 0 6px 0;">${data.config.footerText}</p>` : ''}
        <p style="font-size: 11px; color: #999; margin: 0;">This invoice is a billing snapshot and does not replace the payment receipt.</p>
      </div>
      <div style="display: flex; justify-content: flex-end; margin-top: 10px;">
        <img src="${saveTreeLogoSrc}" alt="Save Trees" style="width: 44px; height: 44px; object-fit: contain; display: block; opacity: 0.85;">
      </div>
    </div>
  `;

  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
    });

    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgData = canvas.toDataURL('image/png');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    return pdf.output('blob');
  } finally {
    document.body.removeChild(container);
  }
};

export const downloadInvoicePdf = async (data: InvoicePdfData) => {
  const pdfBlob = await generateInvoicePDF(data);
  const fileName = `${data.invoiceNo.replace(/\//g, '-')}.pdf`;
  const url = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const printInvoicePdf = async (data: InvoicePdfData) => {
  const pdfBlob = await generateInvoicePDF(data);
  const url = URL.createObjectURL(pdfBlob);
  const printWindow = window.open(url, '_blank');
  if (!printWindow) {
    URL.revokeObjectURL(url);
    throw new Error('Unable to open print window. Please allow pop-ups and try again.');
  }
  const revoke = () => URL.revokeObjectURL(url);
  printWindow.addEventListener('load', () => {
    printWindow.focus();
    printWindow.print();
  });
  setTimeout(revoke, 60_000);
};