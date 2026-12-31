import { PrintPaperSize } from './printElement';

function inlineComputedStyles(source: Element, target: Element): void {
  const computed = window.getComputedStyle(source);
  const targetStyle = (target as HTMLElement).style;
  if (targetStyle) {
    for (let i = 0; i < computed.length; i++) {
      const prop = computed[i];
      targetStyle.setProperty(prop, computed.getPropertyValue(prop));
    }
    // Fonts can measure slightly wider inside the SVG image: keep one-line text on one line.
    const el = source as HTMLElement;
    const lineHeight = parseFloat(computed.lineHeight) || parseFloat(computed.fontSize) * 1.5;
    const textHeight =
      el.offsetHeight - parseFloat(computed.paddingTop) - parseFloat(computed.paddingBottom);
    if (el.offsetHeight && textHeight < lineHeight * 1.6) {
      targetStyle.setProperty('white-space', 'nowrap');
    }
  }
  const srcChildren = source.children;
  const tgtChildren = target.children;
  for (let i = 0; i < srcChildren.length; i++) {
    if (tgtChildren[i]) {
      inlineComputedStyles(srcChildren[i], tgtChildren[i]);
    }
  }
}

async function convertImagesToDataUrls(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (!src || src.startsWith('data:')) return;
      try {
        const res = await fetch(src);
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(blob);
        });
        if (dataUrl) img.setAttribute('src', dataUrl);
      } catch {
        // Keep original src if fetch fails
      }
    })
  );
}

export async function renderElementToCanvas(
  element: HTMLElement,
  scale = 2
): Promise<HTMLCanvasElement> {
  // offset* ignore the preview zoom, unlike getBoundingClientRect.
  const width = Math.max(1, Math.ceil(element.offsetWidth || element.scrollWidth));
  const height = Math.max(1, Math.ceil(element.offsetHeight || element.scrollHeight));

  const clone = element.cloneNode(true) as HTMLElement;
  inlineComputedStyles(element, clone);
  clone.style.margin = '0';
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;
  clone.style.boxSizing = 'border-box';
  clone.style.backgroundColor = '#ffffff';
  await convertImagesToDataUrls(clone);

  const serializer = new XMLSerializer();
  const xhtml = serializer.serializeToString(clone);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">
    <foreignObject width="100%" height="100%">
      <div xmlns="http://www.w3.org/1999/xhtml" style="width:${width}px;height:${height}px;background:#ffffff;">
        ${xhtml}
      </div>
    </foreignObject>
  </svg>`;

  // Must be a data: URL. A blob: URL taints the canvas and blocks PDF/PNG export.
  const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('تعذر تحويل الفاتورة إلى صورة'));
      image.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return canvas;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadInvoiceAsPng(
  element: HTMLElement,
  filename: string
): Promise<void> {
  const canvas = await renderElementToCanvas(element, 2);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('تعذر إنشاء ملف الصورة');
  triggerBlobDownload(blob, filename.endsWith('.png') ? filename : `${filename}.png`);
}

function getPdfPagePoints(
  paperSize: PrintPaperSize,
  imgWidth: number,
  imgHeight: number
): { pageW: number; pageH: number } {
  if (paperSize === 'a5') return { pageW: 419.53, pageH: 595.28 };
  if (paperSize === '80mm') {
    const pageW = 226.77;
    const pageH = Math.max(200, (imgHeight / imgWidth) * pageW + 20);
    return { pageW, pageH };
  }
  if (paperSize === '58mm') {
    const pageW = 164.41;
    const pageH = Math.max(180, (imgHeight / imgWidth) * pageW + 20);
    return { pageW, pageH };
  }
  return { pageW: 595.28, pageH: 841.89 };
}

function buildSingleJpegPdfBytes(
  jpegBytes: Uint8Array,
  imgW: number,
  imgH: number,
  paperSize: PrintPaperSize
): Uint8Array {
  const { pageW, pageH } = getPdfPagePoints(paperSize, imgW, imgH);
  const margin = paperSize === '80mm' || paperSize === '58mm' ? 6 : 16;
  const maxW = pageW - margin * 2;
  const maxH = pageH - margin * 2;
  const ratio = Math.min(maxW / imgW, maxH / imgH);
  const drawW = (imgW * ratio).toFixed(2);
  const drawH = (imgH * ratio).toFixed(2);
  const drawX = ((pageW - Number(drawW)) / 2).toFixed(2);
  const drawY = (pageH - margin - Number(drawH)).toFixed(2);

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLen = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLen += b.length;
  };
  const markObj = () => offsets.push(byteLen);

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // 1: Catalog
  markObj();
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  markObj();
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  markObj();
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject
  markObj();
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Content stream
  const content = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`;
  markObj();
  pushStr(
    `5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`
  );

  const xrefOffset = byteLen;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const out = new Uint8Array(byteLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export async function downloadInvoiceAsPdf(
  element: HTMLElement,
  paperSize: PrintPaperSize,
  filename: string
): Promise<void> {
  const canvas = await renderElementToCanvas(element, 2);
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const base64 = jpegDataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const jpegBytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    jpegBytes[i] = bin.charCodeAt(i);
  }
  const pdfBytes = buildSingleJpegPdfBytes(
    jpegBytes,
    canvas.width,
    canvas.height,
    paperSize
  );
  const pdfBlob = new Blob([pdfBytes], { type: 'application/pdf' });
  triggerBlobDownload(
    pdfBlob,
    filename.endsWith('.pdf') ? filename : `${filename}.pdf`
  );
}
