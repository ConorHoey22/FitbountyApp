// Food amounts are kept to one decimal place, e.g. 145.6 g (also tidies sums like 0.1 + 0.2)
export const oneDecimal = (n) => Math.round((Number(n) || 0) * 10) / 10;
