import io
import logging

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pathlib import Path

from .fatura_parser import parse_fatura, to_csv_string, FaturaParseError
from .app_csv_parser import parse_app_csv, AppCsvParseError
from .reconcile import (
    reconcile,
    conciliados_to_csv,
    so_fatura_to_csv,
    so_app_to_csv,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("fatura-api")

MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB

app = FastAPI(title="Fatura Itau Parser")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/api/parse")
async def parse(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Envie um arquivo PDF.")

    contents = await file.read()
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Arquivo muito grande (limite 20 MB).")
    if not contents:
        raise HTTPException(status_code=400, detail="Arquivo vazio.")

    try:
        result = parse_fatura(io.BytesIO(contents))
    except FaturaParseError as exc:
        logger.info("Falha esperada ao processar fatura: %s", exc)
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception:
        logger.exception("Erro inesperado ao processar fatura")
        raise HTTPException(status_code=500, detail="Erro interno ao processar o PDF.")

    result["csv_atual"] = to_csv_string(result["transactions_atual"])
    result["csv_futuras"] = to_csv_string(result["transactions_futuras"])
    return result


@app.post("/api/reconcile")
async def reconcile_endpoint(
    fatura: UploadFile = File(...),
    app_csv: UploadFile = File(...),
):
    if not fatura.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="A fatura deve ser um arquivo PDF.")
    if not app_csv.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="O extrato do app deve ser um arquivo CSV.")

    fatura_bytes = await fatura.read()
    app_bytes = await app_csv.read()
    if len(fatura_bytes) > MAX_UPLOAD_BYTES or len(app_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Arquivo muito grande (limite 20 MB).")
    if not fatura_bytes or not app_bytes:
        raise HTTPException(status_code=400, detail="Um dos arquivos está vazio.")

    try:
        fatura_result = parse_fatura(io.BytesIO(fatura_bytes))
    except FaturaParseError as exc:
        logger.info("Falha esperada ao processar fatura: %s", exc)
        raise HTTPException(status_code=422, detail=f"Fatura: {exc}")
    except Exception:
        logger.exception("Erro inesperado ao processar fatura na conciliação")
        raise HTTPException(status_code=500, detail="Erro interno ao processar o PDF da fatura.")

    try:
        app_rows = parse_app_csv(app_bytes)
    except AppCsvParseError as exc:
        logger.info("Falha esperada ao processar CSV do app: %s", exc)
        raise HTTPException(status_code=422, detail=f"CSV do app: {exc}")
    except Exception:
        logger.exception("Erro inesperado ao processar CSV do app")
        raise HTTPException(status_code=500, detail="Erro interno ao processar o CSV do app.")

    result = reconcile(fatura_result["transactions_atual"], app_rows)
    result["vencimento"] = fatura_result.get("vencimento", "")
    result["cardholders"] = fatura_result.get("cardholders", [])
    result["csv_conciliados"] = conciliados_to_csv(result["conciliados"])
    result["csv_so_fatura"] = so_fatura_to_csv(result["so_fatura"])
    result["csv_so_app"] = so_app_to_csv(result["so_app"])
    return result


@app.get("/api/health")
async def health():
    return {"status": "ok"}


# Serve o build do frontend (SPA) se existir, para deploy em container unico.
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "static"
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{full_path:path}")
    async def spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            # assets tem hash no nome -> podem ser cacheados agressivamente
            return FileResponse(candidate)
        # index.html nunca deve ser cacheado, senao o usuario fica preso numa versao
        # antiga apos um deploy (o HTML referencia os bundles com hash).
        return FileResponse(
            FRONTEND_DIST / "index.html",
            headers={"Cache-Control": "no-cache, must-revalidate"},
        )
