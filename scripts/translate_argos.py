"""
Traducción inglés → español sin servicios externos, con el modelo abierto de
Argos Translate (https://www.argosopentech.com, modelo en_es 1.0).

Para no arrastrar dependencias pesadas (argostranslate instala PyTorch),
usamos directamente sus dos piezas: SentencePiece (tokenizador) y
CTranslate2 (motor de traducción). Solo hace falta:

    pip install ctranslate2==4.9.2 sentencepiece==0.2.3

Entrada (stdin):  {"texts": ["Hello", "..."]}
Salida (stdout):  ["Hola", "..."]

El modelo (~90 MB) se descarga la primera vez en ARGOS_MODEL_DIR
(por defecto ~/.cache/fleeting-darkness/argos).
"""
import io
import json
import os
import re
import sys
import urllib.request
import zipfile

MODEL_URL = "https://argos-net.com/v1/translate-en_es-1_0.argosmodel"
BASE = os.environ.get("ARGOS_MODEL_DIR", os.path.expanduser("~/.cache/fleeting-darkness/argos"))
MODEL = os.path.join(BASE, "en_es")


def ensure_model():
    if os.path.exists(os.path.join(MODEL, "model", "model.bin")):
        return
    os.makedirs(BASE, exist_ok=True)
    print("Argos: descargando el modelo en→es…", file=sys.stderr)
    with urllib.request.urlopen(MODEL_URL, timeout=300) as r:
        data = r.read()
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        # Solo extraemos lo que usamos, y nunca fuera de BASE
        for name in z.namelist():
            if name.startswith("en_es/") and (name.startswith("en_es/model/") or name == "en_es/sentencepiece.model"):
                target = os.path.realpath(os.path.join(BASE, name))
                if not target.startswith(os.path.realpath(BASE)):
                    continue
                if name.endswith("/"):
                    os.makedirs(target, exist_ok=True)
                else:
                    os.makedirs(os.path.dirname(target), exist_ok=True)
                    with open(target, "wb") as fh:
                        fh.write(z.read(name))


# Frases: cortamos tras . ! ? seguidos de espacio y mayúscula, salvo iniciales
# ("Vera C. Rubin", "U.S. Navy") y abreviaturas comunes ("Dr.", "St.", "Mt.")
SENT = re.compile(r"(?<=[.!?…])(?<!\b[A-Z]\.)(?<!\bDr\.)(?<!\bSt\.)(?<!\bMt\.)(?<!\bvs\.)\s+(?=[A-Z0-9\"“(])")


def main():
    texts = json.load(sys.stdin)["texts"]
    ensure_model()
    import ctranslate2
    import sentencepiece

    sp = sentencepiece.SentencePieceProcessor(model_file=os.path.join(MODEL, "sentencepiece.model"))
    tr = ctranslate2.Translator(os.path.join(MODEL, "model"), device="cpu", inter_threads=2)

    # Aplanamos todas las frases de todos los textos en un solo lote
    pieces, owners = [], []
    for i, t in enumerate(texts):
        for s in SENT.split(t.strip()) if t.strip() else []:
            pieces.append(sp.encode(s, out_type=str))
            owners.append(i)
    results = tr.translate_batch(pieces, beam_size=4, max_batch_size=32) if pieces else []
    out = [[] for _ in texts]
    for owner, res in zip(owners, results):
        out[owner].append(sp.decode(res.hypotheses[0]))
    json.dump([" ".join(o) for o in out], sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
