const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

export function formatPaise(paise) {
  const value = Number(paise) || 0;
  return inrFormatter.format(value / 100);
}
