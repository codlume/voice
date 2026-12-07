declare const handled: unique symbol;

/**
 * A promise that cannot reject, because whoever made it already dealt with the failure. Lint lets
 * only this type be discarded with `void`.
 */
export interface Handled<T> extends Promise<T> {
  readonly [handled]: true;
}
