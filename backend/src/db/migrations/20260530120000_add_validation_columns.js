exports.up = function(knex) {
  return knex.schema
    .table('documents', table => {
      table.text('flags').nullable();
    })
    .table('extracted_fields', table => {
      table.string('validation_status').notNullable().defaultTo('passed');
    });
};

exports.down = function(knex) {
  return knex.schema
    .table('documents', table => {
      table.dropColumn('flags');
    })
    .table('extracted_fields', table => {
      table.dropColumn('validation_status');
    });
};
