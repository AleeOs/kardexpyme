from io import BytesIO

from fpdf import FPDF
from fpdf.enums import XPos, YPos
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

from app.core.exceptions import ExportFormatError
from app.domain.entities import BusinessInfo, QuoteDetail, SaleSummaryRow
from app.domain.formatting import (
    format_cop,
    format_document,
    sanitize_excel_cell,
    sanitize_pdf_text,
)
from app.domain.ports import QuoteDocumentExporter, SalesReportExporter

_LEGAL_DISCLAIMER = (
    "Documento interno de cotizacion / comprobante de venta. "
    "No valido como factura electronica de venta (DIAN)."
)


class _KardexPdf(FPDF):
    def footer(self) -> None:
        self.set_y(-16)
        self.set_font("Helvetica", "I", 8)
        self.set_text_color(100, 116, 139)
        self.cell(
            0,
            5,
            text=sanitize_pdf_text(_LEGAL_DISCLAIMER),
            align="C",
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        self.cell(0, 5, text=f"Pagina {self.page_no()}/{{nb}}", align="C")


class _BaseQuotePdfExporter:
    media_type = "application/pdf"
    extension = "pdf"
    document_title = "COTIZACION"
    filename_prefix = "cotizacion"

    def export(self, quote: QuoteDetail) -> bytes:
        pdf = _KardexPdf(format="Letter")
        pdf.alias_nb_pages()
        pdf.set_auto_page_break(auto=True, margin=22)
        pdf.add_page()

        # Encabezado del negocio
        pdf.set_font("Helvetica", "B", 16)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(
            120,
            8,
            text=sanitize_pdf_text(quote.business.name),
            new_x=XPos.RIGHT,
            new_y=YPos.TOP,
        )

        pdf.set_font("Helvetica", "B", 13)
        pdf.set_text_color(30, 64, 175)
        pdf.cell(
            0,
            8,
            text=sanitize_pdf_text(f"{self.document_title} #{quote.quote_number}"),
            align="R",
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )

        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(71, 85, 105)
        biz_doc = format_document(
            quote.business.doc_type,
            quote.business.doc_number,
            quote.business.dv,
        )
        pdf.cell(
            0,
            5,
            text=sanitize_pdf_text(f"{biz_doc} | {quote.business.city}, {quote.business.department}"),
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        if quote.business.phone:
            pdf.cell(
                0,
                5,
                text=sanitize_pdf_text(f"Tel/WhatsApp: +{quote.business.phone}"),
                new_x=XPos.LMARGIN,
                new_y=YPos.NEXT,
            )

        pdf.ln(5)

        # Datos del cliente
        pdf.set_fill_color(241, 245, 249)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(
            0,
            7,
            text="DATOS DEL CLIENTE",
            fill=True,
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )

        cust_doc = format_document(
            quote.customer.doc_type,
            quote.customer.doc_number,
            quote.customer.dv,
        )
        pdf.set_font("Helvetica", "", 9)
        pdf.cell(
            0,
            6,
            text=sanitize_pdf_text(f"Nombre: {quote.customer.full_name}  |  Documento: {cust_doc}"),
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        extra_date = (
            f"Fecha venta: {quote.converted_at.strftime('%Y-%m-%d %H:%M')}"
            if quote.converted_at
            else f"Fecha emision: {quote.created_at.strftime('%Y-%m-%d')}"
        )
        if quote.valid_until and not quote.converted_at:
            extra_date += f"  |  Valida hasta: {quote.valid_until.isoformat()}"
        pdf.cell(
            0,
            6,
            text=sanitize_pdf_text(extra_date),
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )

        pdf.ln(5)

        # Tabla de productos
        col_widths = (25, 75, 16, 26, 16, 32)
        headers = ("SKU", "Producto", "Cant.", "Precio Unit.", "IVA", "Total Linea")
        pdf.set_fill_color(30, 64, 175)
        pdf.set_text_color(255, 255, 255)
        pdf.set_font("Helvetica", "B", 9)
        for width, header in zip(col_widths, headers, strict=True):
            align = "R" if header in ("Cant.", "Precio Unit.", "IVA", "Total Linea") else "L"
            pdf.cell(width, 8, text=header, border=1, fill=True, align=align)
        pdf.ln()

        pdf.set_text_color(15, 23, 42)
        pdf.set_font("Helvetica", "", 9)
        for item in quote.items:
            pdf.cell(col_widths[0], 7, text=sanitize_pdf_text(item.sku[:14]), border=1)
            pdf.cell(col_widths[1], 7, text=sanitize_pdf_text(item.name[:42]), border=1)
            pdf.cell(col_widths[2], 7, text=str(item.quantity), border=1, align="R")
            pdf.cell(col_widths[3], 7, text=format_cop(item.unit_price), border=1, align="R")
            pdf.cell(col_widths[4], 7, text=f"{int(item.tax_rate)}%", border=1, align="R")
            pdf.cell(col_widths[5], 7, text=format_cop(item.line_total), border=1, align="R")
            pdf.ln()

        pdf.ln(4)

        # Totales
        for label, value, is_bold in (
            ("Subtotal", format_cop(quote.subtotal), False),
            ("IVA total", format_cop(quote.tax_total), False),
            ("TOTAL (COP)", format_cop(quote.total), True),
        ):
            pdf.set_font("Helvetica", "B" if is_bold else "", 11 if is_bold else 10)
            pdf.cell(158, 7, text=label, align="R")
            pdf.cell(32, 7, text=value, align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

        if quote.notes:
            pdf.ln(5)
            pdf.set_font("Helvetica", "B", 9)
            pdf.cell(0, 6, text="Observaciones:", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            pdf.set_font("Helvetica", "", 9)
            pdf.multi_cell(0, 5, text=sanitize_pdf_text(quote.notes))

        return bytes(pdf.output())


class QuotePdfExporter(_BaseQuotePdfExporter):
    document_title = "COTIZACION"
    filename_prefix = "cotizacion"


class ReceiptPdfExporter(_BaseQuotePdfExporter):
    document_title = "COMPROBANTE INTERNO DE VENTA"
    filename_prefix = "comprobante"


class SalesExcelExporter:
    media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    extension = "xlsx"

    def export(self, business: BusinessInfo, rows: list[SaleSummaryRow]) -> bytes:
        wb = Workbook()
        ws = wb.active
        ws.title = "Ventas"

        ws["A1"] = sanitize_excel_cell(f"Reporte de Ventas - {business.name}")
        ws["A1"].font = Font(size=14, bold=True, color="0F172A")
        ws["A2"] = sanitize_excel_cell(
            f"{format_document(business.doc_type, business.doc_number, business.dv)} | "
            f"{business.city}, {business.department}"
        )
        ws["A3"] = sanitize_excel_cell(_LEGAL_DISCLAIMER)
        ws["A3"].font = Font(italic=True, size=9, color="64748B")

        headers = (
            "Comprobante #",
            "Fecha Venta",
            "Cliente",
            "Documento",
            "Subtotal (COP)",
            "IVA (COP)",
            "Total (COP)",
            "Notas",
        )
        header_row = 5
        header_fill = PatternFill(start_color="1E40AF", end_color="1E40AF", fill_type="solid")
        for col_idx, title in enumerate(headers, start=1):
            cell = ws.cell(row=header_row, column=col_idx, value=title)
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = header_fill
            cell.alignment = Alignment(horizontal="center")

        for offset, row in enumerate(rows, start=1):
            r = header_row + offset
            ws.cell(row=r, column=1, value=row.quote_number)
            ws.cell(row=r, column=2, value=row.converted_at.strftime("%Y-%m-%d %H:%M"))
            ws.cell(row=r, column=3, value=sanitize_excel_cell(row.customer_name))
            ws.cell(row=r, column=4, value=sanitize_excel_cell(row.customer_doc))
            for col_idx, amount in ((5, row.subtotal), (6, row.tax_total), (7, row.total)):
                num_cell = ws.cell(row=r, column=col_idx, value=float(amount))
                num_cell.number_format = '"$ "#,##0'
            ws.cell(row=r, column=8, value=sanitize_excel_cell(row.notes))

        if rows:
            last_row = header_row + len(rows)
            total_row = last_row + 1
            ws.cell(row=total_row, column=4, value="TOTALES:").font = Font(bold=True)
            for col_letter in ("E", "F", "G"):
                total_cell = ws[f"{col_letter}{total_row}"]
                total_cell.value = f"=SUM({col_letter}{header_row + 1}:{col_letter}{last_row})"
                total_cell.font = Font(bold=True)
                total_cell.number_format = '"$ "#,##0'

        widths = (15, 19, 32, 22, 18, 16, 18, 30)
        for idx, width in enumerate(widths, start=1):
            ws.column_dimensions[chr(64 + idx)].width = width

        buffer = BytesIO()
        wb.save(buffer)
        return buffer.getvalue()


class ExporterFactory:
    """Factory + Strategy: agrega nuevos formatos (ej. tirilla 80mm) sin tocar casos de uso."""

    _QUOTE_EXPORTERS: dict[str, type[QuoteDocumentExporter]] = {
        "quote": QuotePdfExporter,
        "receipt": ReceiptPdfExporter,
    }
    _SALES_EXPORTERS: dict[str, type[SalesReportExporter]] = {
        "xlsx": SalesExcelExporter,
    }

    @classmethod
    def for_quote(cls, kind: str) -> QuoteDocumentExporter:
        exporter_cls = cls._QUOTE_EXPORTERS.get(kind)
        if exporter_cls is None:
            raise ExportFormatError(f"Tipo de documento no soportado: {kind}")
        return exporter_cls()

    @classmethod
    def for_sales_report(cls, fmt: str) -> SalesReportExporter:
        exporter_cls = cls._SALES_EXPORTERS.get(fmt)
        if exporter_cls is None:
            raise ExportFormatError(f"Formato de reporte no soportado: {fmt}")
        return exporter_cls()