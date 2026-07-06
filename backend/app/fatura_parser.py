"""
Parser de faturas de cartao Itau (layout "Gold" multi-titular, duas colunas por pagina).
Processa tudo em memoria — nao persiste o PDF nem os CSVs em disco.
"""
import pdfplumber
import re
import io
import csv
from collections import defaultdict

COL_THRESHOLD = 340.0

VALUE_RE = re.compile(r'^-?\d{1,3}(\.\d{3})*,\d{2}$')
DATE_RE = re.compile(r'^\d{2}/\d{2}$')
INSTALLMENT_RE = re.compile(r'^\d{2}/\d{2}$')
VENCIMENTO_RE = re.compile(r'Vencimento:\s*(\d{2}/\d{2}/\d{4})')

SUBTOTAL_PREFIXES = [
    'P Total dos pagamentos',
    'Lançamentos no cartão',
    'Lançamentos produtos e serviços',
    'L Total dos lançamentos atuais',
    'LTotal dos lançamentos atuais',
    'Próxima fatura',
    'Demais faturas',
    'Total para próximas faturas',
]

SECTION_HEADERS = [
    'Lançamentos: compras e saques',
    'Lançamentos: produtos e serviços',
    'Pagamentos efetuados',
    'Compras parceladas',
    'DATA ESTABELECIMENTO VALOR EM R$',
    'DATA VALOR EM R$',
    'DATA PRODUTOS/SERVIÇOS VALOR EM R$',
]

FIELDNAMES = ['cartao', 'data', 'estabelecimento', 'parcela', 'categoria_cidade', 'valor', 'secao']


class FaturaParseError(Exception):
    pass


def _get_lines(words, tol=2.0):
    if not words:
        return []
    ws = sorted(words, key=lambda w: (w['top'], w['x0']))
    lines = []
    current = [ws[0]]
    current_top = ws[0]['top']
    for w in ws[1:]:
        if abs(w['top'] - current_top) <= tol:
            current.append(w)
        else:
            lines.append(current)
            current = [w]
            current_top = w['top']
    lines.append(current)
    result = []
    for line_words in lines:
        lw = sorted(line_words, key=lambda w: w['x0'])
        result.append({'top': min(w['top'] for w in lw), 'text': ' '.join(w['text'] for w in lw)})
    return result


def _build_stream(pdf, first_page=1, last_page=None):
    if last_page is None:
        last_page = len(pdf.pages) - 2
    stream = []
    for page_idx in range(first_page, last_page + 1):
        page = pdf.pages[page_idx]
        words = page.extract_words()
        left = [w for w in words if w['x0'] < COL_THRESHOLD]
        right = [w for w in words if w['x0'] >= COL_THRESHOLD]
        stream.extend(_get_lines(left))
        stream.extend(_get_lines(right))
    return stream


def _is_noise(text):
    t = text.strip()
    if not t:
        return True
    if t in ('1', 'continua...'):
        return True
    if re.match(r'^\d{4} \d{4}$', t) or re.match(r'^0800', t):
        return True
    return any(t.startswith(h) or t == h for h in SECTION_HEADERS)


def _is_subtotal(text):
    t = text.strip()
    return any(t.startswith(p) for p in SUBTOTAL_PREFIXES)


def _parse_main_line(text):
    tokens = text.strip().split(' ')
    if not tokens or not DATE_RE.match(tokens[0]) or not VALUE_RE.match(tokens[-1]):
        return None
    date = tokens[0]
    value = tokens[-1]
    middle = tokens[1:-1]
    installment = None
    if middle and INSTALLMENT_RE.match(middle[-1]):
        installment = middle[-1]
        middle = middle[:-1]
    establishment = ' '.join(middle).strip()
    if not establishment:
        return None
    return {'date': date, 'establishment': establishment, 'installment': installment, 'value': value}


def _find_titular(pdf):
    text = pdf.pages[0].extract_text() or ''
    m = re.search(r'Titular\s+(.+)', text)
    return m.group(1).strip() if m else 'TITULAR'


def parse_fatura(pdf_source):
    """pdf_source: caminho (str) ou objeto file-like (ex: io.BytesIO) com os bytes do PDF."""
    try:
        with pdfplumber.open(pdf_source) as pdf:
            if len(pdf.pages) < 3:
                raise FaturaParseError('PDF nao parece ser uma fatura valida (poucas paginas).')

            titular = _find_titular(pdf)
            full_text = pdf.pages[0].extract_text() or ''
            m = VENCIMENTO_RE.search(full_text)
            vencimento = m.group(1) if m else 'desconhecido'

            stream = _build_stream(pdf)

            cardholder_names = {titular}
            for i, l in enumerate(stream):
                if l['text'].strip().startswith('Lançamentos no cartão'):
                    for j in range(i + 1, min(i + 4, len(stream))):
                        cand = stream[j]['text'].strip()
                        if (cand and not _is_noise(cand) and not _is_subtotal(cand)
                                and not _parse_main_line(cand) and not re.search(r'\d', cand)
                                and not cand.startswith('Lançamentos')
                                and 'internacionai' not in cand.lower()
                                and len(cand.split()) <= 5):
                            cardholder_names.add(cand)
                            break

            transactions = []
            current_cardholder = titular
            in_parceladas = False
            in_produtos = False

            i = 0
            n = len(stream)
            while i < n:
                text = stream[i]['text'].strip()

                if text in cardholder_names:
                    current_cardholder = text
                    in_parceladas = False
                    in_produtos = False
                    i += 1
                    continue

                if text.startswith('Compras parceladas'):
                    in_parceladas = True
                    i += 1
                    continue

                if text.startswith('Lançamentos: produtos e serviços') or text.startswith('DATA PRODUTOS'):
                    in_produtos = True
                    i += 1
                    continue

                if text.startswith('Lançamentos: compras e saques') or text.startswith('Pagamentos efetuados'):
                    in_produtos = False
                    i += 1
                    continue

                if _is_subtotal(text) or _is_noise(text):
                    i += 1
                    continue

                parsed = _parse_main_line(text)
                if parsed:
                    category_city = ''
                    consumed_extra = 0
                    if i + 1 < n:
                        next_text = stream[i + 1]['text'].strip()
                        if (not _is_noise(next_text) and not _is_subtotal(next_text)
                                and next_text not in cardholder_names
                                and not _parse_main_line(next_text)
                                and not next_text.startswith('Compras parceladas')):
                            category_city = next_text
                            consumed_extra = 1

                    if in_parceladas:
                        section = 'parceladas_futuras'
                    elif in_produtos:
                        section = 'produtos_servicos'
                    elif parsed['establishment'].lower().startswith('pagamento via conta'):
                        section = 'pagamento'
                    else:
                        section = 'compras_saques'

                    transactions.append({
                        'cartao': current_cardholder,
                        'data': parsed['date'],
                        'estabelecimento': parsed['establishment'],
                        'parcela': parsed['installment'] or '',
                        'categoria_cidade': category_city,
                        'valor': parsed['value'],
                        'secao': section,
                    })
                    i += 1 + consumed_extra
                    continue

                i += 1
    except FaturaParseError:
        raise
    except Exception as exc:
        raise FaturaParseError(f'Falha ao ler o PDF: {exc}') from exc

    if not transactions:
        raise FaturaParseError('Nenhum lançamento encontrado — confirme que é uma fatura Itaú neste formato.')

    atual = [t for t in transactions if t['secao'] != 'parceladas_futuras']
    futuras = [t for t in transactions if t['secao'] == 'parceladas_futuras']

    totals = defaultdict(float)
    for t in atual:
        if t['secao'] == 'pagamento':
            continue
        v = float(t['valor'].replace('.', '').replace(',', '.'))
        totals[t['cartao']] += v

    return {
        'vencimento': vencimento,
        'titular': titular,
        'cardholders': sorted(cardholder_names),
        'transactions_atual': atual,
        'transactions_futuras': futuras,
        'totals_por_cartao': dict(totals),
        'total_geral': sum(totals.values()),
    }


def to_csv_string(rows):
    buf = io.StringIO()
    buf.write('﻿')  # BOM para Excel abrir acentos corretamente
    writer = csv.DictWriter(buf, fieldnames=FIELDNAMES, delimiter=';')
    writer.writeheader()
    for r in rows:
        writer.writerow(r)
    return buf.getvalue()
