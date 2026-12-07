let activeFileBlob = null;
let currentFileUrl = null;
let currentZoom = 100;

// --- ZOOM CONTROLS ---
function zoomImage(amount) {
    currentZoom += amount;
    if (currentZoom < 50) currentZoom = 50;
    if (currentZoom > 400) currentZoom = 400;
    applyZoom();
}

function resetZoom() {
    currentZoom = 100;
    applyZoom();
}

// FIX: Prevents cutoff on left/top by anchoring to flex-start when zoomed
function applyZoom() {
    const img = document.getElementById("previewImg");
    const container = document.getElementById("imageContainer");

    if (currentZoom === 100) {
        img.style.width = "auto";
        img.style.maxWidth = "100%";
        img.style.maxHeight = "100%";
        img.style.objectFit = "contain";
        // Perfectly center standard images
        container.style.alignItems = "center";
        container.style.justifyContent = "center";
    } else {
        img.style.width = currentZoom + "%";
        img.style.maxWidth = "none";
        img.style.maxHeight = "none";
        img.style.objectFit = "initial";
        // Anchor to top-left to allow scrolling in all directions without cutoff
        container.style.alignItems = "flex-start";
        container.style.justifyContent = "flex-start";
    }
}

// --- WORKSPACE MANAGEMENT ---
function resetWorkspace() {
    activeFileBlob = null;
    if (currentFileUrl) URL.revokeObjectURL(currentFileUrl);
    currentFileUrl = null;

    document.getElementById("imageInput").value = "";
    document.getElementById("previewImg").style.display = "none";
    document.getElementById("previewImg").src = "";

    // Reset placeholder to perfectly center
    const container = document.getElementById("imageContainer");
    container.style.alignItems = "center";
    container.style.justifyContent = "center";
    document.getElementById("placeholderText").style.display = "block";

    document.getElementById("zoomControls").style.display = "none";
    resetZoom();

    document.getElementById("textInput").value = "";
    document.getElementById("brailleOutput").value = "";

    const audioPlayer = document.getElementById("audioPlayer");
    audioPlayer.src = "";
    audioPlayer.style.display = "none";

    const textInput = document.getElementById("textInput");
    textInput.setAttribute("readonly", true);
    document.getElementById("editToggleBtn").textContent = "Enable Editing";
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

// --- IMAGE SOURCING ---
function handleFileSelect() {
    const fileInput = document.getElementById("imageInput");
    const previewImg = document.getElementById("previewImg");
    const placeholder = document.getElementById("placeholderText");

    if (fileInput.files && fileInput.files[0]) {
        activeFileBlob = fileInput.files[0];
        if (currentFileUrl) URL.revokeObjectURL(currentFileUrl);
        currentFileUrl = URL.createObjectURL(activeFileBlob);

        previewImg.src = currentFileUrl;
        previewImg.style.display = "block";
        placeholder.style.display = "none";

        document.getElementById("zoomControls").style.display = "flex";
        resetZoom();
    }
}

async function captureLiveImage() {
    const captureBtn = document.getElementById("captureWebcamBtn");
    const previewImg = document.getElementById("previewImg");
    const placeholder = document.getElementById("placeholderText");
    const fileInput = document.getElementById("imageInput");

    captureBtn.disabled = true;

    try {
        const response = await fetch("http://127.0.0.1:8000/capture-image");
        if (!response.ok) throw new Error("Capture cancelled or failed.");

        activeFileBlob = await response.blob();
        fileInput.value = "";

        if (currentFileUrl) URL.revokeObjectURL(currentFileUrl);
        currentFileUrl = URL.createObjectURL(activeFileBlob);

        previewImg.src = currentFileUrl;
        previewImg.style.display = "block";
        placeholder.style.display = "none";

        document.getElementById("zoomControls").style.display = "flex";
        resetZoom();
    } catch (error) {
        console.error(error);
        if (!error.message.includes("cancelled")) {
            alert("Error accessing webcam. Ensure backend is running.");
        }
    } finally {
        captureBtn.disabled = false;
    }
}

// --- OCR AND TRANSLATION ---
async function extractText() {
    const extractBtn = document.getElementById("extractBtn");
    const extractLoading = document.getElementById("extractLoading");
    const textInput = document.getElementById("textInput");

    if (!activeFileBlob) {
        alert("Please select a file or capture a live image first!");
        return;
    }

    const formData = new FormData();
    formData.append("file", activeFileBlob, "document.jpg");

    extractBtn.disabled = true;
    extractLoading.style.display = "block";
    textInput.value = "";

    try {
        const response = await fetch("http://127.0.0.1:8000/extract-text", {
            method: "POST",
            body: formData,
        });

        if (!response.ok) throw new Error("Failed to extract text from the server.");
        const data = await response.json();

        if (data.text) {
            textInput.value = data.text;
        } else {
            alert("No text was found in this document.");
        }
    } catch (error) {
        console.error(error);
        alert("Error extracting text. Make sure your backend is running.");
    } finally {
        extractBtn.disabled = false;
        extractLoading.style.display = "none";
    }
}

async function generateSpeech() {
    const textInput = document.getElementById("textInput").value.trim();
    const generateBtn = document.getElementById("generateBtn");
    const audioLoading = document.getElementById("audioLoading");
    const audioPlayer = document.getElementById("audioPlayer");

    if (!textInput) {
        alert("Text box is empty! Please upload a document to extract text.");
        return;
    }

    generateBtn.disabled = true;
    audioLoading.style.display = "block";
    audioPlayer.style.display = "none";

    try {
        const response = await fetch("http://127.0.0.1:8000/generate-audio", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                text: textInput,
                target_language_code: "te-IN",
                speaker: "shubh_enhi_ads",
                model: "bulbul:v4-flash",
            }),
        });

        if (!response.ok) throw new Error("Server Error on TTS generation.");

        const blob = await response.blob();
        audioPlayer.src = URL.createObjectURL(blob);
        audioPlayer.style.display = "block";
    } catch (error) {
        console.error(error);
        alert("Failed to generate audio.");
    } finally {
        generateBtn.disabled = false;
        audioLoading.style.display = "none";
    }
}

async function generateBraille() {
    const textInput = document.getElementById("textInput").value.trim();
    const brailleBtn = document.getElementById("brailleBtn");
    const brailleOutput = document.getElementById("brailleOutput");

    if (!textInput) {
        alert("Text box is empty! Please upload a document to extract text.");
        return;
    }

    brailleBtn.disabled = true;
    brailleBtn.textContent = "Translating...";

    try {
        const response = await fetch("http://127.0.0.1:8000/convert-braille", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: textInput }),
        });

        if (!response.ok) throw new Error("Failed to convert to Braille.");
        const data = await response.json();

        brailleOutput.value = data.braille;
    } catch (error) {
        console.error(error);
        alert("Failed to generate Braille. Ensure the backend is running.");
    } finally {
        brailleBtn.disabled = false;
        brailleBtn.textContent = "Generate Braille";
    }
}

async function generateFullPackage() {
    const pkgBtn = document.getElementById("generatePackageBtn");

    if (!activeFileBlob) {
        alert("Please choose a file or capture a live image first!");
        return;
    }

    pkgBtn.disabled = true;
    pkgBtn.textContent = "Processing All...";

    try {
        await extractText();

        const textVal = document.getElementById("textInput").value.trim();
        if (!textVal) return;

        await Promise.all([generateSpeech(), generateBraille()]);
    } catch (error) {
        console.error("Pipeline Error:", error);
    } finally {
        pkgBtn.disabled = false;
        pkgBtn.textContent = "Generate Package";
    }
}

// --- SAVING AND DOWNLOADING ---
function downloadBRF() {
    const brailleText = document.getElementById("brailleOutput").value.trim();
    if (!brailleText) {
        alert("No Braille text available! Please generate the Braille translation first.");
        return;
    }
    const blob = new Blob([brailleText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "telugu_document.brf";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function openRegModal() {
    const textContent = document.getElementById("textInput").value.trim();
    const brailleContent = document.getElementById("brailleOutput").value.trim();
    const audioSrc = document.getElementById("audioPlayer").src;

    if (!textContent || !brailleContent) {
        alert("Missing text or Braille! Please extract text and generate Braille first.");
        return;
    }

    if (!audioSrc || !audioSrc.startsWith("blob:")) {
        alert("Missing Audio! Please click 'Generate Audio' first.");
        return;
    }

    document.getElementById("regNumberInput").value = "";
    document.getElementById("regModal").style.display = "flex";
}

function closeRegModal() {
    document.getElementById("regModal").style.display = "none";
}

async function saveAllFiles() {
    const regNumber = document.getElementById("regNumberInput").value.trim().toUpperCase();

    if (!regNumber) {
        alert("Please enter a valid Registration Number.");
        return;
    }

    closeRegModal();

    const textContent = document.getElementById("textInput").value.trim();
    const brailleContent = document.getElementById("brailleOutput").value.trim();
    const audioSrc = document.getElementById("audioPlayer").src;

    const saveBtn = document.getElementById("saveFilesBtn");
    saveBtn.disabled = true;

    try {
        const audioResp = await fetch(audioSrc);
        const audioBlob = await audioResp.blob();

        const formData = new FormData();
        formData.append("reg_number", regNumber);
        formData.append("text_content", textContent);
        formData.append("braille_content", brailleContent);
        formData.append("audio_file", audioBlob, "Telugu_TTS.mp3");

        const response = await fetch("http://127.0.0.1:8000/save-local-files", {
            method: "POST",
            body: formData,
        });

        const result = await response.json();

        if (result.success) {
            alert(`✅ Successfully saved 3 files to:\n${result.path}`);
        } else {
            alert(`❌ Failed:\n${result.error}`);
        }
    } catch (error) {
        console.error(error);
        alert("Error saving files: " + error.message);
    } finally {
        saveBtn.disabled = false;
    }
}

// Call reset on initial load so everything is perfectly centered
window.onload = () => {
    resetWorkspace();
};
