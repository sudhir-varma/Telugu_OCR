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

function trackObjectUrl(blob) {
    const url = URL.createObjectURL(blob);
    state.objectUrls.push(url);
    return url;
}

function revokeAllObjectUrls() {
    while (state.objectUrls.length > 0) {
        URL.revokeObjectURL(state.objectUrls.pop());
    }
}

async function parseErrorResponse(response, fallbackMessage) {
    try {
        const data = await response.json();
        return data.detail || data.error || fallbackMessage;
    } catch {
        return fallbackMessage;
    }
}

async function postJson(endpoint, payload, fallbackError) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });

    if (!response.ok) {
        throw new Error(await parseErrorResponse(response, fallbackError));
    }
    return response;
}

async function postForm(endpoint, formData, fallbackError) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        body: formData,
    });

    if (!response.ok) {
        throw new Error(await parseErrorResponse(response, fallbackError));
    }
    return response;
}

function showPreviewImage(blob) {
    const previewImg = document.getElementById("previewImg");
    const placeholder = document.getElementById("placeholderText");

    previewImg.src = trackObjectUrl(blob);
    previewImg.style.display = "block";
    placeholder.style.display = "none";

    document.getElementById("zoomControls").style.display = "flex";
    resetZoom();
}

// Zoom controls
function zoomImage(delta) {
    state.zoomLevel = Math.min(400, Math.max(50, state.zoomLevel + delta));
    applyZoom();
}

function resetZoom() {
    state.zoomLevel = 100;
    applyZoom();
}

// Anchor to top-left when zoomed past 100% so scrolling doesn't clip edges
function applyZoom() {
    const img = document.getElementById("previewImg");
    const container = document.getElementById("imageContainer");

    if (state.zoomLevel === 100) {
        img.style.width = "auto";
        img.style.maxWidth = "100%";
        img.style.maxHeight = "100%";
        img.style.objectFit = "contain";
        container.style.alignItems = "center";
        container.style.justifyContent = "center";
    } else {
        img.style.width = `${state.zoomLevel}%`;
        img.style.maxWidth = "none";
        img.style.maxHeight = "none";
        img.style.objectFit = "initial";
        container.style.alignItems = "flex-start";
        container.style.justifyContent = "flex-start";
    }
}

// Workspace state management
function resetWorkspace() {
    revokeAllObjectUrls();
    state.activeImageBlob = null;
    state.activeAudioBlob = null;

    document.getElementById("imageInput").value = "";

    const previewImg = document.getElementById("previewImg");
    previewImg.style.display = "none";
    previewImg.src = "";

    const container = document.getElementById("imageContainer");
    container.style.alignItems = "center";
    container.style.justifyContent = "center";
    document.getElementById("placeholderText").style.display = "block";

    document.getElementById("zoomControls").style.display = "none";
    resetZoom();

    const textInput = document.getElementById("textInput");
    textInput.value = "";
    textInput.setAttribute("readonly", true);
    document.getElementById("editToggleBtn").textContent = "Enable Editing";

    document.getElementById("brailleOutput").value = "";

    const audioPlayer = document.getElementById("audioPlayer");
    audioPlayer.pause();
    audioPlayer.src = "";
    audioPlayer.style.display = "none";
}

function toggleEditMode() {
    const textInput = document.getElementById("textInput");
    const toggleBtn = document.getElementById("editToggleBtn");

    if (textInput.hasAttribute("readonly")) {
        textInput.removeAttribute("readonly");
        toggleBtn.textContent = "Lock Text";
        textInput.focus();
    } else {
        textInput.setAttribute("readonly", true);
        toggleBtn.textContent = "Enable Editing";
    }
}

// Image input handlers
function handleFileSelect() {
    const fileInput = document.getElementById("imageInput");
    const selectedFile = fileInput.files && fileInput.files[0];
    if (!selectedFile) return;

    if (!selectedFile.type.startsWith("image/")) {
        alert("Please select an image file (JPG, PNG, WEBP, BMP, or TIFF).");
        fileInput.value = "";
        return;
    }

    revokeAllObjectUrls();
    state.activeImageBlob = selectedFile;
    showPreviewImage(selectedFile);
}

async function captureLiveImage() {
    const captureBtn = document.getElementById("captureWebcamBtn");
    captureBtn.disabled = true;

    try {
        const response = await fetch(`${API_BASE_URL}/capture-image`);
        if (!response.ok) {
            throw new Error(await parseErrorResponse(response, "Webcam capture failed."));
        }

        const capturedBlob = await response.blob();
        revokeAllObjectUrls();

        document.getElementById("imageInput").value = "";
        state.activeImageBlob = new File([capturedBlob], "webcam_capture.jpg", {
            type: "image/jpeg",
        });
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

// OCR, TTS, and Braille actions
async function extractText() {
    const extractBtn = document.getElementById("extractBtn");
    const extractLoading = document.getElementById("extractLoading");
    const textInput = document.getElementById("textInput");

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

async function generateSpeech() {
    const textValue = document.getElementById("textInput").value.trim();
    const generateBtn = document.getElementById("generateBtn");
    const audioLoading = document.getElementById("audioLoading");
    const audioPlayer = document.getElementById("audioPlayer");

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

        const audioBlob = await response.blob();
        state.activeAudioBlob = audioBlob;
        audioPlayer.src = trackObjectUrl(audioBlob);
        audioPlayer.style.display = "block";
    } catch (error) {
        console.error(error);
        alert(`Failed to generate audio: ${error.message}`);
    } finally {
        generateBtn.disabled = false;
        audioLoading.style.display = "none";
    }
}

async function generateBraille() {
    const textValue = document.getElementById("textInput").value.trim();
    const brailleBtn = document.getElementById("brailleBtn");
    const brailleOutput = document.getElementById("brailleOutput");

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

async function generateFullPackage() {
    const pkgBtn = document.getElementById("generatePackageBtn");

    if (!state.activeImageBlob) {
        alert("Please choose an image or capture a live photo first.");
        return;
    }

    pkgBtn.disabled = true;
    pkgBtn.textContent = "Processing All...";

    try {
        await extractText();

        const extractedVal = document.getElementById("textInput").value.trim();
        if (!extractedVal) return;

        await Promise.all([generateSpeech(), generateBraille()]);
    } catch (error) {
        console.error("Package generation error:", error);
    } finally {
        pkgBtn.disabled = false;
        pkgBtn.textContent = "Generate Package";
    }
}

// Export and local archive actions
function downloadBRF() {
    const brailleText = document.getElementById("brailleOutput").value.trim();
    if (!brailleText) {
        alert("No Braille text available. Generate the Braille translation first.");
        return;
    }

    const blob = new Blob([brailleText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "telugu_document.brf";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function openRegModal() {
    const textContent = document.getElementById("textInput").value.trim();
    const brailleContent = document.getElementById("brailleOutput").value.trim();

    if (!textContent || !brailleContent) {
        alert("Missing text or Braille. Extract text and generate Braille first.");
        return;
    }

    if (!state.activeAudioBlob) {
        alert("Missing audio. Click Generate Audio first.");
        return;
    }

    const input = document.getElementById("regNumberInput");
    input.value = "";
    document.getElementById("regModal").style.display = "flex";
    input.focus();
}

function closeRegModal() {
    document.getElementById("regModal").style.display = "none";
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

async function saveAllFiles() {
    const regNumber = document.getElementById("regNumberInput").value.trim().toUpperCase();
    if (!regNumber) {
        alert("Please enter a valid registration number.");
        return;
    }

    closeRegModal();

    const textContent = document.getElementById("textInput").value.trim();
    const brailleContent = document.getElementById("brailleOutput").value.trim();
    const saveBtn = document.getElementById("saveFilesBtn");
    saveBtn.disabled = true;

    try {
        const formData = new FormData();
        formData.append("reg_number", regNumber);
        formData.append("text_content", textContent);
        formData.append("braille_content", brailleContent);
        formData.append("audio_file", state.activeAudioBlob, "Telugu_TTS.mp3");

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
