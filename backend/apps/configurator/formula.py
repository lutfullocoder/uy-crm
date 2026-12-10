"""Formula maydoni: xavfsiz hisoblash (eval ishlatilmaydi).

Ruxsat: son, maydon kodi (son / summa turidagi), + - * / va qavslar. Bo'sh maydon 0 deb olinadi;
formuladagi hamma maydon bo'sh bo'lsa natija ham bo'sh. Nolga bo'lish — bo'sh."""
import ast
from decimal import Decimal, DivisionByZero, InvalidOperation

_BIN = {ast.Add: lambda a, b: a + b, ast.Sub: lambda a, b: a - b,
        ast.Mult: lambda a, b: a * b, ast.Div: lambda a, b: a / b}


class FormulaError(ValueError):
    pass


def _names(node) -> set[str]:
    if isinstance(node, ast.Expression):
        return _names(node.body)
    if isinstance(node, ast.BinOp) and type(node.op) in _BIN:
        return _names(node.left) | _names(node.right)
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        return _names(node.operand)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
        return set()
    if isinstance(node, ast.Name):
        return {node.id}
    raise FormulaError("Faqat maydon kodlari, raqamlar va + - * / ( ) ishlatiladi.")


def parse(expr: str, *, exclude: str | None = None) -> tuple[ast.Expression, set[str]]:
    """Formulani tekshiradi; (daraxt, ishlatilgan kodlar). Kodlar faol son/summa maydoni bo'lishi kerak."""
    from .models import CustomField, FieldType

    expr = (expr or "").strip()
    if not expr:
        raise FormulaError("Formula yozilmagan.")
    try:
        tree = ast.parse(expr, mode="eval")
    except SyntaxError:
        raise FormulaError("Formula noto'g'ri yozilgan.") from None
    names = _names(tree)
    if not names:
        raise FormulaError("Formulada kamida bitta maydon kodi bo'lishi kerak.")
    if exclude in names:
        raise FormulaError("Formula o'zini ishlata olmaydi.")
    ok = set(CustomField.objects.filter(code__in=names, is_active=True,
                                        field_type__in=[FieldType.NUMBER, FieldType.MONEY])
             .values_list("code", flat=True))
    bad = sorted(names - ok)
    if bad:
        raise FormulaError(f"Son yoki summa turidagi faol maydon emas: {', '.join(bad)}")
    return tree, names


def _eval(node, values: dict) -> Decimal:
    if isinstance(node, ast.Expression):
        return _eval(node.body, values)
    if isinstance(node, ast.BinOp):
        return _BIN[type(node.op)](_eval(node.left, values), _eval(node.right, values))
    if isinstance(node, ast.UnaryOp):
        v = _eval(node.operand, values)
        return -v if isinstance(node.op, ast.USub) else v
    if isinstance(node, ast.Constant):
        return Decimal(str(node.value))
    return Decimal(str(values.get(node.id) or 0))


def evaluate(expr: str, values: dict):
    """custom_data bo'yicha natija: int / float yoki None."""
    try:
        tree = ast.parse(expr, mode="eval")
        names = _names(tree)
    except (SyntaxError, FormulaError):
        return None
    if all(values.get(n) in (None, "") for n in names):
        return None
    try:
        result = _eval(tree, values)
    except (DivisionByZero, InvalidOperation, ZeroDivisionError):
        return None
    result = result.quantize(Decimal("0.01"))
    return int(result) if result == result.to_integral_value() else float(result)
