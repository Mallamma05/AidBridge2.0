"""Optional OCR for scanned PDFs and photos (Tesseract).

Everything is imported lazily, so the API still starts when the OCR packages
or the Tesseract program are missing. `available()` tells the API which case it is in.

Install:  pip install pytesseract pypdfium2 Pillow   +   the Tesseract program
  Windows: https://github.com/UB-Mannheim/tesseract/wiki  (tick Hindi and other languages)
  macOS:   brew install tesseract tesseract-lang
  Linux:   sudo apt install tesseract-ocr tesseract-ocr-hin tesseract-ocr-ben tesseract-ocr-tam tesseract-ocr-tel
"""
import io
import shutil

from .config import env


class OCRError(Exception):
    """OCR could not run. The message is safe to show to the user."""


def _cmd():
    return env("TESSERACT_CMD") or shutil.which("tesseract")


def available():
    try:
        import PIL  # noqa: F401
        import pytesseract  # noqa: F401
    except ImportError:
        return False
    return bool(_cmd())


def _tesseract():
    import pytesseract
    cmd = _cmd()
    if cmd:
        pytesseract.pytesseract.tesseract_cmd = cmd
    return pytesseract


def _languages(pt):
    """Use only the language packs that are installed (English is the floor)."""
    wanted = [x for x in (env("OCR_LANGS") or "eng+hin").split("+") if x]
    try:
        have = set(pt.get_languages(config=""))
    except Exception:  # noqa: BLE001
        have = {"eng"}
    return "+".join([x for x in wanted if x in have] or ["eng"])


def _prepare(img):
    """Grey, contrast, and a sensible size: this alone helps phone photos a lot."""
    from PIL import Image, ImageOps
    img = ImageOps.autocontrast(ImageOps.exif_transpose(img).convert("L"))
    longest = max(img.size)
    if longest < 1600:
        k = 1600 / longest
        img = img.resize((int(img.width * k), int(img.height * k)), Image.LANCZOS)
    elif longest > 3500:
        k = 3500 / longest
        img = img.resize((int(img.width * k), int(img.height * k)), Image.LANCZOS)
    return img


def _read(img, pt, lang):
    d = pt.image_to_data(_prepare(img), lang=lang, output_type=pt.Output.DICT)
    lines, confs = {}, []
    for i, word in enumerate(d["text"]):
        if not word.strip():
            continue
        try:
            c = float(d["conf"][i])
        except (TypeError, ValueError):
            c = -1
        if c >= 0:
            confs.append(c)
        lines.setdefault((d["block_num"][i], d["par_num"][i], d["line_num"][i]), []).append(word)
    return "\n".join(" ".join(w) for _, w in sorted(lines.items())), confs


def image_to_text(data):
    """Return (text, average confidence 0-100 or None, pages=1)."""
    if not available():
        raise OCRError("OCR is not installed on this server.")
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = 60_000_000
    pt = _tesseract()
    try:
        text, confs = _read(Image.open(io.BytesIO(data)), pt, _languages(pt))
    except Exception as e:  # noqa: BLE001
        raise OCRError("This image could not be read. Try a clearer, well-lit photo.") from e
    return text.strip(), (sum(confs) / len(confs) if confs else None), 1


def pdf_to_text(data, max_pages=3):
    """OCR the first pages of a scanned PDF. Returns (text, confidence, pages_in_file)."""
    if not available():
        raise OCRError("OCR is not installed on this server.")
    try:
        import pypdfium2 as pdfium
    except ImportError as e:
        raise OCRError("Scanned PDFs need the pypdfium2 package (pip install pypdfium2).") from e
    pt = _tesseract()
    lang = _languages(pt)
    try:
        pdf = pdfium.PdfDocument(data)
        total = len(pdf)
        parts, confs = [], []
        for i in range(min(total, max_pages)):
            text, c = _read(pdf[i].render(scale=2.5).to_pil(), pt, lang)
            parts.append(text)
            confs += c
    except Exception as e:  # noqa: BLE001
        raise OCRError("This scanned PDF could not be read.") from e
    return "\n".join(parts).strip(), (sum(confs) / len(confs) if confs else None), total
