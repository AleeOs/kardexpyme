from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class QuoteItemCreateDTO(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: UUID
    quantity: int = Field(gt=0, le=10000)


class CreateQuoteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    customer_id: UUID
    items: list[QuoteItemCreateDTO] = Field(min_length=1, max_length=100)
    notes: str | None = Field(default=None, max_length=500)
    valid_until: date | None = None

    @field_validator("items")
    @classmethod
    def ensure_unique_products(cls, items: list[QuoteItemCreateDTO]) -> list[QuoteItemCreateDTO]:
        seen: set[UUID] = set()
        for item in items:
            if item.product_id in seen:
                raise ValueError("No repitas el mismo producto; suma la cantidad en una sola linea.")
            seen.add(item.product_id)
        return items


class QuoteCommandResponse(BaseModel):
    id: UUID
    quote_number: int
    status: str
    subtotal: Decimal | None = None
    tax_total: Decimal | None = None
    total: Decimal


class QuoteItemResponse(BaseModel):
    sku: str
    name: str
    quantity: int
    unit_price: Decimal
    tax_rate: Decimal
    line_subtotal: Decimal
    line_tax: Decimal
    line_total: Decimal


class QuoteDetailResponse(BaseModel):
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
    customer_name: str
    customer_document: str
    whatsapp_url: str | None
    items: list[QuoteItemResponse]


class UserProfileResponse(BaseModel):
    id: UUID
    email: str | None
    full_name: str
    role: str
    business_id: UUID