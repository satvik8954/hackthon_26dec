/** A problem the user can understand and act on. Its message is safe to show. */
export class UserError extends Error {
  override name = "UserError";
}

export class PermissionError extends UserError {
  override name = "PermissionError";
}
