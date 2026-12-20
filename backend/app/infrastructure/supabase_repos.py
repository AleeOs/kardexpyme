from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from postgrest.exceptions import APIError
from supabase import Client, ClientOptions, create_client

from app.core.config import Settings
from app.core.exceptions import (
    BusinessRuleError,
    EntityNotFoundError,
    ForbiddenActionError,
)
from app.domain.entities import (
    BusinessInfo,
    CustomerInfo,
    QuoteCommandResult,
    QuoteDetail,
    QuoteItemRecord,
    QuoteLineInput,
    SaleSummaryRow,
)
from app.domain.formatting import format_document


def create_anon_client(settings: Settings) -> Client:
    options = ClientOptions(auto_refresh_token=False, persist_session=False)
    return create_client(settings.supabase_url, settings.supabase_anon_key, options=options)


def create_user_client(settings: Settings, access_token: str) -> Client:
    """Crea un cliente por peticion usando el JWT real del usuario (RLS activo)."""
    options = ClientOptions(
        headers={"Authorization": f"Bearer {access_token}"},
        auto_refresh_token=False,
        persist_session=False,
    )
    client = create_client(settings.supabase_url, settings.supabase_anon_key, options=options)
    client.postgrest.auth(access_token)
    return client


def _to_decimal(value: Any) -> Decimal:
    return Decimal(str(value))


def _parse_datetime(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _translate_api_error(exc: APIError) -> Exception:
    message = str(exc.message or "Error de base de datos.")
    lowered = message.lower()
    if "no encontrad" in lowered:
        return EntityNotFoundError(message)
    if "solo un administrador" in lowered or "no tienes permiso" in lowered:
        return ForbiddenActionError(message)
    return BusinessRuleError(message)


class SupabaseQuoteRepository:
    def __init__(self, client: Client, business_id: UUID) -> None:
        self._client = client
        self._business_id = business_id

    def get_business_info(self, business_id: UUID) -> BusinessInfo | None:
        try:
            resp = (
                self._client.table("businesses")
                .select("id, name, doc_type, doc_number, dv, department, city, address, phone, email")
                .eq("id", str(business_id))
                .limit(1)
                .execute()
            )
        except APIError as exc:
            raise _translate_api_error(exc) from exc

        if not resp.data:
            return None
        row = resp.data[0]
        return BusinessInfo(
            id=UUID(row["id"]),
            name=row["name"],
            doc_type=row["doc_type"],
            doc_number=row["doc_number"],
            dv=row.get("dv"),
            department=row["department"],
            city=row["city"],
            address=row.get("address"),
            phone=row.get("phone"),
            email=row.get("email"),
        )

    def create_quote(
        self,
        customer_id: UUID,
        items: list[QuoteLineInput],
        notes: str | None,
        valid_until: date | None,
    ) -> QuoteCommandResult:
        try:
            resp = self._client.rpc(
                "create_quote",
                {
                    "p_customer_id": str(customer_id),
                    "p_items": [
                        {"product_id": str(item.product_id), "quantity": item.quantity}
                        for item in items
                    ],
                    "p_notes": notes,
                    "p_valid_until": valid_until.isoformat() if valid_until else None,
                },
            ).execute()
        except APIError as exc:
            raise _translate_api_error(exc) from exc

        data = resp.data
        return QuoteCommandResult(
            id=UUID(data["id"]),
            quote_number=int(data["quote_number"]),
            status=data["status"],
            subtotal=_to_decimal(data["subtotal"]),
            tax_total=_to_decimal(data["tax_total"]),
            total=_to_decimal(data["total"]),
        )

    def confirm_sale(self, quote_id: UUID) -> QuoteCommandResult:
        try:
            resp = self._client.rpc(
                "confirm_quote_sale",
                {"p_quote_id": str(quote_id)},
            ).execute()
        except APIError as exc:
            raise _translate_api_error(exc) from exc

        data = resp.data
        return QuoteCommandResult(
            id=UUID(data["id"]),
            quote_number=int(data["quote_number"]),
            status=data["status"],
            total=_to_decimal(data["total"]),
        )

    def get_quote_detail(self, quote_id: UUID) -> QuoteDetail | None:
        business = self.get_business_info(self._business_id)
        if business is None:
            return None

        try:
            resp = (
                self._client.table("quotes")
                .select(
                    "id, quote_number, status, subtotal, tax_total, total, notes, "
                    "valid_until, created_at, converted_at, "
                    "customers(full_name, doc_type, doc_number, dv, phone, email, city), "
                    "quote_items(product_sku_snapshot, product_name_snapshot, quantity, "
                    "unit_price, tax_rate, line_subtotal, line_tax, line_total)"
                )
                .eq("id", str(quote_id))
                .limit(1)
                .execute()
            )
        except APIError as exc:
            raise _translate_api_error(exc) from exc

        if not resp.data:
            return None

        row = resp.data[0]
        cust = row["customers"]
        items = tuple(
            QuoteItemRecord(
                sku=item["product_sku_snapshot"],
                name=item["product_name_snapshot"],
                quantity=int(item["quantity"]),
                unit_price=_to_decimal(item["unit_price"]),
                tax_rate=_to_decimal(item["tax_rate"]),
                line_subtotal=_to_decimal(item["line_subtotal"]),
                line_tax=_to_decimal(item["line_tax"]),
                line_total=_to_decimal(item["line_total"]),
            )
            for item in row["quote_items"]
        )
        return QuoteDetail(
            id=UUID(row["id"]),
            quote_number=int(row["quote_number"]),
            status=row["status"],
            subtotal=_to_decimal(row["subtotal"]),
            tax_total=_to_decimal(row["tax_total"]),
            total=_to_decimal(row["total"]),
            notes=row.get("notes"),
            valid_until=date.fromisoformat(row["valid_until"]) if row.get("valid_until") else None,
            created_at=_parse_datetime(row["created_at"]),
            converted_at=_parse_datetime(row["converted_at"]) if row.get("converted_at") else None,
            customer=CustomerInfo(
                full_name=cust["full_name"],
                doc_type=cust["doc_type"],
                doc_number=cust["doc_number"],
                dv=cust.get("dv"),
                phone=cust.get("phone"),
                email=cust.get("email"),
                city=cust.get("city"),
            ),
            business=business,
            items=items,
        )

    def list_converted_sales(
        self,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> list[SaleSummaryRow]:
        query = (
            self._client.table("quotes")
            .select(
                "quote_number, converted_at, subtotal, tax_total, total, notes, "
                "customers(full_name, doc_type, doc_number, dv)"
            )
            .eq("status", "converted")
            .order("converted_at", desc=True)
        )
        if date_from is not None:
            query = query.gte("converted_at", f"{date_from.isoformat()}T00:00:00-05:00")
        if date_to is not None:
            query = query.lte("converted_at", f"{date_to.isoformat()}T23:59:59.999999-05:00")

        try:
            resp = query.execute()
        except APIError as exc:
            raise _translate_api_error(exc) from exc

        results: list[SaleSummaryRow] = []
        for row in resp.data:
            cust = row["customers"]
            results.append(
                SaleSummaryRow(
                    quote_number=int(row["quote_number"]),
                    converted_at=_parse_datetime(row["converted_at"]),
                    customer_name=cust["full_name"],
                    customer_doc=format_document(
                        cust["doc_type"], cust["doc_number"], cust.get("dv")
                    ),
                    subtotal=_to_decimal(row["subtotal"]),
                    tax_total=_to_decimal(row["tax_total"]),
                    total=_to_decimal(row["total"]),
                    notes=row.get("notes"),
                )
            )
        return results