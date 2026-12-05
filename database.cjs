// Every statement in a transaction must use the same checked-out connection.
async function transaction(db, operation) {
  const client = await db.connect();
  let broken;
  try {
    await client.query('BEGIN');
    const value = await operation(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      broken = rollbackError;
    }
    throw error;
  } finally {
    client.release(broken);
  }
}
const poolOptions = {
  max: 4,
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
  lock_timeout: 3000,
  idle_in_transaction_session_timeout: 15000
};
module.exports = { transaction, poolOptions };
