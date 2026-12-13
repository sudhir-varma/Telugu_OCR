# Telugu OCR Workspace

**Telugu OCR Workspace** is a full-stack accessibility application for extracting text from Telugu documents and images, including handwritten Telugu, and converting the extracted content into editable text, Telugu speech, and Bharati Braille.

The project uses a **FastAPI backend** and a **HTML/CSS/JavaScript frontend**. OCR is performed through **Sarvam AI Document AI**, webcam capture is handled with **OpenCV**, PDF rendering and document creation use **PyMuPDF**, and Telugu-to-Braille conversion uses a local CSV mapping.

## Features

- OCR for **Telugu, English alphabets, numbers (0-9), symbols, and mathematical symbols**
- Recognition of **printed, handwritten, and mixed-content documents** through Sarvam AI
- Filtering of unrelated visual descriptions, objects, people, captions, and other non-document content from OCR output
- Image OCR for:
  - JPG
  - JPEG
  - PNG
  - WEBP
- PDF document preview and per-page OCR
- Multi-page PDF capture through a webcam
- Live webcam capture using OpenCV
- Editable OCR text
- Telugu text-to-speech using Sarvam AI
- Telugu-to-Bharati Braille conversion
- `.brf` Braille download
- Local archival of:
  - OCR text (`.txt`)
  - Braille (`.brf`)
  - TTS audio (`.mp3`)
  - Captured PDF (`.pdf`, when applicable)
- PDF page navigation
- Image/document zoom controls
- Temporary PDF cleanup
- Registration-number based document storage
- Automatic unique filenames to avoid overwriting existing files
- CORS-enabled frontend/backend communication

## Technology Stack

### Frontend

- HTML5
- CSS3
- JavaScript
- Browser Fetch API
- HTML audio player

### Backend

- Python
- FastAPI
- Uvicorn
- Pydantic
- Requests
- OpenCV
- PyMuPDF
- NumPy
- python-multipart
- python-dotenv
- Sarvam AI Python SDK

### External Services

- **Sarvam AI Document AI** for OCR
- **Sarvam AI Text-to-Speech** for audio generation

### Local Data

- `braille.csv` stores the Telugu-to-Bharati-Braille character mapping.
- `Telugu_OCR_Library` stores generated files by registration number.

## Project Structure

```text
Telugu_OCR/
├── backend/
│   ├── .env
│   ├── .env.example
│   ├── braille.csv
│   ├── main.py
│   └── requirements.txt
│
├── frontend/
│   ├── index.html
│   ├── script.js
│   └── style.css
│
└── README.md
```

> The ZIP archive contains the `backend` and `frontend` source files. `README.md` is generated from the latest codebase.

## OCR Workflow

The OCR pipeline is designed to accept both printed and handwritten Telugu.

```text
Image / PDF / Webcam
        |
        v
   FastAPI Backend
        |
        v
 Sarvam AI Document AI
        |
        v
 Structured OCR Response
        |
        v
 documents -> pages -> blocks
        |
        v
 Remove non-text visual blocks
        |
        v
 Keep allowed characters
        |
        +-----------------------------+
        |                             |
        v                             v
   OCR Text                     Braille Conversion
        |                             |
        v                             v
   Text-to-Speech                  .brf
```

For images, the backend sends the source image to Sarvam AI with Telugu language and mixed-content OCR settings. The response is processed block-by-block rather than collecting every arbitrary `text` field from the response.

### Allowed OCR Content

The application is intended to retain:

- Telugu Unicode characters
- English uppercase and lowercase letters
- ASCII digits `0-9`
- Whitespace
- Common punctuation and symbols
- Common currency symbols
- Common mathematical operators and symbols

Examples:

```text
తెలుగు
Telugu OCR
Sudhir 123
A + B = C
x ≥ 10
50%
₹500
```

Visual descriptions such as descriptions of people, photographs, objects, backgrounds, charts, diagrams, captions, and similar non-document content are filtered out where identified by the OCR response.

## Handwritten Telugu

The OCR request is configured for mixed document content so that the same workflow can handle:

- Printed Telugu
- Handwritten Telugu
- Mixed printed and handwritten content

The application does not aggressively sharpen or alter the source image before sending it to Sarvam AI. This avoids damaging thin handwritten Telugu strokes and vowel marks.

## PDF Workflow

The application supports two PDF-related workflows.

### Upload PDF

1. Select a PDF.
2. The backend renders its pages into JPEG previews.
3. The frontend displays the pages.
4. OCR processes the pages individually.
5. Extracted text and Braille are maintained per page.
6. The frontend combines the results for editing, speech, and download.

### Webcam PDF Capture

The webcam capture flow allows multiple pages to be captured sequentially.

```text
ENTER  -> Capture current page
SPACE  -> Finish PDF
ESC    -> Cancel
```

Captured frames are assembled into a PDF using PyMuPDF.

## Backend API

The current backend exposes these endpoints:

| Method | Endpoint |
|---|---|
| `GET` | `/health` |
| `GET` | `/capture-image` |
| `GET` | `/temp-pdf/{temp_pdf_id}` |
| `DELETE` | `/temp-pdf/{temp_pdf_id}` |
| `POST` | `/cleanup-temp-pdf/{temp_pdf_id}` |
| `POST` | `/preview-pdf` |
| `POST` | `/generate-audio` |
| `POST` | `/convert-braille` |
| `POST` | `/extract-text` |
| `POST` | `/save-local-files` |

### Main API Responsibilities

#### `/extract-text`

Accepts an image or PDF and performs OCR.

For a PDF, pages are rendered and processed individually.

#### `/generate-audio`

Generates speech from the current text using Sarvam AI Text-to-Speech.

Default settings in the current code:

```text
Language: te-IN
Speaker: shubh_enhi_ads
Model: bulbul:v4-flash
```

#### `/convert-braille`

Converts the supplied text using the local Telugu-to-Bharati-Braille mapping.

#### `/save-local-files`

Stores the generated text, Braille, audio, and optionally the captured PDF under the registration number.

#### `/capture-image`

Opens the OpenCV webcam capture window and captures multiple pages for PDF creation.

#### `/preview-pdf`

Renders an uploaded PDF into preview images and creates a temporary PDF identifier.

#### `/temp-pdf/{temp_pdf_id}`

Provides access to a temporary captured PDF.

#### `/cleanup-temp-pdf/{temp_pdf_id}`

Removes a temporary PDF after it is no longer required.

#### `/health`

Returns the backend health status.

## Local Storage

When files are saved, the backend creates a library directory beside `backend`.

```text
Telugu_OCR/
├── backend/
├── frontend/
└── Telugu_OCR_Library/
    └── REGISTRATION_NUMBER/
        ├── Telugu_Text_DD-MM-YYYY.txt
        ├── Telugu_Braille_DD-MM-YYYY.brf
        ├── Telugu_TTS_DD-MM-YYYY.mp3
        └── Telugu_Document_DD-MM-YYYY.pdf
```

The PDF is included only when the workflow has a captured temporary PDF.

If a file with the same name already exists, the backend automatically creates a unique name:

```text
Telugu_Text_13-12-2026.txt
Telugu_Text_13-12-2026 (1).txt
Telugu_Text_13-12-2026 (2).txt
```

## Installation

### 1. Clone or extract the project

Open a terminal in the project directory.

### 2. Create a virtual environment

Windows:

```powershell
python -m venv .venv
.\.venv\Scripts\activate
```

Linux/macOS:

```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r backend/requirements.txt
```

## Environment Configuration

Create:

```text
backend/.env
```

based on:

```text
backend/.env.example
```

Current example:

```env
SARVAM_API_KEY=your_sarvam_api_key_here
```

Replace the placeholder with your actual Sarvam AI API key.

Do **not** commit `.env` or expose your API key publicly.

## Running the Backend

From the project root:

```bash
uvicorn backend.main:app --reload
```

Alternatively, from inside `backend`:

```bash
cd backend
uvicorn main:app --reload
```

The backend runs on:

```text
http://127.0.0.1:8000
```

Health check:

```text
http://127.0.0.1:8000/health
```

## Running the Frontend

The frontend is a static HTML/CSS/JavaScript application.

Open `frontend/index.html` using a local web server rather than relying on `file://` when possible.

For example, with Python:

```bash
cd frontend
python -m http.server 5500
```

Then open:

```text
http://127.0.0.1:5500
```

The frontend communicates with:

```javascript
const API_BASE_URL = "http://127.0.0.1:8000";
```

## Frontend Architecture

The frontend uses a single JavaScript file:

```text
frontend/script.js
```

It contains the application logic for:

- API communication
- Workspace state
- File selection
- PDF preview
- Page navigation
- Zoom
- Webcam capture
- OCR
- Text editing
- TTS generation
- Braille generation
- BRF download
- Registration modal
- Local file saving
- Temporary PDF cleanup

Common request helpers are used to reduce repeated Fetch API code:

```text
extractText()
      |
      v
postForm()
      |
      v
sendRequest()
      |
      v
fetch()
      |
      v
FastAPI endpoint
```

## Backend Architecture

The backend logic is centralized in:

```text
backend/main.py
```

Major responsibilities include:

```text
main.py
├── FastAPI application
├── CORS configuration
├── Sarvam AI OCR
├── Sarvam AI TTS
├── OCR character filtering
├── Non-text block filtering
├── Braille conversion
├── PDF rendering
├── Webcam capture
├── Temporary PDF management
├── Local file storage
└── API endpoints
```

## Braille Conversion

The application loads:

```text
backend/braille.csv
```

when the backend starts.

The mapping is converted into an in-memory dictionary and reused for Braille conversion.

Conceptually:

```text
Telugu OCR Text
       |
       v
TELUGU_TO_BRAILLE mapping
       |
       v
Bharati Braille text
       |
       v
BRF download / local .brf file
```

Characters that are not present in the mapping are preserved by the conversion function.

## Webcam Capture

OpenCV is used for webcam capture.

The Windows camera backend first attempts DirectShow:

```python
cv2.VideoCapture(0, cv2.CAP_DSHOW)
```

and falls back to OpenCV's default backend if DirectShow cannot open the camera.

Captured frames are encoded as JPEG and assembled into a multi-page PDF.

## Security and Validation

The current code includes several validation mechanisms:

- Sarvam API key is loaded from `.env`
- Registration numbers are restricted to uppercase letters and digits
- Temporary PDF IDs are validated before filesystem access
- Temporary PDF paths are kept inside the dedicated temporary directory
- Uploaded file extensions and MIME types are checked
- Temporary PDFs are cleaned when they are no longer needed
- API errors are returned through FastAPI HTTP errors
- Generated files use unique filenames instead of overwriting existing files

### Important Production Consideration

The current CORS configuration allows requests from any origin:

```python
allow_origins=["*"]
```

This is convenient for local development. For production deployment, it should be restricted to the actual frontend origin.

## Supported File Types

### OCR Input

```text
JPG
JPEG
PNG
WEBP
PDF
```

### Generated Output

```text
TXT
BRF
MP3
PDF
```

## Troubleshooting

### Backend does not start

Check that:

1. Python is installed.
2. The virtual environment is activated.
3. Dependencies are installed.
4. `backend/.env` exists.
5. `SARVAM_API_KEY` contains a valid API key.

### OCR request fails

Check:

- Internet connectivity
- Sarvam API key
- Uploaded file format
- Sarvam API availability
- Backend terminal error output

### Webcam does not open

Check:

- Windows camera permissions
- Whether another application is using the webcam
- Whether the correct camera is selected as device `0`

The application first tries DirectShow and then the default OpenCV backend.

### Frontend cannot communicate with backend

Make sure the backend is running on:

```text
http://127.0.0.1:8000
```

and that the frontend `API_BASE_URL` matches the backend address.

## Typical Usage

```text
1. Start FastAPI backend
        |
        v
2. Open frontend
        |
        v
3. Select image/PDF or capture pages using webcam
        |
        v
4. Extract text
        |
        v
5. Review/edit OCR result
        |
        +-------------------+
        |                   |
        v                   v
   Generate Audio      Generate Braille
        |                   |
        +---------+---------+
                  |
                  v
          Download / Save
                  |
                  v
        Registration Folder
```

## Project Goal

The project is designed to bridge printed and handwritten Telugu documents with accessible digital formats.

The main output pipeline is:

```text
Document
   |
   +--> Editable Text
   |
   +--> Telugu Speech
   |
   +--> Bharati Braille
   |
   +--> Local Digital Archive
```

This makes the system useful for document digitization and accessibility workflows involving Telugu content.

## License

No license file is included in the current codebase. Add a suitable license before distributing the project publicly.
