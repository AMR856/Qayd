from io import BytesIO

from httpx import AsyncClient
from openpyxl import load_workbook

from tests.conftest import create_user


async def test_whatsapp_parse_and_export(client: AsyncClient):
    await create_user(client)

    text = "17/11/2026, 9:05 PM - Ahmed: 550 علي فاتورة نجارة\n"
    parsed = await client.post(
        "/api/whatsapp/parse",
        data={"date_order": "dmy"},
        files={"file": ("chat.txt", text.encode("utf-8"), "text/plain")},
    )
    assert parsed.status_code == 200, parsed.text
    body = parsed.json()
    assert body["row_count"] == 1
    assert body["rows"][0]["value"] == 550
    assert body["rows"][0]["name"] == "علي"
    assert body["rows"][0]["sender"] == "Ahmed"
    assert [column["key"] for column in body["columns"]] == [
        "date",
        "sender",
        "value",
        "currency",
        "name",
        "description",
        "month",
        "source",
        "kind",
    ]

    exported = await client.post(
        "/api/whatsapp/export.xlsx",
        json={"rows": body["rows"]},
    )
    assert exported.status_code == 200, exported.text
    assert exported.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert len(exported.content) > 1000
    workbook = load_workbook(BytesIO(exported.content))
    assert workbook.sheetnames == ["Payments"]
    assert [cell.value for cell in workbook["Payments"][1]] == [
        "Date",
        "Sender",
        "Value",
        "Currency",
        "Name",
        "Description",
        "Month",
        "Source",
        "Type",
    ]
    assert workbook["Payments"].cell(row=2, column=5).value == "علي"


async def test_whatsapp_rejects_invalid_date_order(client: AsyncClient):
    await create_user(client)

    response = await client.post(
        "/api/whatsapp/parse",
        data={"date_order": "ymd"},
        files={"file": ("chat.txt", b"17/11/2026, 9:05 PM - Ahmed: hi", "text/plain")},
    )
    assert response.status_code == 422
