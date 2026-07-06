"""
Motor de conciliação: casa lançamentos da fatura (saida do parser da fatura) com
lançamentos do controlador de gastos pessoal (parser do CSV do app).

Estrategia (guloso, 1-para-1, sempre com VALOR IDENTICO):
  passe 1: mesmo valor + mesma data (DD/MM)      -> confianca alta
  passe 2: mesmo valor + data proxima (<= 2 dias) -> confianca media
  passe 3: mesmo valor em qualquer data           -> confianca baixa

Nome do estabelecimento NAO e usado como chave porque o app costuma renomear os
lançamentos ("Assai 188 Campo Ruan" vs "ASSAI ATACADISTA"); valor+data e bem mais
confiavel. O nome aparece so no resultado, para o usuario conferir visualmente.

O que sobra dos dois lados vira "so_fatura" (gasto na fatura ainda nao lançado no
controlador) e "so_app" (lançamento no controlador sem correspondencia na fatura —
tipicamente duplicata, divergencia de centavos, ou gasto de outra origem).
"""
from datetime import datetime


def _to_date(ddmm: str, year: int = 2026):
    try:
        return datetime.strptime(f"{ddmm}/{year}", "%d/%m/%Y")
    except (ValueError, TypeError):
        return None


def _fatura_valor(valor_str: str) -> float:
    return float(valor_str.replace(".", "").replace(",", "."))


def _fatura_despesas(transactions_atual: list[dict]) -> list[dict]:
    """Filtra a lista da fatura para so despesas reais (exclui pagamentos e estornos negativos)."""
    out = []
    for t in transactions_atual:
        if t.get("secao") == "pagamento":
            continue
        val = round(_fatura_valor(t["valor"]), 2)
        if val < 0:  # PIX/pagamentos manuais lançados como negativos
            continue
        out.append({
            "cartao": t["cartao"],
            "data": t["data"],
            "estabelecimento": t["estabelecimento"],
            "parcela": t.get("parcela", ""),
            "categoria_cidade": t.get("categoria_cidade", ""),
            "valor": val,
        })
    return out


def reconcile(transactions_atual: list[dict], app_rows: list[dict]) -> dict:
    fatura = _fatura_despesas(transactions_atual)
    app = [dict(r) for r in app_rows]  # copia defensiva

    used_f = [False] * len(fatura)
    used_a = [False] * len(app)
    matches = []

    def run_pass(predicate, label):
        for i, ft in enumerate(fatura):
            if used_f[i]:
                continue
            for j, ap in enumerate(app):
                if used_a[j]:
                    continue
                if ft["valor"] == ap["valor"] and predicate(ft, ap):
                    used_f[i] = used_a[j] = True
                    matches.append({
                        "confianca": label,
                        "valor": ft["valor"],
                        "fatura": ft,
                        "app": ap,
                    })
                    break

    def same_day(ft, ap):
        return ft["data"] and ft["data"] == ap["data"]

    def near_day(ft, ap, days=2):
        d1, d2 = _to_date(ft["data"]), _to_date(ap["data"])
        return d1 is not None and d2 is not None and abs((d1 - d2).days) <= days

    run_pass(same_day, "alta")
    run_pass(lambda f, a: near_day(f, a, 2), "media")
    run_pass(lambda f, a: True, "baixa")

    so_fatura = [ft for i, ft in enumerate(fatura) if not used_f[i]]
    so_app = [ap for j, ap in enumerate(app) if not used_a[j]]

    def soma(rows):
        return round(sum(r["valor"] for r in rows), 2)

    # resumo por titular do que ficou so na fatura (ajuda a ver o gap por pessoa)
    por_cartao = {}
    for ft in so_fatura:
        por_cartao[ft["cartao"]] = round(por_cartao.get(ft["cartao"], 0) + ft["valor"], 2)

    return {
        "conciliados": matches,
        "so_fatura": so_fatura,
        "so_app": so_app,
        "resumo": {
            "total_fatura_despesas": soma(fatura),
            "total_app": soma(app),
            "qtd_conciliados": len(matches),
            "valor_conciliado": soma([m["fatura"] for m in matches]),
            "qtd_so_fatura": len(so_fatura),
            "valor_so_fatura": soma(so_fatura),
            "so_fatura_por_cartao": por_cartao,
            "qtd_so_app": len(so_app),
            "valor_so_app": soma(so_app),
        },
    }


def _fmt(v: float) -> str:
    return f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def conciliados_to_csv(matches: list[dict]) -> str:
    import csv as _csv
    import io as _io
    buf = _io.StringIO()
    buf.write("﻿")
    w = _csv.writer(buf, delimiter=";")
    w.writerow(["confianca", "valor", "fatura_data", "fatura_estabelecimento",
                "fatura_cartao", "app_data", "app_descricao", "app_categoria"])
    for m in matches:
        f, a = m["fatura"], m["app"]
        w.writerow([m["confianca"], _fmt(m["valor"]), f["data"], f["estabelecimento"],
                    f["cartao"], a["data"], a["descricao"], a.get("categoria", "")])
    return buf.getvalue()


def so_fatura_to_csv(rows: list[dict]) -> str:
    import csv as _csv
    import io as _io
    buf = _io.StringIO()
    buf.write("﻿")
    w = _csv.writer(buf, delimiter=";")
    w.writerow(["cartao", "data", "estabelecimento", "parcela", "categoria_cidade", "valor"])
    for r in rows:
        w.writerow([r["cartao"], r["data"], r["estabelecimento"], r["parcela"],
                    r["categoria_cidade"], _fmt(r["valor"])])
    return buf.getvalue()


def so_app_to_csv(rows: list[dict]) -> str:
    import csv as _csv
    import io as _io
    buf = _io.StringIO()
    buf.write("﻿")
    w = _csv.writer(buf, delimiter=";")
    w.writerow(["data", "descricao", "valor", "categoria", "cartao", "observacoes"])
    for r in rows:
        w.writerow([r["data"], r["descricao"], _fmt(r["valor"]), r.get("categoria", ""),
                    r.get("cartao", ""), r.get("observacoes", "")])
    return buf.getvalue()
