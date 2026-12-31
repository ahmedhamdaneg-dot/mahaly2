import * as XLSX from 'xlsx';

function defaultSheetRtl(rtl?: boolean): boolean {
  if (typeof rtl === 'boolean') return rtl;
  if (typeof document !== 'undefined' && document.documentElement?.dir) {
    return document.documentElement.dir !== 'ltr';
  }
  return true;
}

export function exportToExcel<T extends Record<string, unknown>>(
  rows: T[],
  sheetName: string,
  filename: string,
  rtl?: boolean
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  if (!workbook.Workbook) workbook.Workbook = {};
  workbook.Workbook.Views = [{ RTL: defaultSheetRtl(rtl) }];
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function downloadEmptyExcelTemplate(
  headers: string[],
  exampleRow: Record<string, unknown> | null,
  sheetName: string,
  filename: string,
  rtl?: boolean
): void {
  const rows = exampleRow
    ? [exampleRow]
    : [
        headers.reduce((acc, h) => {
          acc[h] = '';
          return acc;
        }, {} as Record<string, string>),
      ];
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: headers });
  const workbook = XLSX.utils.book_new();
  if (!workbook.Workbook) workbook.Workbook = {};
  workbook.Workbook.Views = [{ RTL: defaultSheetRtl(rtl) }];
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export async function parseExcelFile(
  file: File
): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const worksheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: '',
  });
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent<T extends Record<string, unknown>>(
  rows: T[],
  headers?: string[]
): string {
  const cols =
    headers && headers.length > 0
      ? headers
      : rows.length > 0
      ? Object.keys(rows[0])
      : [];
  const headerLine = cols.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) =>
    cols.map((col) => escapeCsvCell(row[col])).join(',')
  );
  // Prepend UTF-8 BOM so Microsoft Excel and Arabic accounting ERPs decode Arabic letters cleanly
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

export function exportToCsv<T extends Record<string, unknown>>(
  rows: T[],
  filename: string,
  headers?: string[]
): void {
  const csv = buildCsvContent(rows, headers);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const EXCEL_PURCHASE_ALIASES = {
  supplier: ['اسم المورد', 'Supplier Name'],
  product: ['اسم الصنف', 'Product Name'],
  qty: ['الكمية', 'Quantity'],
  cost: ['سعر الشراء', 'Purchase Price'],
  paid: ['المدفوع', 'Paid'],
  supplierInv: ['رقم فاتورة المورد', 'Supplier Invoice #'],
} as const;

export const EXCEL_EMPLOYEE_ALIASES = {
  name: ['الاسم', 'Name'],
  role: ['الوظيفة', 'Role'],
  phone: ['الهاتف', 'Phone'],
  baseSalary: ['الراتب الأساسي', 'Base Salary'],
} as const;

export function readExcelAlias(
  row: Record<string, unknown>,
  preferredKey: string,
  aliases: readonly string[]
): unknown {
  if (row[preferredKey] !== undefined && row[preferredKey] !== '') {
    return row[preferredKey];
  }
  for (const key of aliases) {
    if (row[key] !== undefined && row[key] !== '') {
      return row[key];
    }
  }
  return undefined;
}

export function isSampleImportName(name: string, samplePrefix?: string): boolean {
  if (name.startsWith('مثال:') || name.startsWith('Sample:')) return true;
  if (samplePrefix && name.startsWith(`${samplePrefix}:`)) return true;
  return false;
}


