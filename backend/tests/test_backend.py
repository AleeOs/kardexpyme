from datetime import UTC, date, datetime
from decimal import Decimal
from io import BytesIO
from uuid import UUID, uuid4

import pytest
from openpyxl import load_workbook
from pydantic import ValidationError

from app.application.dtos import CreateQuoteRequest
from app.application.use_cases import (
    ExportQuoteDocumentUseCase,
    ExportSalesReportUseCase,
)
from app.core.exceptions import (
    BusinessRuleError,
    ExportFormatError,
    ForbiddenActionError,
)
from app.core.rate_limit import SlidingWindowRateLimiter
from app.domain.entities import (
    AuthenticatedUser,
    BusinessInfo,
    CustomerInfo,
    QuoteCommandResult,
    QuoteDetail,
    QuoteItemRecord,
    QuoteLineInput,
    SaleSummaryRow,
)
from app.domain.formatting import (
    build_whatsapp_url,
    format_cop,
    format_document,
    sanitize_excel_cell,
)
from app.infrastructure.exporters import ExporterFactory


def _sample_business() -> BusinessInfo:
    return BusinessInfo(
        id=uuid4(),
        name="Ferreteria Demo Cauca",
        doc_type="NIT",
        doc_number="900123456",
        dv=7,
        department="Cauca",
        city="Popayán",
        phone="573001234567",
    )


def _sample_quote(business: BusinessInfo, status: str = "draft") -> QuoteDetail:
    return QuoteDetail(
        id=uuid4(),
        quote_number=1,
        status=status,
        subtotal=Decimal("100000.00"),
        tax_total=Decimal("19000.00"),
        total=Decimal("119000.00"),
        notes="Entrega en tienda.",
        valid_until=date.today(),
        created_at=datetime.now(UTC),
        converted_at=datetime.now(UTC) if status == "converted" else None,
        customer=CustomerInfo(
            full_name="Carlos Perez",
            doc_type="CC",
            doc_number="1061700123",
            phone="573109876543",
        ),
        business=business,
        items=(
            QuoteItemRecord(
                sku="MART-01",
                name="Martillo carpintero",
                quantity=2,
                unit_price=Decimal("50000.00"),
                tax_rate=Decimal("19"),
                line_subtotal=Decimal("100000.00"),
                line_tax=Decimal("19000.00"),
                line_total=Decimal("119000.00"),
            ),
        ),
    )


class InMemoryQuoteRepository:
    def __init__(
        self,
        business: BusinessInfo,
        quotes: list[QuoteDetail],
        sales: list[SaleSummaryRow],
    ) -> None:
        self._business = business
        self._quotes = {q.id: q for q in quotes}
        self._sales = sales

    def get_business_info(self, business_id: UUID) -> BusinessInfo | None:
        return self._business if self._business.id == business_id else None

    def create_quote(
        self,
        customer_id: UUID,
        items: list[QuoteLineInput],
        notes: str | None,
        valid_until: date | None,
    ) -> QuoteCommandResult:
        raise NotImplementedError

    def confirm_sale(self, quote_id: UUID) -> QuoteCommandResult:
        raise NotImplementedError

    def get_quote_detail(self, quote_id: UUID) -> QuoteDetail | None:
        return self._quotes.get(quote_id)

    def list_converted_sales(
        self,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> list[SaleSummaryRow]:
        return self._sales


def test_colombia_formatting_helpers() -> None:
    assert format_cop(Decimal("1250000.00")) == "$1.250.000"
    assert format_document("NIT", "900123456", 7) == "NIT 900123456-7"
    assert format_document("CC", "1061700123", None) == "CC 1061700123"
    url = build_whatsapp_url("573109876543", "Hola #1")
    assert url == "https://wa.me/573109876543?text=Hola%20%231"
    assert build_whatsapp_url("3109876543", "Hola") is None


def test_entity_invariants_block_invalid_data() -> None:
    with pytest.raises(BusinessRuleError):
        CustomerInfo(full_name="Ana", doc_type="CC", doc_number="123456", dv=5)

    with pytest.raises(BusinessRuleError):
        QuoteItemRecord(
            sku="X1",
            name="Item",
            quantity=1,
            unit_price=Decimal("1000"),
            tax_rate=Decimal("16"),
            line_subtotal=Decimal("1000"),
            line_tax=Decimal("160"),
            line_total=Decimal("1160"),
        )


def test_create_quote_dto_forbids_tampered_fields_and_duplicates() -> None:
    with pytest.raises(ValidationError):
        CreateQuoteRequest.model_validate(
            {
                "customer_id": str(uuid4()),
                "items": [{"product_id": str(uuid4()), "quantity": 1, "unit_price": 0}],
            }
        )

    dup_id = str(uuid4())
    with pytest.raises(ValidationError):
        CreateQuoteRequest.model_validate(
            {
                "customer_id": str(uuid4()),
                "items": [
                    {"product_id": dup_id, "quantity": 1},
                    {"product_id": dup_id, "quantity": 2},
                ],
            }
        )


def test_sanitize_excel_cell_neutralizes_formulas() -> None:
    assert sanitize_excel_cell("=CMD|' /C calc'!A0") == "'=CMD|' /C calc'!A0"
    assert sanitize_excel_cell("+1+1") == "'+1+1"
    assert sanitize_excel_cell("-5") == "'-5"
    assert sanitize_excel_cell("@SUM(A1)") == "'@SUM(A1)"


def test_export_quote_and_receipt_business_rule() -> None:
    business = _sample_business()
    draft = _sample_quote(business, status="draft")
    converted = _sample_quote(business, status="converted")
    repo = InMemoryQuoteRepository(business, [draft, converted], [])

    pdf_bytes, media, filename = ExportQuoteDocumentUseCase(
        repo, ExporterFactory.for_quote("quote")
    ).execute(draft.id)
    assert media == "application/pdf"
    assert filename == "cotizacion_1.pdf"
    assert pdf_bytes.startswith(b"%PDF")

    with pytest.raises(BusinessRuleError):
        ExportQuoteDocumentUseCase(
            repo, ExporterFactory.for_quote("receipt"), require_converted=True
        ).execute(draft.id)

    rec_bytes, _, rec_name = ExportQuoteDocumentUseCase(
        repo, ExporterFactory.for_quote("receipt"), require_converted=True
    ).execute(converted.id)
    assert rec_name == "comprobante_1.pdf"
    assert rec_bytes.startswith(b"%PDF")

    with pytest.raises(ExportFormatError):
        ExporterFactory.for_quote("docx")


def test_sales_excel_checks_role_and_sanitizes_cells() -> None:
    business = _sample_business()
    sales = [
        SaleSummaryRow(
            quote_number=1,
            converted_at=datetime.now(UTC),
            customer_name="=EVIL()",
            customer_doc="CC 1061700123",
            subtotal=Decimal("100000"),
            tax_total=Decimal("19000"),
            total=Decimal("119000"),
            notes="+malicioso",
        )
    ]
    repo = InMemoryQuoteRepository(business, [], sales)

    vendedor = AuthenticatedUser(
        id=uuid4(),
        email="v@demo.co",
        business_id=business.id,
        full_name="Vendedor",
        role="vendedor",
        access_token="fake",
    )
    admin = AuthenticatedUser(
        id=uuid4(),
        email="a@demo.co",
        business_id=business.id,
        full_name="Admin",
        role="admin",
        access_token="fake",
    )

    use_case = ExportSalesReportUseCase(repo, ExporterFactory.for_sales_report("xlsx"))
    with pytest.raises(ForbiddenActionError):
        use_case.execute(vendedor)

    xlsx_bytes, _, _ = use_case.execute(admin)
    assert xlsx_bytes.startswith(b"PK")

    wb = load_workbook(BytesIO(xlsx_bytes))
    ws = wb["Ventas"]
    assert ws["C6"].value == "'=EVIL()"
    assert ws["H6"].value == "'+malicioso"




def test_rate_limiter_blocks_excess_requests() -> None:
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    assert limiter.is_allowed("10.0.0.1") == (True, 0)
    assert limiter.is_allowed("10.0.0.1") == (True, 0)
    allowed, retry_after = limiter.is_allowed("10.0.0.1")
    assert allowed is False
    assert retry_after >= 1
    assert limiter.is_allowed("10.0.0.2") == (True, 0)    