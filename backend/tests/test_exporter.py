from io import BytesIO

from openpyxl import load_workbook

from app.services.exporter import build_rows_workbook, default_export_columns


def test_workbook_writes_all_rows_to_one_sheet():
    rows = [
        {"value": 10, "name": "First row", "month": 10, "currency": "SYP"},
        {"value": 20, "name": "Second row", "month": 10, "currency": "USD"},
    ]

    workbook = load_workbook(BytesIO(build_rows_workbook(rows)))

    assert workbook.sheetnames == ["Payments"]
    sheet = workbook["Payments"]
    assert [cell.value for cell in sheet[1]] == [
        "Date",
        "Value",
        "Currency",
        "Name",
        "Description",
        "Month",
        "Source",
        "Type",
    ]
    assert sheet.max_row == 3
    assert [sheet.cell(row=row, column=4).value for row in (2, 3)] == [
        "First row",
        "Second row",
    ]


def test_workbook_uses_custom_columns_and_defaults():
    rows = [{"value": 5, "name": "Legacy", "kind": "refund"}]
    columns = [
        {"key": "value", "header": "Amount", "field": "value", "default": None},
        {"key": "currency", "header": "Cur", "field": "currency", "default": "SYP"},
        {"key": "kind", "header": "Kind", "field": "kind", "default": "payment"},
    ]

    workbook = load_workbook(BytesIO(build_rows_workbook(rows, columns)))

    sheet = workbook["Payments"]
    assert [cell.value for cell in sheet[1]] == ["Amount", "Cur", "Kind"]
    assert [cell.value for cell in sheet[2]] == [5, "SYP", "Refund"]


def test_workbook_escapes_formula_like_values():
    rows = [{"name": "=SUM(A1:A2)", "value": 1}]

    workbook = load_workbook(BytesIO(build_rows_workbook(rows)))

    assert workbook["Payments"].cell(row=2, column=4).value == "'=SUM(A1:A2)"


def test_default_columns_are_independent_copies():
    first = default_export_columns()
    first[0]["header"] = "Changed"

    assert default_export_columns()[0]["header"] == "Date"
