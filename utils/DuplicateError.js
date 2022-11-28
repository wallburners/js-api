/**
 *  The object already exists (violation of one of the unique keys,
 * not necessarily the primary key).
 */
class DuplicateError extends Error {}

export default DuplicateError;
