import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import Tesseract from 'tesseract.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 60;
const MAX_QUESTIONS = 100;
const MAX_QUESTION_LENGTH = 5000;

const extractPdfText = async (file, onProgress) => {
  const document = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  if (document.numPages > MAX_PDF_PAGES) {
    throw new Error(`PDFs must have ${MAX_PDF_PAGES} pages or fewer.`);
  }

  const pages = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const items = content.items.filter((item) => typeof item.str === 'string');
    let previousY = null;
    const pageText = items.map((item) => {
      const currentY = item.transform?.[5];
      const separator = previousY !== null && currentY !== undefined && Math.abs(currentY - previousY) > 2
        ? '\n'
        : ' ';
      previousY = currentY;
      return `${separator}${item.str}`;
    }).join('').trim();

    if (pageText.replace(/\s/g, '').length >= 20) {
      pages.push(pageText);
      onProgress(Math.round((pageNumber / document.numPages) * 100));
    } else {
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = window.document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Unable to prepare a page for OCR.');

      await page.render({ canvasContext: context, viewport }).promise;
      const result = await Tesseract.recognize(canvas, 'eng', {
        logger: (message) => {
          if (message.status === 'recognizing text') {
            const progress = ((pageNumber - 1 + message.progress) / document.numPages) * 100;
            onProgress(Math.round(progress));
          }
        },
      });
      pages.push(result.data.text);
      canvas.width = 0;
      canvas.height = 0;
    }

    page.cleanup();
  }

  return pages.join('\n');
};

export const extractPastPaperText = async (file, onProgress = () => {}) => {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error('Past-paper files must be 20 MB or smaller.');
  }

  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'pdf') {
    return extractPdfText(file, onProgress);
  }
  if (extension === 'docx') {
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    onProgress(100);
    return result.value;
  }
  if (extension === 'txt') {
    onProgress(100);
    return file.text();
  }
  if (['png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
    const result = await Tesseract.recognize(file, 'eng', {
      logger: (message) => {
        if (message.status === 'recognizing text') onProgress(Math.round(message.progress * 100));
      },
    });
    return result.data.text;
  }

  throw new Error('Use a PDF, DOCX, TXT, PNG, JPG, or WEBP file.');
};

const parseOptions = (questionText) => {
  const markerPattern = /(?:^|[ \t\n])(?:\(([A-Fa-f])\)|([A-Fa-f])[.)])[ \t]+/g;
  const markers = [...questionText.matchAll(markerPattern)];
  if (markers.length < 2) {
    return { question_text: questionText.trim(), question_type: 'short_answer', options: [] };
  }

  const firstOptionOffset = markers[0].index + markers[0][0].search(/\S/);
  const prompt = questionText.slice(0, firstOptionOffset).trim();
  if (!prompt) {
    return { question_text: questionText.trim(), question_type: 'short_answer', options: [] };
  }

  const options = markers.map((marker, index) => {
    const valueStart = marker.index + marker[0].length;
    const valueEnd = index + 1 < markers.length ? markers[index + 1].index : questionText.length;
    return questionText.slice(valueStart, valueEnd).trim();
  }).filter(Boolean);

  return options.length >= 2
    ? { question_text: prompt, question_type: 'multiple_choice', options }
    : { question_text: questionText.trim(), question_type: 'short_answer', options: [] };
};

export const parsePastPaperQuestions = (rawText) => {
  const text = String(rawText || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\f/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!text) throw new Error('No readable text was found in the selected file.');

  const questionPattern = /(?:^|\n)[ \t]*(?:question|q)?[ \t]*(\d{1,2})[.)][ \t]+/gi;
  const markers = [...text.matchAll(questionPattern)];
  const segments = markers.length >= 2
    ? markers.map((marker, index) => {
      const start = marker.index + marker[0].length;
      const end = index + 1 < markers.length ? markers[index + 1].index : text.length;
      return text.slice(start, end).trim();
    }).filter(Boolean)
    : [text];

  if (segments.length > MAX_QUESTIONS) {
    throw new Error(`The importer supports up to ${MAX_QUESTIONS} questions per paper.`);
  }

  return segments.map((segment) => {
    const parsed = parseOptions(segment);
    if (parsed.question_text.length > MAX_QUESTION_LENGTH) {
      throw new Error('A question is too long to import. Split the paper into smaller sections and try again.');
    }
    const marksMatch = segment.match(/\b(\d{1,3})\s*(?:marks?|points?)\b/i);
    const points = marksMatch ? Number(marksMatch[1]) : 1;
    return {
      question_text: parsed.question_text,
      question_type: parsed.question_type,
      options: parsed.options,
      correct_answer: '',
      points: points >= 1 && points <= 100 ? points : 1,
    };
  });
};
