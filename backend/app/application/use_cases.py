from datetime import date
from uuid import UUID

from app.core.exceptions import (
    BusinessRuleError,
    EntityNotFoundError,
    ForbiddenActionError,
)
from app.domain.entities import (
    AuthenticatedUser,
    QuoteCommandResult,
    QuoteDetail,
    QuoteLineInput,
)
from app.domain.formatting import build_whatsapp_url, format_cop
from app.domain.ports import (
    QuoteDocumentExporter,
    QuoteRepository,
    SalesReportExporter,
    SalesReportRepository,
)


class CreateQuoteUseCase:
    def __init__(self, quote_repo: QuoteRepository) -> None:
        self._quote_repo = quote_repo

    def execute(
        self,
        customer_id: UUID,
        items: list[QuoteLineInput],
        notes: str | None = None,
        valid_until: date | None = None,
    ) -> QuoteCommandResult:
        if not items:
            raise BusinessRuleError("Debes incluir al menos un producto.")
        if valid_until is not None and valid_until < date.today():
            raise BusinessRuleError("La fecha de vigencia no puede estar en el pasado.")
        return self._quote_repo.create_quote(
            customer_id=customer_id,
            items=items,
            notes=notes,
            valid_until=valid_until,
        )


class ConfirmSaleUseCase:
    def __init__(self, quote_repo: QuoteRepository) -> None:
        self._quote_repo = quote_repo

    def execute(self, quote_id: UUID) -> QuoteCommandResult:
        return self._quote_repo.confirm_sale(quote_id)


class GetQuoteDetailUseCase:
    def __init__(self, quote_repo: QuoteRepository) -> None:
        self._quote_repo = quote_repo

    def execute(self, quote_id: UUID) -> tuple[QuoteDetail, str | None]:
        quote = self._quote_repo.get_quote_detail(quote_id)
        if quote is None:
            raise EntityNotFoundError("Cotizacion no encontrada.")

        doc_label = "comprobante de venta" if quote.status == "converted" else "cotizacion"
        message = (
            f"Hola {quote.customer.full_name}, desde {quote.business.name} "
            f"compartimos tu {doc_label} #{quote.quote_number} "
            f"por un total de {format_cop(quote.total)} COP."
        )
        return quote, build_whatsapp_url(quote.customer.phone, message)


class ExportQuoteDocumentUseCase:
    def __init__(
        self,
        quote_repo: QuoteRepository,
        exporter: QuoteDocumentExporter,
        require_converted: bool = False,
    ) -> None:
        self._quote_repo = quote_repo
        self._exporter = exporter
        self._require_converted = require_converted

    def execute(self, quote_id: UUID) -> tuple[bytes, str, str]:
        quote = self._quote_repo.get_quote_detail(quote_id)
        if quote is None:
            raise EntityNotFoundError("Cotizacion no encontrada.")
        if self._require_converted and quote.status != "converted":
            raise BusinessRuleError(
                "Solo puedes descargar comprobante de venta para cotizaciones ya confirmadas."
            )
        content = self._exporter.export(quote)
        filename = f"{self._exporter.filename_prefix}_{quote.quote_number}.{self._exporter.extension}"
        return content, self._exporter.media_type, filename


class ExportSalesReportUseCase:
    def __init__(
        self,
        report_repo: SalesReportRepository,
        exporter: SalesReportExporter,
    ) -> None:
        self._report_repo = report_repo
        self._exporter = exporter

    def execute(
        self,
        user: AuthenticatedUser,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> tuple[bytes, str, str]:
        if user.role != "admin":
            raise ForbiddenActionError("Solo un administrador puede exportar el reporte de ventas.")
        if date_from and date_to and date_from > date_to:
            raise BusinessRuleError("La fecha inicial no puede ser mayor que la fecha final.")

        business = self._report_repo.get_business_info(user.business_id)
        if business is None:
            raise EntityNotFoundError("Negocio no encontrado.")

        rows = self._report_repo.list_converted_sales(date_from=date_from, date_to=date_to)
        content = self._exporter.export(business, rows)
        filename = f"reporte_ventas_{business.city.lower().replace(' ', '_')}.{self._exporter.extension}"
        return content, self._exporter.media_type, filename