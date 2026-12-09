/** An explicitly out-of-radius check-in or check-out always requires review. */
export function locationNeedsReview(checkInValid: boolean | null | undefined, checkOutValid: boolean | null | undefined): boolean {
  return checkInValid === false || checkOutValid === false;
}

/** Combines ordinary risk rules with the mandatory out-of-radius review rule. */
export function reviewRequired(riskThresholdExceeded: boolean, checkInValid: boolean | null | undefined, checkOutValid: boolean | null | undefined): boolean {
  return riskThresholdExceeded || locationNeedsReview(checkInValid, checkOutValid);
}
