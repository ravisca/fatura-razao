"""
Parser do CSV exportado pelo controlador de gastos pessoal (formato RecargaPay/
"Minhas Finanças"). Processa em memoria.

Colunas esperadas (cabecalho na primeira linha, valores entre aspas, campos podem
conter quebras de linha em "Observações"):
    Descrição, Valor, Encargos, Lançamento, Vencimento, Efetivação, Recorrência,
    Parcela, Parcelas, Categoria, Subcategoria, Cartão, Conta, Observações

- "Valor" vem com ponto decimal (ex: 294.62). Tratamos tambem o caso BR (294,62)
  defensivamente, caso o usuario exporte de outra fonte no futuro.
- "Lançamento" vem como DD/MM/YYYY HH:MM; extraimos DD/MM para casar com a fatura.
"""
import csv
import io
import re

# Cabecalhos minimos que identificam o formato; usados para dar erro claro.
REQUIRED_COLUMNS = {"Descrição", "Valor", "Lançamento"}


class AppCsvParseError(Exception):
    pass


def _parse_valor(raw: str) -> float:
    s = (raw or "").strip().replace("R$", "").replace(" ", "")
    if not s:
        raise ValueError("valor vazio")
    # Se tem virgula E ponto, o ultimo separador manda (formato BR: 1.234,56).
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        # so virgula -> decimal BR
        s = s.replace(",", ".")
    # so ponto (ou nenhum) -> ja esta no formato float
    return float(s)


def _parse_data(raw: str) -> str:
    """Extrai DD/MM de 'DD/MM/YYYY HH:MM' (ou variantes)."""
    m = re.match(r"\s*(\d{2}/\d{2})", raw or "")
    return m.group(1) if m else ""


def parse_app_csv(source) -> list[dict]:
    """source: bytes, str, ou file-like. Retorna lista de dicts normalizados."""
    if isinstance(source, bytes):
        text = source.decode("utf-8-sig", errors="replace")
    elif hasattr(source, "read"):
        data = source.read()
        text = data.decode("utf-8-sig", errors="replace") if isinstance(data, bytes) else data
    else:
        text = source

    reader = csv.DictReader(io.StringIO(text))
    if reader.fieldnames is None:
        raise AppCsvParseError("CSV vazio ou ilegível.")

    cols = {c.strip() for c in reader.fieldnames}
    missing = REQUIRED_COLUMNS - cols
    if missing:
        raise AppCsvParseError(
            "CSV não parece ser do controlador de gastos. "
            f"Colunas faltando: {', '.join(sorted(missing))}."
        )

    rows = []
    for raw in reader:
        # normaliza chaves (tira espacos acidentais)
        row = { (k.strip() if k else k): v for k, v in raw.items() }
        desc = (row.get("Descrição") or "").strip()
        valor_raw = row.get("Valor")
        if not desc and not valor_raw:
            continue
        try:
            valor = round(_parse_valor(valor_raw), 2)
        except (ValueError, TypeError):
            # linha sem valor numerico valido -> ignora silenciosamente
            continue
        rows.append({
            "descricao": desc,
            "valor": valor,
            "data": _parse_data(row.get("Lançamento", "")),
            "categoria": (row.get("Categoria") or "").strip(),
            "cartao": (row.get("Cartão") or "").strip(),
            "parcela": (row.get("Parcela") or "").strip(),
            "observacoes": (row.get("Observações") or "").strip(),
        })

    if not rows:
        raise AppCsvParseError("Nenhum lançamento válido encontrado no CSV do app.")

    return rows
