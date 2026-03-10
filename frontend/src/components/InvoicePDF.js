import jsPDF from 'jspdf';
import 'jspdf-autotable';

// Company data (can be moved to config)
const COMPANY_DATA = {
  name: "EUROSISTEM SH.P.K",
  nipt: "L37315001F",
  address: "SHKODER",
  phone: "+355 69 XXX XXXX",
  email: "info@eurosistem.al"
};

// Bank accounts
const BANK_ACCOUNTS = [
  { bank: "RAIFFEISEN BANK", lek: "0000012345678", eur: "0000012345679" },
  { bank: "INTESA SANPAOLO", lek: "0000098765432", eur: "0000098765433" }
];

// Exchange rate (can be dynamic)
const EXCHANGE_RATE = 97.38;

/**
 * Generate PDF for Invoice, Draft, or Preventivo
 * @param {Object} data - Invoice/draft/preventivo data
 * @param {string} type - 'invoice' | 'draft' | 'preventivo'
 * @returns {jsPDF} - PDF document
 */
export const generateInvoicePDF = (data, type = 'invoice') => {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  let yPos = margin;
  
  // Document type labels
  const typeLabels = {
    invoice: { it: 'FATTURA', al: 'FATURE' },
    draft: { it: 'BOZZA FATTURA', al: 'FATURE DRAFT' },
    preventivo: { it: 'PREVENTIVO', al: 'OFERTE' }
  };
  
  // Header background
  doc.setFillColor(41, 128, 185);
  doc.rect(0, 0, pageWidth, 45, 'F');
  
  // Company name (seller)
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text(COMPANY_DATA.name, margin, yPos + 10);
  
  // Document type
  doc.setFontSize(14);
  doc.text(typeLabels[type]?.it || 'DOCUMENTO', pageWidth - margin, yPos + 10, { align: 'right' });
  
  // Company details
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  yPos += 18;
  doc.text(`NIPT: ${COMPANY_DATA.nipt}`, margin, yPos);
  doc.text(`Nr: ${data.number || 'N/A'}`, pageWidth - margin, yPos, { align: 'right' });
  yPos += 5;
  doc.text(`${COMPANY_DATA.address}`, margin, yPos);
  doc.text(`Data: ${data.date || new Date().toLocaleDateString('it-IT')}`, pageWidth - margin, yPos, { align: 'right' });
  yPos += 5;
  doc.text(`Tel: ${COMPANY_DATA.phone}`, margin, yPos);
  
  yPos = 55;
  
  // Client section
  doc.setTextColor(0, 0, 0);
  doc.setFillColor(240, 240, 240);
  doc.rect(margin, yPos, pageWidth - 2 * margin, 30, 'F');
  
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('CLIENTE / BLERESI:', margin + 3, yPos + 7);
  
  doc.setFont('helvetica', 'normal');
  doc.text(data.client_name || '-', margin + 3, yPos + 14);
  doc.setFontSize(9);
  doc.text(`Indirizzo: ${data.client_address || '-'}`, margin + 3, yPos + 20);
  doc.text(`P.IVA/NIPT: ${data.client_vat || '-'}`, margin + 3, yPos + 26);
  
  // Cantiere info (if applicable)
  if (data.cantiere_name) {
    doc.text(`Cantiere: ${data.cantiere_name}`, pageWidth / 2, yPos + 14);
  }
  
  yPos = 95;
  
  // Items table
  const tableColumns = [
    { header: 'Nr', dataKey: 'nr' },
    { header: 'FV/V', dataKey: 'type' },
    { header: 'Codice', dataKey: 'code' },
    { header: 'Descrizione', dataKey: 'description' },
    { header: 'U.M.', dataKey: 'unit' },
    { header: 'Qtà', dataKey: 'quantity' },
    { header: 'Prezzo\n(IVA incl.)', dataKey: 'unit_price' },
    { header: 'Totale\n(IVA incl.)', dataKey: 'total' }
  ];
  
  const tableData = (data.items || []).map((item, index) => ({
    nr: index + 1,
    type: item.item_type || 'FV',
    code: item.code || '-',
    description: item.description || '-',
    unit: item.unit || 'pz',
    quantity: item.quantity || 0,
    unit_price: `€${(item.unit_price || 0).toFixed(2)}`,
    total: `€${((item.quantity || 0) * (item.unit_price || 0)).toFixed(2)}`
  }));
  
  doc.autoTable({
    startY: yPos,
    head: [tableColumns.map(c => c.header)],
    body: tableData.map(row => tableColumns.map(c => row[c.dataKey])),
    headStyles: {
      fillColor: [41, 128, 185],
      textColor: [255, 255, 255],
      fontSize: 9,
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle'
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: 2
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },  // Nr
      1: { halign: 'center', cellWidth: 15 },  // FV/V
      2: { halign: 'center', cellWidth: 25 },  // Codice
      3: { cellWidth: 55 },                     // Descrizione
      4: { halign: 'center', cellWidth: 15 },  // U.M.
      5: { halign: 'right', cellWidth: 15 },   // Qtà
      6: { halign: 'right', cellWidth: 22 },   // Prezzo
      7: { halign: 'right', cellWidth: 25 }    // Totale
    },
    alternateRowStyles: {
      fillColor: [248, 248, 248]
    },
    margin: { left: margin, right: margin },
    didDrawPage: (data) => {
      // Footer on each page
      doc.setFontSize(8);
      doc.setTextColor(128, 128, 128);
      doc.text(`Pagina ${data.pageNumber}`, pageWidth / 2, doc.internal.pageSize.getHeight() - 10, { align: 'center' });
    }
  });
  
  yPos = doc.lastAutoTable.finalY + 10;
  
  // Totals section
  const totalsWidth = 80;
  const totalsX = pageWidth - margin - totalsWidth;
  
  // Calculate totals
  const subtotal = data.subtotal || (data.items || []).reduce((sum, item) => sum + (item.quantity * item.unit_price), 0);
  const taxRate = data.tax_rate || 22;
  const taxAmount = data.tax_amount || (subtotal * taxRate / 100);
  const total = data.total || (subtotal + taxAmount);
  const totalLek = total * EXCHANGE_RATE;
  
  // Totals box
  doc.setFillColor(240, 240, 240);
  doc.rect(totalsX, yPos, totalsWidth, 35, 'F');
  
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'normal');
  
  doc.text('Imponibile:', totalsX + 3, yPos + 8);
  doc.text(`€${subtotal.toFixed(2)}`, totalsX + totalsWidth - 3, yPos + 8, { align: 'right' });
  
  doc.text(`IVA (${taxRate}%):`, totalsX + 3, yPos + 16);
  doc.text(`€${taxAmount.toFixed(2)}`, totalsX + totalsWidth - 3, yPos + 16, { align: 'right' });
  
  doc.setDrawColor(41, 128, 185);
  doc.line(totalsX + 3, yPos + 20, totalsX + totalsWidth - 3, yPos + 20);
  
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('TOTALE EUR:', totalsX + 3, yPos + 28);
  doc.text(`€${total.toFixed(2)}`, totalsX + totalsWidth - 3, yPos + 28, { align: 'right' });
  
  // LEK total
  yPos += 40;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Kursi: 1 EUR = ${EXCHANGE_RATE} LEK`, totalsX + 3, yPos);
  doc.setFont('helvetica', 'bold');
  doc.text(`TOTALE LEK: ${totalLek.toFixed(2)} LEK`, totalsX + 3, yPos + 6);
  
  // Notes section (left side)
  const notesY = doc.lastAutoTable.finalY + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('NOTE:', margin, notesY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  
  const notes = data.notes || 'Validità offerta: 30 giorni dalla data di emissione.';
  const splitNotes = doc.splitTextToSize(notes, 90);
  doc.text(splitNotes, margin, notesY + 6);
  
  // Bank accounts section
  yPos = doc.lastAutoTable.finalY + 60;
  
  if (yPos < doc.internal.pageSize.getHeight() - 60) {
    doc.setFillColor(248, 248, 248);
    doc.rect(margin, yPos, pageWidth - 2 * margin, 30, 'F');
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('COORDINATE BANCARIE:', margin + 3, yPos + 7);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    let bankY = yPos + 14;
    BANK_ACCOUNTS.forEach(bank => {
      doc.text(`${bank.bank}: LEK: ${bank.lek} | EUR: ${bank.eur}`, margin + 3, bankY);
      bankY += 5;
    });
  }
  
  // Signature section
  yPos = doc.internal.pageSize.getHeight() - 40;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  
  // Left signature (seller)
  doc.text('VENDITORE / SHITESI:', margin, yPos);
  doc.line(margin, yPos + 15, margin + 60, yPos + 15);
  doc.text('Firma / Nenshkrim', margin, yPos + 20);
  
  // Right signature (buyer)
  doc.text('ACQUIRENTE / BLERESI:', pageWidth - margin - 60, yPos);
  doc.line(pageWidth - margin - 60, yPos + 15, pageWidth - margin, yPos + 15);
  doc.text('Firma / Nenshkrim', pageWidth - margin - 60, yPos + 20);
  
  return doc;
};

/**
 * Download PDF
 */
export const downloadInvoicePDF = (data, type = 'invoice', filename = null) => {
  const doc = generateInvoicePDF(data, type);
  const defaultFilename = `${type}_${data.number || 'documento'}.pdf`;
  doc.save(filename || defaultFilename);
};

/**
 * Open PDF in new tab
 */
export const previewInvoicePDF = (data, type = 'invoice') => {
  const doc = generateInvoicePDF(data, type);
  const pdfBlob = doc.output('blob');
  const pdfUrl = URL.createObjectURL(pdfBlob);
  window.open(pdfUrl, '_blank');
};

export default generateInvoicePDF;
