from datetime import date
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status

from app.api.dependencies import get_quote_repository
from app.application.dtos import (
    CreateQuoteRequest,
    QuoteCommandResponse,
    QuoteDetailResponse,
    QuoteItemResponse,
    UserProfileResponse,
)
from app.application.use_cases import (
    ConfirmSaleUseCase,
    CreateQuoteUseCase,
    ExportQuoteDocumentUseCase,
    ExportSalesReportUseCase,
    GetQuoteDetailUseCase,
)
from app.core.security import get_current_user, require_roles
from app.domain.entities import AuthenticatedUser, QuoteLineInput
from app.domain.formatting import format_document
from app.domain.ports import QuoteRepository, SalesReportRepository
from app.infrastructure.exporters import ExporterFactory

router = APIRouter()


@router.get("/health", tags=["Sistema"])
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "kardexpyme-api"}


@router.get("/api/v1/auth/me", response_model=UserProfileResponse, tags=["Auth"])
def get_me(user: AuthenticatedUser = Depends(get_current_user)) -> UserProfileResponse:
    return UserProfileResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        business_id=user.business_id,
    )


@router.post(
    "/api/v1/quotes",
    response_model=QuoteCommandResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Cotizaciones"],
)
def create_quote(
    payload: CreateQuoteRequest,
    _user: AuthenticatedUser = Depends(get_current_user),
    repo: QuoteRepository = Depends(get_quote_repository),
) -> QuoteCommandResponse:
    use_case = CreateQuoteUseCase(repo)
    result = use_case.execute(
        customer_id=payload.customer_id,
        items=[
            QuoteLineInput(product_id=item.product_id, quantity=item.quantity)
            for item in payload.items
        ],
        notes=payload.notes,
        valid_until=payload.valid_until,
    )
    return QuoteCommandResponse(
        id=result.id,
        quote_number=result.quote_number,
        status=result.status,
        subtotal=result.subtotal,
        tax_total=result.tax_total,
        total=result.total,
    )


@router.get(
    "/api/v1/quotes/{quote_id}",
    response_model=QuoteDetailResponse,
    tags=["Cotizaciones"],
)
def get_quote_detail(
    quote_id: UUID,
    _user: AuthenticatedUser = Depends(get_current_user),
    repo: QuoteRepository = Depends(get_quote_repository),
) -> QuoteDetailResponse:
    quote, whatsapp_url = GetQuoteDetailUseCase(repo).execute(quote_id)
    return QuoteDetailResponse(
        id=quote.id,
        quote_number=quote.quote_number,
        status=quote.status,
        subtotal=quote.subtotal,
        tax_total=quote.tax_total,
        total=quote.total,
        notes=quote.notes,
        valid_until=quote.valid_until,
        created_at=quote.created_at,
        converted_at=quote.converted_at,
        customer_name=quote.customer.full_name,
        customer_document=format_document(
            quote.customer.doc_type, quote.customer.doc_number, quote.customer.dv
        ),
        whatsapp_url=whatsapp_url,
        items=[
            QuoteItemResponse(
                sku=item.sku,
                name=item.name,
                quantity=item.quantity,
                unit_price=item.unit_price,
                tax_rate=item.tax_rate,
                line_subtotal=item.line_subtotal,
                line_tax=item.line_tax,
                line_total=item.line_total,
            )
            for item in quote.items
        ],
    )


@router.post(
    "/api/v1/quotes/{quote_id}/confirm",
    response_model=QuoteCommandResponse,
    tags=["Cotizaciones"],
)
def confirm_quote_sale(
    quote_id: UUID,
    _user: AuthenticatedUser = Depends(get_current_user),
    repo: QuoteRepository = Depends(get_quote_repository),
) -> QuoteCommandResponse:
    result = ConfirmSaleUseCase(repo).execute(quote_id)
    return QuoteCommandResponse(
        id=result.id,
        quote_number=result.quote_number,
        status=result.status,
        total=result.total,
    )


@router.get("/api/v1/quotes/{quote_id}/document", tags=["Documentos"])
def download_quote_document(
    quote_id: UUID,
    kind: Literal["quote", "receipt"] = Query(default="quote"),
    _user: AuthenticatedUser = Depends(get_current_user),
    repo: QuoteRepository = Depends(get_quote_repository),
) -> Response:
    exporter = ExporterFactory.for_quote(kind)
    content, media_type, filename = ExportQuoteDocumentUseCase(
        quote_repo=repo,
        exporter=exporter,
        require_converted=(kind == "receipt"),
    ).execute(quote_id)
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/api/v1/reports/sales/excel", tags=["Reportes"])
def download_sales_excel(
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    user: AuthenticatedUser = Depends(require_roles("admin")),
    repo: SalesReportRepository = Depends(get_quote_repository),
) -> Response:
    exporter = ExporterFactory.for_sales_report("xlsx")
    content, media_type, filename = ExportSalesReportUseCase(
        report_repo=repo,
        exporter=exporter,
    ).execute(user=user, date_from=date_from, date_to=date_to)
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )