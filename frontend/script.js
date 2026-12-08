const API_BASE_URL = "http://127.0.0.1:8000";

const TTS_DEFAULTS = {
    target_language_code: "te-IN",
    speaker: "shubh_enhi_ads",
    model: "bulbul:v4-flash",
};

const state = {
    activeImageBlob: null,
    activeAudioBlob: null,
    objectUrls: [],
    zoomLevel: 100,
};

const getElement = (id) => document.getElementById(id);

// Track generated object URLs so they can be released when the workspace changes.
function trackObjectUrl(blob) {
    const url = URL.createObjectURL(blob);
    state.objectUrls.push(url);
    return url;
}

function revokeAllObjectUrls() {
    state.objectUrls.forEach(URL.revokeObjectURL);
    state.objectUrls = [];
}

// Read FastAPI's error message and fall back to a friendly message when unavailable.
async function parseErrorResponse(response, fallbackMessage) {
    try {
        const data = await response.json();
        return data.detail || data.error || fallbackMessage;
    } catch {
        return fallbackMessage;
    }
}

// Send JSON or multipart requests through one common error-handling pattern.
async function sendRequest(endpoint, options, fallbackError) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, options);

    if (!response.ok) {
        throw new Error(await parseErrorResponse(response, fallbackError));
    }

    return response;
}

async function postJson(endpoint, payload, fallbackError) {
    return sendRequest(
        endpoint,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        },
        fallbackError,
    );
}

async function postForm(endpoint, formData, fallbackError) {
    return sendRequest(
        endpoint,
        {
            method: "POST",
            body: formData,
        },
        fallbackError,
    );
}

// Display the selected/captured document and reset its zoom level.
function showPreviewImage(blob) {
    const previewImg = getElement("previewImg");
    const placeholder = getElement("placeholderText");

    previewImg.src = trackObjectUrl(blob);
    previewImg.style.display = "block";
    placeholder.style.display = "none";
    getElement("zoomControls").style.display = "flex";

    resetZoom();
}

// Zoom is limited to 50%-400% to keep the document usable.
function zoomImage(delta) {
    state.zoomLevel = Math.min(400, Math.max(50, state.zoomLevel + delta));
    applyZoom();
}

function resetZoom() {
    state.zoomLevel = 100;
    applyZoom();
}

function applyZoom() {
    const img = getElement("previewImg");
    const container = getElement("imageContainer");
    const isDefaultZoom = state.zoomLevel === 100;

    img.style.width = isDefaultZoom ? "auto" : `${state.zoomLevel}%`;
    img.style.maxWidth = isDefaultZoom ? "100%" : "none";
    img.style.maxHeight = isDefaultZoom ? "100%" : "none";
    img.style.objectFit = isDefaultZoom ? "contain" : "initial";

    container.style.alignItems = isDefaultZoom ? "center" : "flex-start";
    container.style.justifyContent = isDefaultZoom ? "center" : "flex-start";
}

// Reset all temporary document, text, Braille, audio, and zoom state.
function resetWorkspace() {
    revokeAllObjectUrls();
    state.activeImageBlob = null;
    state.activeAudioBlob = null;

    getElement("imageInput").value = "";

    const previewImg = getElement("previewImg");
    previewImg.style.display = "none";
    previewImg.src = "";

    const container = getElement("imageContainer");
    container.style.alignItems = "center";
    container.style.justifyContent = "center";
    getElement("placeholderText").style.display = "block";

    getElement("zoomControls").style.display = "none";
    resetZoom();

    const textInput = getElement("textInput");
    textInput.value = "";
    textInput.setAttribute("readonly", true);
    getElement("editToggleBtn").textContent = "Enable Editing";

    getElement("brailleOutput").value = "";

    const audioPlayer = getElement("audioPlayer");
    audioPlayer.pause();
    audioPlayer.src = "";
    audioPlayer.style.display = "none";
}

// Toggle editing only for the extracted text area.
function toggleEditMode() {
    const textInput = getElement("textInput");
    const toggleBtn = getElement("editToggleBtn");
    const isReadOnly = textInput.hasAttribute("readonly");

    textInput.toggleAttribute("readonly", !isReadOnly);
    toggleBtn.textContent = isReadOnly ? "Lock Text" : "Enable Editing";

    if (isReadOnly) {
        textInput.focus();
    }
}

// Validate the selected file and show it in the document viewer.
function handleFileSelect() {
    const fileInput = getElement("imageInput");
    const selectedFile = fileInput.files?.[0];

    if (!selectedFile) return;

    if (!selectedFile.type.startsWith("image/")) {
        alert("Please select an image file (JPG, PNG, WEBP, BMP, or TIFF).");
        fileInput.value = "";
        return;
    }

    revokeAllObjectUrls();
    state.activeImageBlob = selectedFile;
    state.activeAudioBlob = null;
    showPreviewImage(selectedFile);
}

// Ask the backend to open the webcam and return the captured JPEG image.
async function captureLiveImage() {
    const captureBtn = getElement("captureWebcamBtn");
    captureBtn.disabled = true;

    try {
        const response = await sendRequest("/capture-image", { method: "GET" }, "Webcam capture failed.");
        const capturedBlob = await response.blob();

        revokeAllObjectUrls();
        getElement("imageInput").value = "";
        state.activeImageBlob = new File([capturedBlob], "webcam_capture.jpg", {
            type: "image/jpeg",
        });
        state.activeAudioBlob = null;

        showPreviewImage(state.activeImageBlob);
    } catch (error) {
        console.error(error);
        if (!error.message.toLowerCase().includes("cancelled")) {
            alert(`Webcam error: ${error.message}`);
        }
    } finally {
        captureBtn.disabled = false;
    }
}

// Send the selected image to Sarvam OCR and display the extracted Telugu text.
async function extractText() {
    const extractBtn = getElement("extractBtn");
    const extractLoading = getElement("extractLoading");
    const textInput = getElement("textInput");

    if (!state.activeImageBlob) {
        alert("Please select an image or capture a live photo first.");
        return;
    }

    const formData = new FormData();
    formData.append("file", state.activeImageBlob, state.activeImageBlob.name || "document.jpg");

    extractBtn.disabled = true;
    extractLoading.style.display = "block";
    textInput.value = "";

    try {
        const response = await postForm("/extract-text", formData, "Failed to extract text from the server.");
        const data = await response.json();

        if (data.text) {
            textInput.value = data.text;
        } else {
            alert("No text was detected in this image.");
        }
    } catch (error) {
        console.error(error);
        alert(`Error extracting text: ${error.message}`);
    } finally {
        extractBtn.disabled = false;
        extractLoading.style.display = "none";
    }
}

// Generate Telugu speech from the current text and attach it to the audio player.
async function generateSpeech() {
    const textValue = getElement("textInput").value.trim();
    const generateBtn = getElement("generateBtn");
    const audioLoading = getElement("audioLoading");
    const audioPlayer = getElement("audioPlayer");

    if (!textValue) {
        alert("Extracted text is empty. Extract or enter Telugu text first.");
        return;
    }

    generateBtn.disabled = true;
    audioLoading.style.display = "block";
    audioPlayer.style.display = "none";

    try {
        const response = await postJson(
            "/generate-audio",
            { text: textValue, ...TTS_DEFAULTS },
            "Server error during audio generation.",
        );

        state.activeAudioBlob = await response.blob();
        audioPlayer.src = trackObjectUrl(state.activeAudioBlob);
        audioPlayer.style.display = "block";
    } catch (error) {
        console.error(error);
        alert(`Failed to generate audio: ${error.message}`);
    } finally {
        generateBtn.disabled = false;
        audioLoading.style.display = "none";
    }
}

// Convert the current Telugu text to Bharati Braille and show the result.
async function generateBraille() {
    const textValue = getElement("textInput").value.trim();
    const brailleBtn = getElement("brailleBtn");
    const brailleOutput = getElement("brailleOutput");

    if (!textValue) {
        alert("Extracted text is empty. Extract or enter Telugu text first.");
        return;
    }

    brailleBtn.disabled = true;
    brailleBtn.textContent = "Translating...";

    try {
        const response = await postJson("/convert-braille", { text: textValue }, "Failed to convert text to Braille.");
        const data = await response.json();
        brailleOutput.value = data.braille;
    } catch (error) {
        console.error(error);
        alert(`Failed to generate Braille: ${error.message}`);
    } finally {
        brailleBtn.disabled = false;
        brailleBtn.textContent = "Generate Braille";
    }
}

// Run OCR, TTS, and Braille generation as one workflow.
async function generateFullPackage() {
    const pkgBtn = getElement("generatePackageBtn");

    if (!state.activeImageBlob) {
        alert("Please choose an image or capture a live photo first.");
        return;
    }

    pkgBtn.disabled = true;
    pkgBtn.textContent = "Processing All...";

    try {
        await extractText();

        if (!getElement("textInput").value.trim()) return;

        await Promise.all([generateSpeech(), generateBraille()]);
    } catch (error) {
        console.error("Package generation error:", error);
    } finally {
        pkgBtn.disabled = false;
        pkgBtn.textContent = "Generate Package";
    }
}

// Download the current Braille text as a .brf file.
function downloadBRF() {
    const brailleText = getElement("brailleOutput").value.trim();

    if (!brailleText) {
        alert("No Braille text available. Generate the Braille translation first.");
        return;
    }

    const url = URL.createObjectURL(new Blob([brailleText], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");

    link.href = url;
    link.download = "telugu_document.brf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

// Open the registration modal only when text, Braille, and audio are ready.
function openRegModal() {
    const textContent = getElement("textInput").value.trim();
    const brailleContent = getElement("brailleOutput").value.trim();

    if (!textContent || !brailleContent) {
        alert("Required fields are missing. Please extract them first.");
        return;
    }

    if (!state.activeAudioBlob) {
        alert("Missing audio. Click Generate Audio first.");
        return;
    }

    const input = getElement("regNumberInput");
    input.value = "";
    getElement("regModal").style.display = "flex";
    input.focus();
}

function closeRegModal() {
    getElement("regModal").style.display = "none";
}

function handleModalBackdropClick(event) {
    if (event.target.id === "regModal") {
        closeRegModal();
    }
}

function handleRegInputKeydown(event) {
    if (event.key === "Enter") {
        event.preventDefault();
        saveAllFiles();
    } else if (event.key === "Escape") {
        closeRegModal();
    }
}

// Send the three generated files to the backend archive.
async function saveAllFiles() {
    const regNumber = getElement("regNumberInput").value.trim().toUpperCase();

    if (!regNumber) {
        alert("Please enter a valid registration number.");
        return;
    }

    closeRegModal();

    const formData = new FormData();
    formData.append("reg_number", regNumber);
    formData.append("text_content", getElement("textInput").value.trim());
    formData.append("braille_content", getElement("brailleOutput").value.trim());
    formData.append("audio_file", state.activeAudioBlob, "Telugu_TTS.mp3");

    const saveBtn = getElement("saveFilesBtn");
    saveBtn.disabled = true;

    try {
        const response = await postForm("/save-local-files", formData, "Failed to save files to the local library.");
        const result = await response.json();

        if (result.success) {
            alert(`Saved 3 files to:\n${result.path}`);
        } else {
            alert(`Save failed:\n${result.error}`);
        }
    } catch (error) {
        console.error(error);
        alert(`Error saving files: ${error.message}`);
    } finally {
        saveBtn.disabled = false;
    }
}

window.addEventListener("DOMContentLoaded", resetWorkspace);
