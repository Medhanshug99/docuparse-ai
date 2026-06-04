
exports.up = function(knex) {
  return knex.schema.alterTable('users', table => {
    table.boolean('is_verified').notNullable().defaultTo(false);
    table.string('verify_token').nullable();
  });
};


exports.down = function(knex) {
  return knex.schema.alterTable('users', table => {
    table.dropColumn('is_verified');
    table.dropColumn('verify_token');
  });
};
