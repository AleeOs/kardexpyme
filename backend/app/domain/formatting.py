from decimal import Decimal
from urllib.parse import quote

_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def format_cop(amount: Decimal) -> str:
    """Formatea pesos colombianos sin centavos: 1250000 -> $1.250.000."""
    rounded = int(amount.quantize(Decimal("1")))
    return f"${rounded:,}".replace(",", ".")


def format_document(doc_type: str, doc_number: str, dv: int | None = None) -> str:
    if doc_type == "NIT" and dv is not None:
        return f"NIT {doc_number}-{dv}"
    return f"{doc_type} {doc_number}"


def sanitize_excel_cell(value: str | None) -> str:
    """Previene Formula Injection en Excel/LibreOffice neutralizando prefijos."""
    text = (value or "").strip()
    if text and text.startswith(_FORMULA_PREFIXES):
        return f"'{text}"
    return text


def sanitize_pdf_text(value: str | None) -> str:
    """Evita errores de codificacion en fuentes base Latin-1 de fpdf2."""
    text = (value or "").replace("—", "-").replace("–", "-")
    text = text.replace("“", '"').replace("”", '"').replace("’", "'")
    return text.encode("latin-1", "replace").decode("latin-1")


def build_whatsapp_url(phone: str | None, message: str) -> str | None:
    if not phone or not phone.isdigit() or not phone.startswith("57") or len(phone) != 12:
        return None
    return f"https://wa.me/{phone}?text={quote(message, safe='')}"