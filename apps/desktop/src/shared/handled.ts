declare const handled: unique symbol;

/** A promise that cannot reject, because whoever made it already dealt with the failure. */
export interface Handled<T> extends Promise<T> {
  readonly [handled]: true;
}
