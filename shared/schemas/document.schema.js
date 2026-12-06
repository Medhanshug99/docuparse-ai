const { z } = require('zod');

const fieldUpdateItemSchema = z.object({
  field_name: z.string().trim().min(1, 'field_name is required'),
  new_value: z.union([z.string(), z.number(), z.boolean(), z.null()]).transform((val) => (val === null ? '' : String(val))),
});

const updateFieldsSchema = z.object({
  updates: z.array(fieldUpdateItemSchema).min(1, 'updates must contain at least one item'),
});

module.exports = {
  fieldUpdateItemSchema,
  updateFieldsSchema,
};
