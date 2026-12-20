const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

export function formatCOP(amount: number | string): string {
  const numeric = typeof amount === 'string' ? Number(amount) : amount;
  if (Number.isNaN(numeric)) return '$0';
  return copFormatter.format(Math.round(numeric));
}

export function formatDocument(docType: string, docNumber: string, dv?: number | null): string {
  if (docType === 'NIT' && dv !== null && dv !== undefined) {
    return `NIT ${docNumber}-${dv}`;
  }
  return `${docType} ${docNumber}`;
}

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  if (!phone || !/^57\d{10}$/.test(phone)) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}