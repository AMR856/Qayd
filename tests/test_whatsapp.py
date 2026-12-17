from datetime import datetime

from app.services.parser import PaymentData
from app.services.whatsapp import (
    parse_whatsapp_export,
    process_whatsapp_export,
)


class FakeAIParser:
    enabled = True

    def __init__(self, payments: list[PaymentData]):
        self.payments = payments
        self.calls: list[list[str]] = []

    async def parse_many(self, texts, default_months=None, default_currencies=None):
        self.calls.append(list(texts))
        return [list(self.payments) for _ in texts]


def test_parse_ios_export_and_infer_date_order():
    text = (
        "[17/11/2026, 9:05:00 PM] Ahmed: 550 علي فاتورة نجارة\n"
        "[18/11/2026, 10:00 AM] Sara: 1350 عمرو محمد مهدي النص تسديد شهر 11\n"
    )

    parsed = parse_whatsapp_export(text)

    assert parsed.date_order == "dmy"
    assert parsed.date_order_ambiguous is False
    assert len(parsed.messages) == 2
    assert parsed.messages[0].sender == "Ahmed"
    assert parsed.messages[0].date == datetime(2026, 11, 17, 21, 5)
    assert parsed.senders == ["Ahmed", "Sara"]


def test_parse_android_export_with_arabic_digits():
    text = "١٧/١١/٢٠٢٦، ٩:٠٥ م - أحمد: ٥٥٠ علي فاتورة نجارة\n"

    parsed = parse_whatsapp_export(text, date_order="dmy")

    assert len(parsed.messages) == 1
    assert parsed.messages[0].sender == "أحمد"
    assert parsed.messages[0].date == datetime(2026, 11, 17, 21, 5)
    assert "550" in parsed.messages[0].body


async def test_process_with_builtin_parser():
    text = "[17/11/2026, 9:05:00 PM] Ahmed: 550 علي فاتورة نجارة\n"

    result = await process_whatsapp_export(text, date_order="dmy")

    assert result.errors == []
    assert result.message_count == 1
    assert result.row_count == 1
    row = result.rows[0]
    assert row["value"] == 550
    assert row["date"] == datetime(2026, 11, 17, 21, 5)
    assert row["sender"] == "Ahmed"
    assert row["month"] == 11
    assert row["name"] == "علي"
    assert row["description"] == "فاتورة نجارة"
    assert [column["key"] for column in result.columns] == [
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


async def test_unmatched_message_is_sent_to_ai():
    text = "[17/11/2026, 9:05:00 PM] Ahmed: أحمد دفع المبلغ المطلوب\n"
    ai = FakeAIParser(
        [
            PaymentData(
                value=700,
                name="أحمد",
                description="دفعة",
                month=11,
                source="كاش",
            )
        ]
    )

    result = await process_whatsapp_export(text, ai_parser=ai, date_order="dmy")

    assert ai.calls == [["أحمد دفع المبلغ المطلوب"]]
    assert result.errors == []
    assert result.row_count == 1
    assert result.unmatched_messages == 0
    assert result.rows[0]["value"] == 700
    assert result.rows[0]["name"] == "أحمد"


async def test_ai_is_not_called_when_builtin_matches():
    text = "[17/11/2026, 9:05:00 PM] Ahmed: 550 علي فاتورة نجارة\n"
    ai = FakeAIParser([])

    result = await process_whatsapp_export(text, ai_parser=ai, date_order="dmy")

    assert ai.calls == []
    assert result.row_count == 1


async def test_unmatched_message_is_counted_without_ai():
    text = "[17/11/2026, 9:05:00 PM] Ahmed: hello there\n"

    result = await process_whatsapp_export(text, date_order="dmy")

    assert result.row_count == 0
    assert result.unmatched_messages == 1


async def test_multiline_message_keeps_continuation_lines():
    text = (
        "[17/11/2026, 9:05:00 PM] Ahmed: 550 علي فاتورة نجارة\n"
        "ملاحظة إضافية\n"
        "[18/11/2026, 10:00 AM] Sara: 1350 علي فاتورة\n"
    )

    result = await process_whatsapp_export(text, date_order="dmy")

    assert result.message_count == 2
    assert result.row_count == 2
    assert "ملاحظة إضافية" in result.rows[0]["raw"]
