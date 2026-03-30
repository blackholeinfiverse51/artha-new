import logger from '../config/logger.js';
import fs from 'fs';

class OCRService {
  /**
   * Extract text from receipt image
   */
  async extractTextFromReceipt(filePath) {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error(`File not found: ${filePath}`);
      }

      logger.info(`Starting OCR on file: ${filePath}`);

      if (!process.env.OCR_ENABLED || process.env.OCR_ENABLED === 'false') {
        logger.warn('OCR disabled, using mock extraction');
        return this.mockOCRExtraction(filePath);
      }

      try {
        const Tesseract = await import('tesseract.js');
        const {
          data: { text },
        } = await Tesseract.recognize(filePath, 'eng');
        logger.info(`OCR extraction completed, text length: ${text.length}`);
        return text;
      } catch (error) {
        logger.warn(`Tesseract OCR failed: ${error.message}, falling back to mock`);
        return this.mockOCRExtraction(filePath);
      }
    } catch (error) {
      logger.error('Extract text error:', error);
      throw error;
    }
  }

  /**
   * Mock OCR extraction (for development/fallback)
   */
  mockOCRExtraction(filePath) {
    logger.info('Using mock OCR extraction');

    const mockText = `
      INVOICE RECEIPT
      XYZ Store
      Invoice No: INV-2025-001
      Date: 2025-02-05
      Tax (18%): $90
      Total: $590
    `;

    return mockText;
  }

  /**
   * Parse OCR text into deterministic financial JSON
   */
  async parseReceiptText(rawText) {
    try {
      logger.info('Parsing receipt text for deterministic extraction');

      const text = typeof rawText === 'string' ? rawText : '';
      const documentType = this.detectDocumentType(text);

      const vendorResult = this.extractVendor(text);
      const invoiceResult = this.extractInvoiceNumber(text);
      const dateResult = this.extractDate(text);
      const amountResult = this.extractTotalAmount(text);
      const taxResult = this.extractTaxAmount(text);
      const currencyResult = this.detectCurrency(text);

      const extractedData = {
        vendor: vendorResult.value,
        invoice_number: invoiceResult.value,
        amount: amountResult.value,
        tax: taxResult.value,
        date: dateResult.value,
        currency: currencyResult.value,
      };

      const confidenceScore = this.calculateConfidenceScore({
        vendor: vendorResult,
        invoice_number: invoiceResult,
        amount: amountResult,
        tax: taxResult,
        date: dateResult,
        currency: currencyResult,
      });

      const validation = this.buildValidation({
        type: documentType,
        extractedData,
        confidenceScore,
        rawText: text,
      });

      const parsed = {
        extracted_data: extractedData,
        confidence_score: confidenceScore,
        validation_flags: validation.validationFlags,
        missing_fields: validation.missingFields,
        ready_for_review:
          validation.validationFlags.length === 0 &&
          validation.missingFields.length === 0,
      };

      logger.info('Receipt parsed successfully', parsed);
      return parsed;
    } catch (error) {
      logger.error('Parse receipt error:', error);
      throw error;
    }
  }

  /**
   * Determine document type
   */
  detectDocumentType(text) {
    return /\binvoice\b/i.test(text) ? 'invoice' : 'expense';
  }

  /**
   * Extract vendor name from text
   */
  extractVendor(text) {
    const labeledPatterns = [
      /\b(?:from|seller|vendor)\b\s*[:\-]\s*([A-Za-z0-9&.,()'\-\s]+?)(?=\s+\b(?:invoice|bill|date|total|amount|gst|tax|vat|currency)\b|$)/i,
      /\b(?:merchant|store|shop|issued by)\b\s*[:\-]\s*([A-Za-z0-9&.,()'\-\s]+?)(?=\s+\b(?:invoice|bill|date|total|amount|gst|tax|vat|currency)\b|$)/i,
    ];

    for (const pattern of labeledPatterns) {
      const match = text.match(pattern);
      if (match && match[1] && match[1].trim()) {
        return { value: match[1].trim(), confidence: 0.95 };
      }
    }

    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 8);

    for (const line of lines) {
      if (
        /(invoice|bill|date|total|tax|gst|amount|receipt|item|payment|reference)/i.test(
          line
        )
      ) {
        continue;
      }

      if (line.length < 2 || line.length > 120) {
        continue;
      }

      const letterCount = (line.match(/[A-Za-z]/g) || []).length;
      if (letterCount >= 2) {
        return { value: line, confidence: 0.72 };
      }
    }

    return { value: null, confidence: 0 };
  }

  /**
   * Extract invoice/reference number
   */
  extractInvoiceNumber(text) {
    const invoicePatterns = [
      {
        pattern:
          /(?:invoice\s*(?:no|number)|bill\s*no)\s*[:#\-]?\s*([A-Za-z0-9][A-Za-z0-9\-/]*)/i,
        confidence: 0.95,
      },
      {
        pattern: /(?:invoice|bill)\s*[:#\-]?\s*([A-Za-z0-9][A-Za-z0-9\-/]*)/i,
        confidence: 0.75,
      },
    ];

    for (const { pattern, confidence } of invoicePatterns) {
      const match = text.match(pattern);
      if (match && match[1]) {
        return { value: match[1].trim(), confidence };
      }
    }

    return { value: null, confidence: 0 };
  }

  /**
   * Extract date from text and normalize when format is unambiguous
   */
  extractDate(text) {
    const labeledRegex =
      /(?:invoice\s*date|bill\s*date|date)\s*[:\-]?\s*([^\n\r]+)/gi;

    let match;
    while ((match = labeledRegex.exec(text)) !== null) {
      const candidate = this.findDateToken(match[1]);
      if (!candidate) {
        continue;
      }

      const normalized = this.normalizeDateCandidate(candidate);
      if (normalized) {
        return { value: normalized, confidence: 0.95 };
      }

      return { value: candidate.trim(), confidence: 0.7 };
    }

    const fallback = this.findDateToken(text);
    if (!fallback) {
      return { value: null, confidence: 0 };
    }

    const normalized = this.normalizeDateCandidate(fallback);
    if (normalized) {
      return { value: normalized, confidence: 0.6 };
    }

    return { value: fallback.trim(), confidence: 0.5 };
  }

  /**
   * Extract total amount by selecting the highest explicitly labeled total
   */
  extractTotalAmount(text) {
    const labeledValues = [];
    const totalPattern =
      /\b(?:grand\s+total|amount\s+payable|total)\b(?!\s*tax)\s*[:\-]?\s*(?:INR|USD|EUR|GBP|AED|₹|\$|€|£)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;

    let totalMatch;
    while ((totalMatch = totalPattern.exec(text)) !== null) {
      const value = parseFloat(totalMatch[1].replace(/,/g, ''));
      if (Number.isFinite(value)) {
        labeledValues.push(value);
      }
    }

    if (labeledValues.length) {
      return {
        value: Number(Math.max(...labeledValues).toFixed(2)),
        confidence: 0.96,
      };
    }

    const lines = text.split(/\r?\n/);
    const candidates = [];

    for (const line of lines) {
      if (!/(grand\s+total|amount\s+payable|total)/i.test(line)) {
        continue;
      }

      if (/(sub\s*-?\s*total|tax|gst|vat|cgst|sgst|igst)/i.test(line)) {
        continue;
      }

      const values = this.getMonetaryValuesFromLine(line);
      if (!values.length) {
        continue;
      }

      const confidence = /(grand\s+total|amount\s+payable)/i.test(line)
        ? 0.96
        : 0.9;
      candidates.push({ value: Math.max(...values), confidence });
    }

    if (!candidates.length) {
      return { value: null, confidence: 0 };
    }

    const best = candidates.reduce((maxItem, item) =>
      item.value > maxItem.value ? item : maxItem
    );

    return {
      value: Number(best.value.toFixed(2)),
      confidence: best.confidence,
    };
  }

  /**
   * Extract and sum tax amounts from labeled tax lines
   */
  extractTaxAmount(text) {
    const labeledValues = [];
    const taxPattern =
      /\b(?:gst|tax|vat|cgst|sgst|igst)\b(?:\s*\(?\d{1,2}%\)?)?\s*[:\-]?\s*(?:INR|USD|EUR|GBP|AED|₹|\$|€|£)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;

    let taxMatch;
    while ((taxMatch = taxPattern.exec(text)) !== null) {
      const value = parseFloat(taxMatch[1].replace(/,/g, ''));
      if (Number.isFinite(value)) {
        labeledValues.push(value);
      }
    }

    if (labeledValues.length) {
      const labeledSum = labeledValues.reduce((acc, value) => acc + value, 0);
      return { value: Number(labeledSum.toFixed(2)), confidence: 0.92 };
    }

    const lines = text.split(/\r?\n/);
    const taxValues = [];

    for (const line of lines) {
      if (!/(gst|tax|vat|cgst|sgst|igst)/i.test(line)) {
        continue;
      }

      const values = this.getMonetaryValuesFromLine(line);
      if (values.length) {
        taxValues.push(...values);
      }
    }

    if (!taxValues.length) {
      return { value: null, confidence: 0 };
    }

    const sum = taxValues.reduce((acc, value) => acc + value, 0);
    return { value: Number(sum.toFixed(2)), confidence: 0.92 };
  }

  /**
   * Detect currency using explicit code or symbol
   */
  detectCurrency(text) {
    const codeCandidates = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
    const symbolCandidates = [
      { symbol: '₹', code: 'INR' },
      { symbol: '$', code: 'USD' },
      { symbol: '€', code: 'EUR' },
      { symbol: '£', code: 'GBP' },
    ];

    const candidates = [];

    for (const code of codeCandidates) {
      const regex = new RegExp(`\\b${code}\\b`, 'i');
      const codeMatch = text.match(regex);
      if (codeMatch && typeof codeMatch.index === 'number') {
        candidates.push({
          code,
          index: codeMatch.index,
          confidence: 0.95,
        });
      }
    }

    for (const { symbol, code } of symbolCandidates) {
      const index = text.indexOf(symbol);
      if (index >= 0) {
        candidates.push({ code, index, confidence: 0.9 });
      }
    }

    if (!candidates.length) {
      return { value: null, confidence: 0 };
    }

    candidates.sort((a, b) => a.index - b.index);
    return {
      value: candidates[0].code,
      confidence: candidates[0].confidence,
    };
  }

  /**
   * Extract monetary values from a line while skipping percentages
   */
  getMonetaryValuesFromLine(line) {
    const values = [];
    const valueRegex =
      /(?:INR|USD|EUR|GBP|AED|₹|\$|€|£)?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/gi;

    let match;
    while ((match = valueRegex.exec(line)) !== null) {
      const rawNumber = match[1];
      const matchedText = match[0];
      const start = match.index;
      const end = start + matchedText.length;
      const beforeChar = start > 0 ? line[start - 1] : ' ';
      const afterText = line.slice(end);

      if (
        /[A-Za-z]/.test(beforeChar) &&
        !/[₹\$€£]/.test(matchedText) &&
        !/\b(?:INR|USD|EUR|GBP|AED)\b/i.test(matchedText)
      ) {
        continue;
      }

      if (/^\s*%/.test(afterText)) {
        continue;
      }

      const value = parseFloat(rawNumber.replace(/,/g, ''));
      if (Number.isFinite(value)) {
        values.push(value);
      }
    }

    return values;
  }

  /**
   * Find a date-like token from text
   */
  findDateToken(input) {
    if (!input) {
      return null;
    }

    const patterns = [
      /(\d{4}[\/-]\d{1,2}[\/-]\d{1,2})/,
      /(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4})/,
      /(\d{1,2}\s+[A-Za-z]{3,9}\s*,?\s*\d{2,4})/,
      /([A-Za-z]{3,9}\s+\d{1,2},?\s*\d{2,4})/,
    ];

    for (const pattern of patterns) {
      const match = input.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return null;
  }

  /**
   * Normalize date token to YYYY-MM-DD when unambiguous
   */
  normalizeDateCandidate(dateToken) {
    const token = String(dateToken).trim().replace(/[.,]$/, '');

    let match = token.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      if (this.isValidDateParts(year, month, day)) {
        return this.formatISODate(year, month, day);
      }
      return null;
    }

    match = token.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
    if (match) {
      const first = Number(match[1]);
      const second = Number(match[2]);
      const year = Number(match[3]);

      if (first > 12 && second <= 12) {
        if (this.isValidDateParts(year, second, first)) {
          return this.formatISODate(year, second, first);
        }
      } else if (second > 12 && first <= 12) {
        if (this.isValidDateParts(year, first, second)) {
          return this.formatISODate(year, first, second);
        }
      } else if (first <= 12 && second <= 12) {
        if (this.isValidDateParts(year, second, first)) {
          return this.formatISODate(year, second, first);
        }
      }

      return null;
    }

    const monthMap = {
      jan: 1,
      january: 1,
      feb: 2,
      february: 2,
      mar: 3,
      march: 3,
      apr: 4,
      april: 4,
      may: 5,
      jun: 6,
      june: 6,
      jul: 7,
      july: 7,
      aug: 8,
      august: 8,
      sep: 9,
      sept: 9,
      september: 9,
      oct: 10,
      october: 10,
      nov: 11,
      november: 11,
      dec: 12,
      december: 12,
    };

    match = token.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s*,?\s*(\d{4})$/);
    if (match) {
      const day = Number(match[1]);
      const month = monthMap[match[2].toLowerCase()];
      const year = Number(match[3]);
      if (month && this.isValidDateParts(year, month, day)) {
        return this.formatISODate(year, month, day);
      }
      return null;
    }

    match = token.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s*(\d{4})$/);
    if (match) {
      const month = monthMap[match[1].toLowerCase()];
      const day = Number(match[2]);
      const year = Number(match[3]);
      if (month && this.isValidDateParts(year, month, day)) {
        return this.formatISODate(year, month, day);
      }
      return null;
    }

    return null;
  }

  formatISODate(year, month, day) {
    return `${String(year).padStart(4, '0')}-${String(month).padStart(
      2,
      '0'
    )}-${String(day).padStart(2, '0')}`;
  }

  isValidDateParts(year, month, day) {
    if (year < 1900 || year > 2100) {
      return false;
    }

    if (month < 1 || month > 12) {
      return false;
    }

    if (day < 1 || day > 31) {
      return false;
    }

    const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return day <= maxDay;
  }

  isValidISODate(dateValue) {
    if (!dateValue) {
      return false;
    }

    const match = String(dateValue).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) {
      return false;
    }

    return this.isValidDateParts(
      Number(match[1]),
      Number(match[2]),
      Number(match[3])
    );
  }

  /**
   * Build validation flags and missing field list
   */
  buildValidation({ type, extractedData, confidenceScore, rawText }) {
    const missingFields = [];
    const validationFlags = [];

    if (!extractedData.vendor) {
      missingFields.push('vendor');
      validationFlags.push('MISSING_VENDOR');
    }

    if (extractedData.amount === null || extractedData.amount <= 0) {
      missingFields.push('amount');
      validationFlags.push('MISSING_AMOUNT');
    }

    if (!extractedData.date) {
      missingFields.push('date');
      validationFlags.push('INVALID_DATE');
    } else if (!this.isValidISODate(extractedData.date)) {
      validationFlags.push('INVALID_DATE');
    }

    if (type === 'invoice' && !extractedData.invoice_number) {
      missingFields.push('invoice_number');
    }

    if (confidenceScore < 0.5) {
      validationFlags.push('LOW_CONFIDENCE');
    }

    if (this.hasPossibleDuplicate(rawText, extractedData.invoice_number)) {
      validationFlags.push('POSSIBLE_DUPLICATE');
    }

    return {
      missingFields: [...new Set(missingFields)],
      validationFlags: [...new Set(validationFlags)],
    };
  }

  /**
   * Calculate overall confidence (0-1)
   */
  calculateConfidenceScore(fields) {
    const weights = {
      vendor: 0.22,
      amount: 0.28,
      date: 0.2,
      invoice_number: 0.1,
      tax: 0.1,
      currency: 0.1,
    };

    const score =
      (fields.vendor?.confidence || 0) * weights.vendor +
      (fields.amount?.confidence || 0) * weights.amount +
      (fields.date?.confidence || 0) * weights.date +
      (fields.invoice_number?.confidence || 0) * weights.invoice_number +
      (fields.tax?.confidence || 0) * weights.tax +
      (fields.currency?.confidence || 0) * weights.currency;

    return Number(score.toFixed(2));
  }

  hasPossibleDuplicate(text, invoiceNumber) {
    if (!invoiceNumber) {
      return false;
    }

    const escaped = this.escapeRegExp(invoiceNumber);
    const matches = text.match(new RegExp(escaped, 'gi')) || [];
    if (matches.length > 1) {
      return true;
    }

    return /\bduplicate\b|\bcopy\b/i.test(text);
  }

  escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Full pipeline: upload -> extract -> parse
   */
  async processReceiptFile(filePath) {
    try {
      logger.info(`Processing receipt: ${filePath}`);

      const rawText = await this.extractTextFromReceipt(filePath);
      const parsedData = await this.parseReceiptText(rawText);

      const result = {
        success: true,
        data: {
          ...parsedData,
          vendor: parsedData.extracted_data.vendor,
          amount: parsedData.extracted_data.amount,
          taxAmount: parsedData.extracted_data.tax,
          gstAmount: parsedData.extracted_data.tax,
          date: parsedData.extracted_data.date,
          currency: parsedData.extracted_data.currency,
          invoiceNumber: parsedData.extracted_data.invoice_number,
          confidence: Math.round(parsedData.confidence_score * 100),
          rawText: rawText.substring(0, 500),
        },
      };

      logger.info('Receipt processing completed', result);
      return result;
    } catch (error) {
      logger.error('Process receipt file error:', error);
      return {
        success: false,
        error: error.message,
        data: null,
      };
    }
  }
}

export default new OCRService();
