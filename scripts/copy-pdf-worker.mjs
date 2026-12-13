// Copies pdf.js's worker into public/ so the staff invoice import can read PDFs in the browser.
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public", { recursive: true });
copyFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "public/pdf.worker.min.mjs");
console.log("copied pdf.worker.min.mjs to public/");
