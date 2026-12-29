/**
 * The status codes the API contract asks for:
 *   401 unknown person · 403/404 may not do or see it
 *   409 material is in the wrong state · 422 the request makes no sense
 *
 * `notFound` is used in preference to `forbidden` whenever telling the caller
 * that something exists would itself leak across a department boundary.
 */
export class HttpError extends Error {
  status: number;

  // Written as a plain field assignment rather than a parameter property:
  // Node strips types without transforming, so `constructor(readonly x: T)` is
  // not valid here. That constraint is the price of having no build step.
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const unauthorized = (m = 'unknown person') => new HttpError(401, m);
export const forbidden = (m = 'not allowed') => new HttpError(403, m);
export const notFound = (m = 'not found') => new HttpError(404, m);
export const conflict = (m = 'wrong state') => new HttpError(409, m);
export const unprocessable = (m = 'request makes no sense') => new HttpError(422, m);
