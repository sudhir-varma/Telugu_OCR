# Telugu OCR Workspace

A full-stack accessibility application for converting printed or camera-captured Telugu documents into:

- Editable Telugu Unicode text
- Natural Telugu speech (`te-IN`) in MP3 format
- Bharati Braille (`.brf`) output
- Locally archived text, Braille, and audio files

The application uses **FastAPI + Sarvam AI** on the backend and **HTML, CSS, and JavaScript** on the frontend.

## Project Information

**Authors:** Yalalla Sudhir & Sowden Ramu  
**Project Supervisor:** Dr. Chakravarthy Bhagvati  
**Institution:** School of Computer and Information Sciences, University of Hyderabad

---

## Features

### Telugu OCR
Upload a Telugu document image and extract Telugu text using Sarvam AI's Document Digitization API.

Supported image formats:

- JPG / JPEG
- PNG
- WEBP
- BMP
- TIFF

### Live Camera Capture
Capture a document directly from the system webcam through OpenCV.

- Press **Enter** to capture
- Press **Esc** to cancel

### Document Viewer
Preview the selected or captured document with zoom controls from **50% to 400%**.

### Text Editing
OCR results can be edited before generating audio or Braille.

### Telugu Text-to-Speech
Convert the current Telugu text into MP3 audio using Sarvam AI's TTS service.

### Bharati Braille
Convert Telugu Unicode characters into Bharati Braille using the mapping stored in `backend/braille.csv`.

### Package Generation
The **Generate Package** button runs:

1. OCR
2. Text-to-Speech
3. Braille conversion

### Local Archive
Save the generated files under:

```text
Telugu_OCR_Library/
└── <REGISTRATION_NUMBER>/
    ├── Telugu_Text_DD-MM-YYYY.txt
    ├── Telugu_Braille_DD-MM-YYYY.brf
    └── Telugu_TTS_DD-MM-YYYY.mp3
```

If a file with the same name already exists, the application automatically creates a numbered filename such as `(1)`, `(2)`, and so on.

---

## Technology Stack

### Backend

- Python
- FastAPI
- Sarvam AI
- OpenCV
- Requests
- Pydantic
- Python Dotenv

### Frontend

- HTML5
- CSS3
- JavaScript
- Fetch API

### Data

- `backend/braille.csv` for Telugu-to-Bharati-Braille mapping

---

## Project Structure

```text
Telugu_OCR-main/
├── backend/
│   ├── main.py
│   ├── braille.csv
│   ├── requirements.txt
│   └── .env.example
│
├── frontend/
│   ├── index.html
│   ├── script.js
│   └── style.css
│
├── .gitignore
└── README.md
```

The following folders are created locally when needed and are intentionally ignored by Git:

```text
images/
Telugu_OCR_Library/
```

---

## Requirements

Before running the project, install:

- Python 3.10 or later
- A webcam for the live-capture feature
- A Sarvam AI API key
- A modern web browser

---

## Installation

### 1. Clone the repository

```bash
git clone <your-github-repository-url>
cd Telugu_OCR-main
```

### 2. Create a virtual environment

From the project root:

```bash
python -m venv .venv
```

Activate it on Windows:

```powershell
.venv\Scripts\Activate.ps1
```

Activate it on Linux/macOS:

```bash
source .venv/bin/activate
```

### 3. Install backend dependencies

```bash
cd backend
pip install -r requirements.txt
```

### 4. Configure the Sarvam AI API key

Create a file named:

```text
backend/.env
```

Add:

```env
SARVAM_API_KEY=your_sarvam_api_key_here
```

An optional custom archive location can also be configured:

```env
TELUGU_OCR_LIBRARY_PATH=D:\Path\To\Telugu_OCR_Library
```

`backend/.env` is ignored by Git, so your API key will not be committed to the repository.

---

## Running the Backend

From the `backend` directory:

```bash
uvicorn main:app --reload
```

The API will be available at:

```text
http://127.0.0.1:8000
```

You can verify that the backend is running by opening:

```text
http://127.0.0.1:8000/health
```

Expected response:

```json
{
  "status": "ok"
}
```

---

## Running the Frontend

Keep the backend running.

Then open `frontend/index.html` in a modern browser.

For a more reliable local development setup, you can also serve the frontend using Python.

From the `frontend` directory:

```bash
python -m http.server 5500
```

Then open:

```text
http://127.0.0.1:5500
```

The frontend expects the backend at:

```text
http://127.0.0.1:8000
```

If you change the backend address or port, update `API_BASE_URL` at the top of:

```text
frontend/script.js
```

---

## How to Use

### 1. Select a document

Use **Choose File** to select a Telugu document image.

Or use **Capture Live** to open the webcam and capture a document.

### 2. Extract Telugu text

Click **Extract Text**.

The image is sent to the FastAPI backend, which submits it to Sarvam AI for OCR.

The extracted Telugu text appears in the center panel.

### 3. Edit the OCR result

Click **Enable Editing** to modify the extracted text.

Click **Lock Text** when editing is complete.

### 4. Generate audio

Click **Generate Audio** to convert the current Telugu text into speech.

The generated MP3 can be played directly in the browser.

### 5. Generate Braille

Click **Generate Braille** to convert the current Telugu text into Bharati Braille.

The output can be downloaded as:

```text
telugu_document.brf
```

### 6. Generate everything at once

Click **Generate Package** to run OCR, TTS, and Braille generation together.

### 7. Save the complete package

Click **Download Package (3 Files)**.

Enter the student's registration number.

The backend saves:

- `.txt` - extracted/edited Telugu text
- `.brf` - Bharati Braille
- `.mp3` - Telugu speech

inside the student's local archive folder.

---

## Backend API

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Check whether the backend is running |
| `GET` | `/capture-image` | Capture an image from the webcam |
| `POST` | `/extract-text` | Extract Telugu text from an image |
| `POST` | `/generate-audio` | Generate Telugu speech |
| `POST` | `/convert-braille` | Convert Telugu text to Braille |
| `POST` | `/save-local-files` | Save text, Braille, and audio locally |

---

## Security Notes

- Never commit `backend/.env` or expose your Sarvam API key.
- Use `backend/.env.example` as the configuration template.
- The current API enables CORS for all origins because this project is designed for local development.
- For production deployment, restrict CORS to the actual frontend domain and add appropriate authentication and request limits.

---

## Troubleshooting

### `SARVAM_API_KEY is missing`

Make sure this file exists:

```text
backend/.env
```

and contains:

```env
SARVAM_API_KEY=your_sarvam_api_key_here
```

### Webcam does not open

Check that:

- A webcam is connected and available.
- No other application is currently using the camera.
- The browser and operating system have camera permissions.
- The backend is running on the same computer as the webcam.

### Frontend cannot connect to the backend

Make sure the backend is running:

```bash
uvicorn main:app --reload
```

Then verify:

```text
http://127.0.0.1:8000/health
```

Also check the `API_BASE_URL` value in `frontend/script.js`.

### Package files are not saved

Make sure the archive root exists:

```text
Telugu_OCR_Library/
```

By default it is created beside the `backend` directory. You can also specify a custom location using `TELUGU_OCR_LIBRARY_PATH`.

---

## Acknowledgements

- **Sarvam AI** for Telugu OCR and text-to-speech services
- **OpenCV** for webcam capture and image handling
- **FastAPI** for the backend API framework
- **University of Hyderabad** for the academic project environment
