
exports.up = function(knex) {
  return knex.schema
    .createTable('users', table => {
      table.uuid('id').primary().defaultTo(knex.fn.uuid());
      table.string('email').notNullable().unique();
      table.string('password_hash').notNullable();
      table.string('role').notNullable().defaultTo('reviewer');
      table.timestamps(true, true);
    })
    .createTable('documents', table => {
      table.uuid('id').primary().defaultTo(knex.fn.uuid());
      table.string('filename').notNullable();
      table.string('storage_key').notNullable();
      table.string('status').notNullable().defaultTo('queued'); 
      table.string('doc_type').nullable();
      table.uuid('uploaded_by').references('id').inTable('users').onDelete('SET NULL');
      table.timestamps(true, true);
    })
    .createTable('extraction_jobs', table => {
      table.uuid('id').primary().defaultTo(knex.fn.uuid());
      table.uuid('document_id').references('id').inTable('documents').onDelete('CASCADE');
      table.string('status').notNullable().defaultTo('pending');
      table.text('error_message');
      table.timestamp('started_at');
      table.timestamp('finished_at');
      table.timestamps(true, true);
    })
    .createTable('extracted_fields', table => {
      table.uuid('id').primary().defaultTo(knex.fn.uuid());
      table.uuid('document_id').references('id').inTable('documents').onDelete('CASCADE');
      table.string('field_name').notNullable(); 
      table.text('value');
      table.float('confidence');
      table.string('source'); 
      table.boolean('is_corrected').defaultTo(false);
      table.timestamps(true, true);
      
      table.unique(['document_id', 'field_name']);
    })
    .createTable('line_items', table => {
      table.uuid('id').primary().defaultTo(knex.fn.uuid());
      table.uuid('document_id').references('id').inTable('documents').onDelete('CASCADE');
      table.text('description');
      table.integer('quantity');
      table.decimal('unit_price', 14, 2);
      table.decimal('line_total', 14, 2);
      table.float('confidence');
      table.timestamps(true, true);
    })
    .createTable('review_actions', table => {
      table.uuid('id').primary().defaultTo(knex.fn.uuid());
      table.uuid('document_id').references('id').inTable('documents').onDelete('CASCADE');
      table.uuid('user_id').references('id').inTable('users').onDelete('SET NULL');
      table.string('field_name').notNullable();
      table.text('old_value');
      table.text('new_value');
      table.timestamp('timestamp').defaultTo(knex.fn.now());
    });
};


exports.down = function(knex) {
  return knex.schema
    .dropTableIfExists('review_actions')
    .dropTableIfExists('line_items')
    .dropTableIfExists('extracted_fields')
    .dropTableIfExists('extraction_jobs')
    .dropTableIfExists('documents')
    .dropTableIfExists('users');
};
