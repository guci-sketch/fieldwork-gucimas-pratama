import { signatureImageSource } from './storedSignatureImage';
import { needsRasterizationForPdf } from './pdfReportHelpers';

/** Only allowlisted embedded data reaches the image decoder; no remote retrieval. */
export async function prepareSignatureForPdf(
  raw: string | null | undefined,
  rasterize: (source: string, mime: 'image/png', maxDim: number) => Promise<string | undefined>,
): Promise<string | undefined> {
  if (!raw?.trim()) return undefined;
  const source = signatureImageSource(raw);
  if (!source) throw new Error('Tanda tangan tersimpan belum dapat dibaca.');
  if (!needsRasterizationForPdf(source)) return source;
  const png = signatureImageSource(await rasterize(source, 'image/png', 640));
  if (!png || needsRasterizationForPdf(png)) throw new Error('Tanda tangan tersimpan belum dapat dibaca.');
  return png;
}
