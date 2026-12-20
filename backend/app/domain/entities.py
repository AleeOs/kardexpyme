from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from app.core.exceptions import BusinessRuleError

ALLOWED_DOC_TYPES = ("CC", "NIT", "CE", "PPT", "PASAPORTE")
ALLOWED_TAX_RATES = (Decimal("0"), Decimal("5"), Decimal("19"))
ALLOWED_ROLES = ("admin", "vendedor")


@dataclass(frozen=True)
class AuthenticatedUser:
    id: UUID
    email: str | None
    business_id: UUID
    full_name: str
    role: str
    access_token: str

    def __post_init__(self) -> None:
        if self.role not in ALLOWED_ROLES:
            raise BusinessRuleError(f"Rol no valido: {self.role}")


@dataclass(frozen=True)
class BusinessInfo:
    id: UUID
    name: str
    doc_type: str
    doc_number: str
    dv: int | None
    department: str
    city: str
    address: str | None = None
    phone: str | None = None
    email: str | None = None

    def __post_init__(self) -> None:
        if self.doc_type not in ALLOWED_DOC_TYPES:
            raise BusinessRuleError(f"Tipo de documento no valido: {self.doc_type}")
        if self.doc_type != "NIT" and self.dv is not None:
            raise BusinessRuleError("Solo el NIT puede tener digito de verificacion (DV).")


@dataclass(frozen=True)
class CustomerInfo:
    full_name: str
    doc_type: str
    doc_number: str
    dv: int | None = None
    phone: str | None = None
    email: str | None = None
    city: str | None = None

    def __post_init__(self) -> None:
        if self.doc_type not in ALLOWED_DOC_TYPES:
            raise BusinessRuleError(f"Tipo de documento no valido: {self.doc_type}")
        if self.doc_type != "NIT" and self.dv is not None:
            raise BusinessRuleError("Solo el NIT puede tener digito de verificacion (DV).")


@dataclass(frozen=True)
class QuoteItemRecord:
    sku: str
    name: str
    quantity: int
    unit_price: Decimal
    tax_rate: Decimal
    line_subtotal: Decimal
    line_tax: Decimal
    line_total: Decimal

    def __post_init__(self) -> None:
        if self.quantity <= 0:
            raise BusinessRuleError("La cantidad debe ser mayor que cero.")
        if self.unit_price < 0:
            raise BusinessRuleError("El precio unitario no puede ser negativo.")
        if self.tax_rate not in ALLOWED_TAX_RATES:
            raise BusinessRuleError(f"Tarifa de IVA no permitida en Colombia: {self.tax_rate}%")
        if self.line_total != self.line_subtotal + self.line_tax:
            raise BusinessRuleError("Los totales de la linea no coinciden.")


@dataclass(frozen=True)
class QuoteDetail:
    id: UUID
    quote_number: int
    status: str
    subtotal: Decimal
    tax_total: Decimal
    total: Decimal
    notes: str | None
    valid_until: date | None
    created_at: datetime
    converted_at: datetime | None
    customer: CustomerInfo
    business: BusinessInfo
    items: tuple[QuoteItemRecord, ...]

    def __post_init__(self) -> None:
        if not self.items:
            raise BusinessRuleError("Una cotizacion debe tener al menos un item.")
        if self.total != self.subtotal + self.tax_total:
            raise BusinessRuleError("El total del documento no coincide con subtotal + IVA.")


@dataclass(frozen=True)
class SaleSummaryRow:
    quote_number: int
    converted_at: datetime
    customer_name: str
    customer_doc: str
    subtotal: Decimal
    tax_total: Decimal
    total: Decimal
    notes: str | None = None


@dataclass(frozen=True)
class QuoteLineInput:
    product_id: UUID
    quantity: int

    def __post_init__(self) -> None:
        if self.quantity <= 0:
            raise BusinessRuleError("La cantidad de cada producto debe ser mayor que cero.")


@dataclass(frozen=True)
class QuoteCommandResult:
    id: UUID
    quote_number: int
    status: str
    total: Decimal
    subtotal: Decimal | None = None
    tax_total: Decimal | None = None