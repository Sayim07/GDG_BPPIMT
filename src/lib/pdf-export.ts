/**
 * Client-Side PDF Exporter
 * Generates an ISO 32000-1 compliant PDF (A4 Landscape) from a canvas element.
 * Embeds high-resolution DCT-encoded JPEG stream with 0 external dependencies.
 * Fast, lightweight, zero server egress.
 */

export function exportCanvasToPdf(
  canvas: HTMLCanvasElement,
  filename: string
): void {
  // Convert canvas to high quality JPEG
  const dataUrl = canvas.toDataURL("image/jpeg", 0.96);
  const base64 = dataUrl.split(",")[1];
  const binary = window.atob(base64);
  const len = binary.length;
  const jpegBytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    jpegBytes[i] = binary.charCodeAt(i);
  }

  // Standard A4 landscape in points (72 pt / inch)
  // 297mm x 210mm = 841.89 pt x 595.28 pt
  const ptW = 841.89;
  const ptH = 595.28;
  const imgW = canvas.width;
  const imgH = canvas.height;

  const contentStream = `q ${ptW.toFixed(2)} 0 0 ${ptH.toFixed(2)} 0 0 cm /Im1 Do Q\n`;
  const encoder = new TextEncoder();
  const contentBytes = encoder.encode(contentStream);

  const parts: (Uint8Array | string)[] = [];
  const offsets: number[] = [];
  let byteLength = 0;

  function pushString(s: string) {
    const encoded = encoder.encode(s);
    parts.push(encoded);
    byteLength += encoded.length;
  }

  function pushBytes(b: Uint8Array) {
    parts.push(b);
    byteLength += b.length;
  }

  function recordObject(objNum: number) {
    offsets.push(byteLength);
    pushString(`${objNum} 0 obj\n`);
  }

  // Header
  pushString("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  // 1: Catalog
  recordObject(1);
  pushString("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  recordObject(2);
  pushString("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3: Page
  recordObject(3);
  pushString(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW.toFixed(2)} ${ptH.toFixed(2)}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (embed JPEG directly with /DCTDecode)
  recordObject(4);
  pushString(
    `<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${len} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushString("\nendstream\nendobj\n");

  // 5: Contents
  recordObject(5);
  pushString(`<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushString("endstream\nendobj\n");

  // Xref table
  const startXref = byteLength;
  let xref = `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    xref += `${off.toString().padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;
  pushString(xref);

  // Trigger download
  const blob = new Blob(parts as BlobPart[], { type: "application/pdf" });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}
