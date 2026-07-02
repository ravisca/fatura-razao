import io
import logging

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pathlib import Path

from .fatura_parser import parse_fatura, to_csv_string, FaturaParseError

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
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
