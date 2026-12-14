import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
type Row = Record<string, unknown>;

export function buildTableWorkbook(data: Row[]) {
  if (!data?.length) throw new Error('Tidak ada laporan untuk diekspor.');
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = Object.keys(data[0]).map(k => ({wch: Math.min(55, Math.max(k.length+2, ...data.slice(0,100).map(r=>String(r[k]??'').length+2)))}));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan');
  return wb;
}
export function exportTableToExcel(data: Row[], filename: string) {
  XLSX.writeFile(buildTableWorkbook(data), `${filename}.xlsx`);
}
export function buildTablePdf(data: Row[], columns: string[], title: string) {
  if (!data?.length) throw new Error('Tidak ada laporan untuk diekspor.');
  const doc = new jsPDF({orientation:'landscape', format:'a4'});
  doc.setFontSize(16);
  doc.text(title, 14, 20);
  const tableData = data.map(row => columns.map(col => String(row[col] ?? '-')));
  autoTable(doc, {
    startY: 30,
    head: [columns],
    styles: { fontSize: 8, overflow: 'linebreak', cellPadding: 2 },
    headStyles: { fillColor: [26,92,56] },
    body: tableData,
  });
  return doc;
}
export function exportTableToPDF(data: Row[], columns: string[], title: string, filename: string) {
  buildTablePdf(data, columns, title).save(`${filename}.pdf`);
}
