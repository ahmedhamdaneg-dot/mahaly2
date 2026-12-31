import { Invoice, StoreSettings } from '../types/store';

const ESC = 0x1b;
const GS = 0x1d;

function encodeUtf8(str: string): number[] {
  return Array.from(new TextEncoder().encode(str));
}

function padRightLine(left: string, right: string, width: number): string {
  const totalLen = left.length + right.length;
  if (totalLen >= width) {
    return `${left} ${right}`;
  }
  return `${left}${' '.repeat(width - totalLen)}${right}`;
}

export function buildEscPosReceiptBytes(
  invoice: Invoice,
  settings: StoreSettings,
  paperWidth: '80mm' | '58mm' = '80mm'
): Uint8Array {
  const cols = paperWidth === '58mm' ? 32 : 48;
  const divider = '-'.repeat(cols);
  const bytes: number[] = [];

  // Initialize printer (ESC @) and select UTF-8 / International character table
  bytes.push(ESC, 0x40);
  // Center alignment (ESC a 1)
  bytes.push(ESC, 0x61, 0x01);
  // Emphasized ON (ESC E 1)
  bytes.push(ESC, 0x45, 0x01);
  bytes.push(...encodeUtf8(`${settings.storeName}\n`));
  bytes.push(ESC, 0x45, 0x00);

  if (settings.storeSubtitle) {
    bytes.push(...encodeUtf8(`${settings.storeSubtitle}\n`));
  }
  if (settings.phone) {
    bytes.push(...encodeUtf8(`Tel: ${settings.phone}\n`));
  }
  if (settings.taxNumber) {
    bytes.push(...encodeUtf8(`Tax ID: ${settings.taxNumber}\n`));
  }

  bytes.push(ESC, 0x61, 0x00); // Left/normal align for structured columns
  bytes.push(...encodeUtf8(`${divider}\n`));
  bytes.push(
    ...encodeUtf8(
      `Invoice: ${settings.invoicePrefix}${invoice.invoiceNumber}\n`
    )
  );
  bytes.push(
    ...encodeUtf8(
      `Date: ${new Date(invoice.createdAt).toLocaleString('en-GB')}\n`
    )
  );
  bytes.push(...encodeUtf8(`Customer: ${invoice.customerName}\n`));
  if (invoice.eInvoiceUuid) {
    bytes.push(...encodeUtf8(`UUID: ${invoice.eInvoiceUuid}\n`));
  }
  bytes.push(...encodeUtf8(`${divider}\n`));

  invoice.items.forEach((item) => {
    const lineTitle = `${item.name} (${item.quantity} ${item.unit})`;
    const lineTotal = (item.sellPrice * item.quantity).toFixed(2);
    bytes.push(...encodeUtf8(`${lineTitle}\n`));
    bytes.push(
      ...encodeUtf8(
        `${padRightLine(`  @ ${item.sellPrice.toFixed(2)}`, lineTotal, cols)}\n`
      )
    );
  });

  bytes.push(...encodeUtf8(`${divider}\n`));
  bytes.push(
    ...encodeUtf8(
      `${padRightLine('Subtotal', invoice.subtotal.toFixed(2), cols)}\n`
    )
  );
  if (invoice.discount > 0) {
    bytes.push(
      ...encodeUtf8(
        `${padRightLine('Discount', `-${invoice.discount.toFixed(2)}`, cols)}\n`
      )
    );
  }
  if ((invoice.taxAmount || 0) > 0) {
    bytes.push(
      ...encodeUtf8(
        `${padRightLine(`VAT (${invoice.taxRate || 14}%)`, (invoice.taxAmount || 0).toFixed(2), cols)}\n`
      )
    );
  }

  bytes.push(ESC, 0x45, 0x01);
  bytes.push(
    ...encodeUtf8(
      `${padRightLine('TOTAL', `${invoice.total.toFixed(2)} ${settings.currency}`, cols)}\n`
    )
  );
  bytes.push(ESC, 0x45, 0x00);

  bytes.push(
    ...encodeUtf8(
      `${padRightLine('Paid', invoice.paidAmount.toFixed(2), cols)}\n`
    )
  );
  if (invoice.remainingAmount > 0) {
    bytes.push(
      ...encodeUtf8(
        `${padRightLine('Balance Due', invoice.remainingAmount.toFixed(2), cols)}\n`
      )
    );
  }

  // Native ESC/POS QR code command (GS ( k) if invoice carries ETA payload
  if (invoice.eInvoiceQrPayload) {
    const qrBytes = encodeUtf8(invoice.eInvoiceQrPayload);
    const pLen = qrBytes.length + 3;
    const pL = pLen & 0xff;
    const pH = (pLen >> 8) & 0xff;
    bytes.push(ESC, 0x61, 0x01);
    // Model 2
    bytes.push(GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);
    // Size 4
    bytes.push(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x04);
    // Store data
    bytes.push(GS, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30, ...qrBytes);
    // Print QR
    bytes.push(GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30);
    bytes.push(...encodeUtf8('\n'));
  }

  bytes.push(ESC, 0x61, 0x01);
  bytes.push(...encodeUtf8(`${divider}\n`));
  if (settings.invoiceFooter) {
    bytes.push(...encodeUtf8(`${settings.invoiceFooter}\n`));
  }
  bytes.push(...encodeUtf8('\n\n\n'));

  // Partial/Full paper cut (GS V 66 0)
  bytes.push(GS, 0x56, 0x42, 0x00);

  return new Uint8Array(bytes);
}

export function isWebSerialSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'serial' in navigator &&
    typeof (navigator as Navigator & { serial?: { requestPort?: unknown } }).serial
      ?.requestPort === 'function'
  );
}

export async function printViaWebSerial(bytes: Uint8Array): Promise<void> {
  const nav = navigator as Navigator & {
    serial?: {
      requestPort: () => Promise<{
        open: (opts: { baudRate: number }) => Promise<void>;
        close: () => Promise<void>;
        writable: WritableStream<Uint8Array> | null;
      }>;
    };
  };
  if (!nav.serial?.requestPort) {
    throw new Error('المتصفح الحالي لا يدعم الاتصال المباشر عبر Web Serial USB.');
  }
  const port = await nav.serial.requestPort();
  await port.open({ baudRate: 9600 });
  try {
    if (!port.writable) {
      throw new Error('منفذ الطابعة الحرارية غير قابل للكتابة.');
    }
    const writer = port.writable.getWriter();
    await writer.write(bytes);
    writer.releaseLock();
  } finally {
    await port.close();
  }
}

export function downloadEscPosBinary(
  bytes: Uint8Array,
  filename: string
): void {
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.prn') ? filename : `${filename}.prn`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
