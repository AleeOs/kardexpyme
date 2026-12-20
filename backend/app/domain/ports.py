from datetime import date
from typing import Protocol
from uuid import UUID

from app.domain.entities import (
    BusinessInfo,
    QuoteCommandResult,
    QuoteDetail,
    QuoteLineInput,
    SaleSummaryRow,
)


class QuoteRepository(Protocol):
    def create_quote(
        self,
        customer_id: UUID,
        items: list[QuoteLineInput],
        notes: str | None,
        valid_until: date | None,
    ) -> QuoteCommandResult: ...

    def confirm_sale(self, quote_id: UUID) -> QuoteCommandResult: ...

    def get_quote_detail(self, quote_id: UUID) -> QuoteDetail | None: ...


class SalesReportRepository(Protocol):
    def get_business_info(self, business_id: UUID) -> BusinessInfo | None: ...

    def list_converted_sales(
        self,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> list[SaleSummaryRow]: ...


class QuoteDocumentExporter(Protocol):
    media_type: str
    extension: str
    filename_prefix: str

    def export(self, quote: QuoteDetail) -> bytes: ...


class SalesReportExporter(Protocol):
    media_type: str
    extension: str

    def export(self, business: BusinessInfo, rows: list[SaleSummaryRow]) -> bytes: ...