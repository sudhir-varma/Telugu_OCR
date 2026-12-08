from datetime import datetime
import csv
import os
from pathlib import Path
import re
import time

import cv2
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel
import requests
from sarvamai import SarvamAI

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
BRAILLE_CSV_PATH = BASE_DIR / "braille.csv"
DEFAULT_LIBRARY_DIR = BASE_DIR.parent / "Telugu_OCR_Library"

SARVAM_DIGITISE_URL = "https://api.sarvam.ai/doc-ai/v1/job/digitise"
SARVAM_JOB_URL = "https://api.sarvam.ai/doc-ai/v1/job"
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}
REG_NUMBER_PATTERN = re.compile(r"^[A-Z0-9_-]+$")

api_key = os.getenv("SARVAM_API_KEY")
if not api_key:
    raise RuntimeError("SARVAM_API_KEY is missing. Add it to backend/.env before starting the server.")


# Load the Telugu-to-Braille mapping once when the server starts.
with BRAILLE_CSV_PATH.open("r", encoding="utf-8", newline="") as csv_file:
    braille_reader = csv.DictReader(csv_file)
    TELUGU_TO_BRAILLE = {row["Telugu_char"]: row["Braille_char"] for row in braille_reader}

client = SarvamAI(api_subscription_key=api_key)

app = FastAPI(title="Telugu OCR, TTS & Braille API")

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


class TTSRequest(BaseModel):
    text: str
    target_language_code: str = "te-IN"
    speaker: str = "shubh_enhi_ads"
    model: str = "bulbul:v4-flash"


class BrailleRequest(BaseModel):
    text: str


def text_to_braille(text: str) -> str:
    """Convert Telugu Unicode text to Bharati Braille using the CSV mapping."""
    return "".join(TELUGU_TO_BRAILLE.get(char, char) for char in text)


def resolve_library_dir() -> Path:
    """Return the archive directory from the environment or use the project default."""
    custom_path = os.getenv("TELUGU_OCR_LIBRARY_PATH", "").strip()
    return Path(custom_path) if custom_path else DEFAULT_LIBRARY_DIR 


def get_unique_filepath(directory: Path, base_name: str, extension: str) -> Path:
    """Create a non-conflicting filename by adding (1), (2), etc. when needed."""
    candidate = directory / f"{base_name}{extension}"
    counter = 1

    while candidate.exists():
        candidate = directory / f"{base_name} ({counter}){extension}"
        counter += 1

    return candidate


def is_supported_image(filename: str, content_type: str) -> bool:
    """Check whether an uploaded file is an image supported by the OCR workflow."""
    return content_type.startswith("image/") or Path(filename).suffix.lower() in ALLOWED_IMAGE_EXTENSIONS


def extract_text_nodes(payload) -> list[str]:
    """Recursively collect every string stored under a 'text' key in Sarvam's response."""
    if isinstance(payload, dict):
        text_value = payload.get("text")
        if isinstance(text_value, str):
            return [text_value]

        lines = []
        for value in payload.values():
            lines.extend(extract_text_nodes(value))
        return lines

    if isinstance(payload, list):
        lines = []
        for item in payload:
            lines.extend(extract_text_nodes(item))
        return lines

    return []


def run_sarvam_ocr(file_bytes: bytes, filename: str, content_type: str) -> str:
    """Submit an OCR job, wait for completion, and return the extracted Telugu text."""
    headers = {"api-subscription-key": api_key}
    files = {"file": (filename, file_bytes, content_type)}
    data = {"language": "te-IN"}

    response = requests.post(
        SARVAM_DIGITISE_URL,
        headers=headers,
        files=files,
        data=data,
        timeout=60,
    )
    response.raise_for_status()
    job_id = response.json()["job_id"]

    status_url = f"{SARVAM_JOB_URL}/{job_id}/status"
    while True:
        response = requests.get(status_url, headers=headers, timeout=30)
        response.raise_for_status()
        status = response.json().get("status")

        if status == "completed":
            break
        if status in {"failed", "rejected"}:
            raise RuntimeError(f"OCR job {job_id} ended with status: {status}")

        time.sleep(2)

    response = requests.get(
        f"{SARVAM_JOB_URL}/{job_id}/results",
        headers=headers,
        timeout=60,
    )
    response.raise_for_status()

    return "\n".join(extract_text_nodes(response.json())).strip()


@app.get("/health")
async def health_check():
    """Return a simple response used to verify that the backend is running."""
    return {"status": "ok"}


@app.get("/capture-image")
async def capture_image():
    """Open the webcam and return a JPEG captured when the user presses Enter."""
    cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)
    if not cap.isOpened():
        cap = cv2.VideoCapture(0)

    if not cap.isOpened():
        raise HTTPException(status_code=500, detail="Could not open webcam.")

    captured_frame = None
    window_name = "Live Feed (Press ENTER to capture, ESC to cancel)"

    try:
        cv2.namedWindow(window_name, cv2.WINDOW_NORMAL)
        cv2.setWindowProperty(window_name, cv2.WND_PROP_TOPMOST, 1)

        while True:
            success, frame = cap.read()
            if not success:
                break

            cv2.imshow(window_name, frame)
            key = cv2.waitKey(1) & 0xFF

            if key == 13:  # Enter
                captured_frame = frame
                break
            if key == 27:  # Escape
                break
    finally:
        cap.release()
        cv2.destroyAllWindows()

    if captured_frame is None:
        raise HTTPException(status_code=400, detail="Capture cancelled.")

    success, buffer = cv2.imencode(".jpg", captured_frame)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to encode captured frame.")

    return Response(content=buffer.tobytes(), media_type="image/jpeg")


@app.post("/generate-audio")
async def generate_audio(request: TTSRequest):
    """Convert Telugu text to MP3 audio using Sarvam AI's TTS service."""
    if not request.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty.")

    try:
        audio_stream = client.text_to_speech.convert_stream(
            text=request.text,
            language_code=request.target_language_code,
            speaker=request.speaker,
            model=request.model,
        )

        return StreamingResponse(
            audio_stream,
            media_type="audio/mpeg",
            headers={"Content-Disposition": "inline; filename=speech.mp3"},
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/convert-braille")
async def convert_braille(request: BrailleRequest):
    """Convert the supplied Telugu text into Bharati Braille."""
    try:
        return {"braille": text_to_braille(request.text)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/extract-text")
async def extract_text(file: UploadFile = File(...)):
    """Validate an uploaded image, run OCR, and return text plus Braille."""
    try:
        filename = (file.filename or "document.jpg").strip()
        mime_type = file.content_type or "image/jpeg"

        if not is_supported_image(filename, mime_type):
            raise HTTPException(
                status_code=400,
                detail="Only image files (JPG, PNG, WEBP, BMP, TIFF) are supported.",
            )

        file_bytes = await file.read()
        if not file_bytes:
            raise HTTPException(status_code=400, detail="Uploaded image is empty.")

        extracted_text = run_sarvam_ocr(file_bytes, filename, mime_type)
        return {
            "text": extracted_text,
            "braille": text_to_braille(extracted_text),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/save-local-files")
async def save_local_files(
    reg_number: str = Form(...),
    text_content: str = Form(...),
    braille_content: str = Form(...),
    audio_file: UploadFile = File(...),
):
    """Save OCR text, Braille, and TTS audio under the student's registration folder."""
    try:
        cleaned_reg = reg_number.strip().upper()

        if not cleaned_reg or not REG_NUMBER_PATTERN.match(cleaned_reg):
            return {
                "success": False,
                "error": "Registration number may only contain letters, numbers, hyphens, or underscores.",
            }

        library_path = resolve_library_dir()
        if not library_path.exists():
            return {
                "success": False,
                "error": f"Root library folder not found. Create it first at:\n\n{library_path}",
            }

        reg_folder = library_path / cleaned_reg
        reg_folder.mkdir(parents=True, exist_ok=True)

        date_stamp = datetime.now().strftime("%d-%m-%Y")
        txt_path = get_unique_filepath(reg_folder, f"Telugu_Text_{date_stamp}", ".txt")
        brf_path = get_unique_filepath(reg_folder, f"Telugu_Braille_{date_stamp}", ".brf")
        mp3_path = get_unique_filepath(reg_folder, f"Telugu_TTS_{date_stamp}", ".mp3")

        txt_path.write_text(text_content, encoding="utf-8")
        brf_path.write_text(braille_content, encoding="utf-8")
        mp3_path.write_bytes(await audio_file.read())

        return {"success": True, "path": str(reg_folder)}
    except Exception as exc:
        return {"success": False, "error": str(exc)}
