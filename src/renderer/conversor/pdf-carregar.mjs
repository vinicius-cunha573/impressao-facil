// Carrega o leitor de PDF (pdf.js) e deixa disponível para conversor.js.
import * as pdfjs from './vendor/pdf.min.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', location.href).href;
window.pdfjsLib = pdfjs;
