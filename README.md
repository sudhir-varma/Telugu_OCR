# Building Applications Around Telugu OCR System

A full-stack accessibility workspace that digitizes printed and camera-captured Telugu documents into editable digital text, natural Telugu speech (`te-IN`), and tactile Bharati Braille (`.brf`), with local archiving organized by student registration number.

**Authors:** Yalalla Sudhir & Sowden Ramu
**Project Supervisor:** Dr. Chakravarthy Bhagvati  
**Institution:** School of Computer and Information Sciences, University of Hyderabad

---

## Features

- **Image OCR:** Upload image files (`JPG`, `PNG`, `WEBP`, `BMP`, `TIFF`) to extract Telugu text using Sarvam AI's Document Digitization API.
- **Live Camera Capture:** Opens an always-on-top OpenCV webcam window (`ENTER` to capture, `ESC` to cancel).
- **Zoomable Document Viewer:** Inspect documents from `50%` to `400%` zoom with smooth scrolling across large images without edge clipping.
- **Inline Text Editing:** Toggle **Enable Editing** in the center panel to refine extracted Telugu text before generating audio or Braille.
- **Text-to-Speech (TTS):** Converts Telugu text into spoken `te-IN` MP3 audio via Sarvam AI with inline playback.
- **Bharati Braille & BRF Export:** Maps Telugu Unicode characters to Bharati Braille using `backend/braille.csv` and downloads embosser-ready `.brf` files.
- **One-Click Pipeline & Local Archiving:** Run OCR, Audio, and Braille generation together via **Generate Package**, then save date-stamped `.txt`, `.brf`, and `.mp3` files under `Telugu_OCR_Library/<REG_NUMBER>/`.

---

## Project Structure

```text
Telugu OCR Main/
├── backend/
│   ├── main.py              # FastAPI server for OCR, webcam capture, TTS, Braille, and saving
│   ├── braille.csv          # Telugu to Bharati Braille character mapping table
│   ├── requirements.txt     # Python dependencies
│   ├── .env                 # Local API keys (ignored by Git)
│   └── .env.example         # Environment variable template
├── frontend/
│   ├── index.html           # 3-column workspace UI
│   ├── style.css            # Deep-blue and white theme styles
│   └── script.js            # State management, API helpers, zoom controls, and exports
├── images/                  # Local test images (ignored by Git)
├── Telugu_OCR_Library/      # Local student output archives (ignored by Git)
├── .gitignore               # Git ignore rules
└── README.md                # Project documentation
```

---

## Setup & Installation

### 1. Clone the Repository

```bash
git clone <your-repository-url>
cd "Telugu OCR Main"
```

### 2. Create Local Folders (Ignored by Git)

Because `images/` and `Telugu_OCR_Library/` are excluded from Git tracking, create the output archive folder locally before saving packages:

```bash
mkdir Telugu_OCR_Library
```

### 3. Install Backend Dependencies

```bash
cd backend
pip install -r requirements.txt
```

### 4. Configure Environment Variables

Copy `.env.example` to `.env` inside the `backend/` folder and add your Sarvam AI API key:

```bash
cp .env.example .env
```

Update `backend/.env`:

```env
SARVAM_API_KEY="your_sarvam_api_key_here"
# Optional custom archive path (defaults to ../Telugu_OCR_Library):
# TELUGU_OCR_LIBRARY_PATH="D:\Projects\Telugu OCR\Telugu_OCR_Library"
```

### 5. Start the Backend Server

```bash
uvicorn main:app --reload
```

The FastAPI server runs at `http://127.0.0.1:8000`

### 6. Launch the Frontend

Open `frontend/index.html` directly in your web browser.

---

## Usage Workflow

1. **Load Image:** Click **Choose File** to upload a Telugu image or **Capture Live** to take a snapshot via webcam.
2. **Digitize:** Click **Extract Text** (or **Generate Package** in the top bar to run OCR, Audio, and Braille in one click).
3. **Review & Edit:** Click **Enable Editing** if you need to correct any characters before generating audio or Braille.
4. **Export or Archive:**
    - Click **Print .BRF File** to download the Braille file immediately.
    - Click **Download Package (3 Files)** and enter a registration number (e.g., `25MCMC23`) to save `.txt`, `.brf`, and `.mp3` files into `Telugu_OCR_Library/<REG_NUMBER>/`.
