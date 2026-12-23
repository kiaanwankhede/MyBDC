// Source of vendor/doc.js: the readers for documents in one classic script, so it also runs from a file address. It has pdf.js of Mozilla with
// its worker code, UTIF for TIFF pictures, and the page side of Tesseract.js (its worker, the program and the language data come from the CDN).
// Build: npm install pdfjs-dist@4.10.38 utif2@4.1.0 tesseract.js@5.1.1, then
// esbuild doc.js --bundle --minify --format=iife --platform=browser --target=es2020 --legal-comments=none --outfile=../../vendor/doc.js
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { getDocument, OPS, Util, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import UTIF from 'utif2';
import Tesseract from 'tesseract.js';

globalThis.pdfjsWorker = worker;
globalThis.DOCR = {
  OPS, Util,
  // eval stays off: a PDF is data from outside
  pdf: data => getDocument({ data, isEvalSupported: false, verbosity: VerbosityLevel.ERRORS }).promise,
  // the pages of a TIFF as [{ w, h, rgba }]
  tiff: buf => UTIF.decode(buf).map(i => { UTIF.decodeImage(buf, i); return { w: i.width, h: i.height, rgba: UTIF.toRGBA8(i) }; }).filter(p => p.w && p.h),
  // a reader for text in pictures. at: the address of the packages tesseract.js and tesseract.js-core, data: the address of the language files
  // (without it Tesseract.js takes them from the CDN jsdelivr). The browser keeps them in its normal cache
  ocr: (langs, at, data) => Tesseract.createWorker(langs, 1, { workerPath: `${at}/tesseract.js@5.1.1/dist/worker.min.js`, corePath: `${at}/tesseract.js-core@5.1.1`, ...(data ? { langPath: data } : {}), cacheMethod: 'none', errorHandler: () => {} }),
};
