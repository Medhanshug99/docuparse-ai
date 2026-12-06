const CONFIDENCE_THRESHOLD = 0.80;

// The CORD-trained LayoutLMv3 model extracts receipt totals and line items,
// and does NOT predict invoice_number, invoice_date, vendor_name, or due_date.
// Only total_amount is required; missing merchant/invoice fields are never fabricated.
const REQUIRED_FIELDS = ['total_amount'];

const parseNumeric = (value) => {
  if (value === null || value === undefined) return null;
  const n = parseFloat(String(value).replace(/[^0-9.-]/g, ''));
  return isNaN(n) ? null : n;
};

const isValidDate = (value) => {
  if (!value) return false;
  const d = new Date(value);
  return !isNaN(d.getTime());
};

const validateFields = (fields) => {
  const flags = [];
  const fieldValidation = {};

  for (const key in fields) {
    const field = fields[key];
    fieldValidation[key] = { ...field, validation_status: 'passed' };

    if (field.confidence < CONFIDENCE_THRESHOLD) {
      flags.push(`${key}_low_confidence`);
      fieldValidation[key].validation_status = 'low_confidence';
    }
  }

  for (const required of REQUIRED_FIELDS) {
    if (!fields[required] || fields[required].value === null || fields[required].value === '') {
      flags.push(`${required}_missing`);
      if (fieldValidation[required]) {
        fieldValidation[required].validation_status = 'missing';
      }
    }
  }

  // Apply date format checks only if those fields are present
  const dateFields = ['invoice_date', 'due_date'];
  for (const df of dateFields) {
    if (fields[df] && fields[df].value) {
      if (!isValidDate(fields[df].value)) {
        flags.push(`${df}_invalid_format`);
        if (fieldValidation[df]) {
          fieldValidation[df].validation_status = 'invalid_format';
        }
      }
    }
  }

  const subtotal = parseNumeric(fields.subtotal?.value);
  const tax = parseNumeric(fields.tax?.value);
  const discount = parseNumeric(fields.discount?.value);
  const total = parseNumeric(fields.total_amount?.value);

  if (subtotal !== null && total !== null) {
    const taxVal = tax ?? 0;
    const discountVal = discount ?? 0;
    const computed = parseFloat((subtotal + taxVal - discountVal).toFixed(2));
    const reported = parseFloat(total.toFixed(2));
    const diff = Math.abs(computed - reported);

    if (diff > 0.05) {
      flags.push('arithmetic_mismatch');
      if (fieldValidation.total_amount) {
        fieldValidation.total_amount.validation_status = 'arithmetic_mismatch';
      }
    }
  }

  const needsReview = flags.length > 0;

  return { fieldValidation, flags, needsReview };
};

module.exports = { validateFields, CONFIDENCE_THRESHOLD, REQUIRED_FIELDS };
