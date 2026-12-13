const API_BASE_URL = "http://127.0.0.1:8000";

const TTS_DEFAULTS = {
    target_language_code: "te-IN",
    speaker: "shubh_enhi_ads",
    model: "bulbul:v4-flash",
};

const ALLOWED_OCR_TEXT_PATTERN =
    /[\u0C00-\u0C7F A-Za-z0-9\s!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~₹$€£¥±×÷≤≥≠≈√∞∑∏∫∂∆∇∝∈∉⊂⊆∪∩∧∨¬→←↔−°′″‰]/;
const SUPPORTED_IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

const state = {
    activeDocumentBlob: null,
    activeAudioBlob: null,
    tempPdfId: null,
    objectUrls: [],
    zoomLevel: 100,
    isPdf: false,
    pdfPages: [],
    currentPageIndex: 0,
    pageTexts: [],
    pageBrailles: [],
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

// Update the Download Package button label to show 4 files when a live-captured PDF is active.
function updateDownloadPackageButton() {
    const btn = getElement("downloadPackageBtn");
    if (!btn) return;
    btn.textContent = state.tempPdfId ? "Download Package (4 Files)" : "Download Package";
}

// Delete any temporary PDF on the backend when a new document is chosen, captured, or workspace resets.
function cleanupTempPdf(useBeacon = false) {
    if (!state.tempPdfId) return;

    const idToDelete = state.tempPdfId;
    state.tempPdfId = null;
    updateDownloadPackageButton();

    if (useBeacon && navigator.sendBeacon) {
        navigator.sendBeacon(`${API_BASE_URL}/cleanup-temp-pdf/${idToDelete}`);
        return;
    }

    fetch(`${API_BASE_URL}/temp-pdf/${idToDelete}`, { method: "DELETE" }).catch(() => {});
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

// Render the active image or PDF page inside Panel 1.
function isSupportedImageFile(file) {
    const extension = `.${file.name.split(".").pop()?.toLowerCase() || ""}`;
    return SUPPORTED_IMAGE_EXTENSIONS.has(extension);
}

function renderCurrentPage() {
    if (state.pdfPages.length === 0) return;

    const previewImg = getElement("previewImg");
    const placeholder = getElement("placeholderText");
    const pagination = getElement("pdfPagination");
    const container = getElement("imageContainer");

    previewImg.src = state.pdfPages[state.currentPageIndex];
    previewImg.style.display = "block";
    placeholder.style.display = "none";

    container.classList.toggle("pdf-reader-active", state.isPdf);
    previewImg.classList.toggle("pdf-page-sheet", state.isPdf);

    getElement("pageIndicator").textContent = `${state.currentPageIndex + 1} / ${state.pdfPages.length}`;
    getElement("prevPageBtn").disabled = state.currentPageIndex === 0;
    getElement("nextPageBtn").disabled = state.currentPageIndex === state.pdfPages.length - 1;

    pagination.style.display = state.isPdf ? "flex" : "none";
    getElement("zoomControls").style.display = "flex";
    resetZoom();
}

// Navigate between PDF pages in the reader.
function changePage(step) {
    if (!state.isPdf || state.pdfPages.length <= 1) return;

    const nextIndex = state.currentPageIndex + step;
    if (nextIndex < 0 || nextIndex >= state.pdfPages.length) return;

    state.currentPageIndex = nextIndex;
    renderCurrentPage();
}

// Zoom is limited to 100%-400% to keep the document usable.
function zoomImage(delta) {
    state.zoomLevel = Math.min(400, Math.max(100, state.zoomLevel + delta));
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

    // Enable scrollbars only when zoomed past 100%.
    container.style.overflow = isDefaultZoom ? "hidden" : "auto";
    container.style.alignItems = isDefaultZoom ? "center" : "flex-start";
    container.style.justifyContent = isDefaultZoom ? "center" : "flex-start";
}

// Format all extracted PDF pages with clear page delimiters.
function formatAllPagesText() {
    if (state.pageTexts.length === 0) return "";
    if (!state.isPdf) return state.pageTexts[0] || "";

    return state.pageTexts
        .map((pageText, idx) => {
            const body = pageText && pageText.trim() ? pageText.trim() : "(No text found on this page)";
            return `--- Page ${idx + 1} ---\n${body}`;
        })
        .join("\n\n");
}

function formatAllPagesBraille() {
    if (state.pageBrailles.length === 0) return "";
    if (!state.isPdf) return state.pageBrailles[0] || "";

    const hasAnyBraille = state.pageBrailles.some((b) => b && b.trim());
    if (!hasAnyBraille) return "";

    return state.pageBrailles
        .map((pageBraille, idx) => `--- Page ${idx + 1} ---\n${(pageBraille || "").trim()}`)
        .join("\n\n");
}

function refreshTextAndBrailleDisplay() {
    if (state.pageTexts.length === 0) return;

    getElement("textInput").value = formatAllPagesText();
    getElement("brailleOutput").value = formatAllPagesBraille();
}

// Keep per-page arrays synced when the user edits text manually.
function handleTextEditorInput() {
    const val = getElement("textInput").value;
    if (!state.isPdf || state.pageTexts.length === 0) {
        state.pageTexts[0] = val;
        return;
    }

    const pageRegex = /---\s*Page\s+(\d+)\s*---\r?\n([\s\S]*?)(?=(?:\r?\n\r?\n---\s*Page\s+\d+\s*---)|$)/g;
    let match;
    let foundHeaders = false;

    while ((match = pageRegex.exec(val)) !== null) {
        foundHeaders = true;
        const pageIdx = parseInt(match[1], 10) - 1;
        if (pageIdx >= 0 && pageIdx < state.pageTexts.length) {
            state.pageTexts[pageIdx] = match[2].trim();
        }
    }

    if (!foundHeaders) {
        state.pageTexts = [val];
    }
}

// Reset all temporary document, text, Braille, audio, and zoom state.
function resetWorkspace() {
    cleanupTempPdf();
    revokeAllObjectUrls();
    state.activeDocumentBlob = null;
    state.activeAudioBlob = null;
    state.isPdf = false;
    state.pdfPages = [];
    state.currentPageIndex = 0;
    state.pageTexts = [];
    state.pageBrailles = [];

    getElement("imageInput").value = "";

    const previewImg = getElement("previewImg");
    previewImg.style.display = "none";
    previewImg.src = "";
    previewImg.classList.remove("pdf-page-sheet");

    const container = getElement("imageContainer");
    container.style.overflow = "hidden";
    container.style.alignItems = "center";
    container.style.justifyContent = "center";
    container.classList.remove("pdf-reader-active");

    const placeholder = getElement("placeholderText");
    placeholder.style.display = "block";
    placeholder.textContent = "No Document Selected";

    getElement("pdfPagination").style.display = "none";
    getElement("zoomControls").style.display = "none";
    resetZoom();

    const textInput = getElement("textInput");
    textInput.value = "";
    textInput.setAttribute("readonly", true);
    getElement("editToggleBtn").textContent = "Enable Editing";
    getElement("generateBtn").disabled = false;
    getElement("brailleBtn").disabled = false;

    getElement("brailleOutput").value = "";

    const audioPlayer = getElement("audioPlayer");
    audioPlayer.pause();
    audioPlayer.src = "";
    audioPlayer.style.display = "none";
}

// Immediately clear previous workspace state before opening the file picker.
function triggerChooseFile() {
    resetWorkspace();
    getElement("imageInput").click();
}

// Toggle editing on the extracted text area and lock/unlock audio & Braille generation.
function toggleEditMode() {
    const textInput = getElement("textInput");
    const toggleBtn = getElement("editToggleBtn");
    const generateBtn = getElement("generateBtn");
    const brailleBtn = getElement("brailleBtn");
    const isReadOnly = textInput.hasAttribute("readonly");

    textInput.toggleAttribute("readonly", !isReadOnly);
    toggleBtn.textContent = isReadOnly ? "Lock Text" : "Enable Editing";

    // Disable Generate Audio and Generate Braille while editing until Lock Text is clicked.
    generateBtn.disabled = isReadOnly;
    brailleBtn.disabled = isReadOnly;

    if (isReadOnly) {
        textInput.focus();
    }
}

// Validate the selected file and open the image or PDF Reader view immediately.
async function handleFileSelect() {
    const fileInput = getElement("imageInput");
    const selectedFile = fileInput.files?.[0];

    if (!selectedFile) return;

    const isPdf = selectedFile.type === "application/pdf" || selectedFile.name.toLowerCase().endsWith(".pdf");
    const isImage = isSupportedImageFile(selectedFile);

    if (!isPdf && !isImage) {
        alert("Please select a PDF or image file (JPG, JPEG, PNG, WEBP).");
        fileInput.value = "";
        return;
    }

    cleanupTempPdf();
    revokeAllObjectUrls();
    state.activeDocumentBlob = selectedFile;
    state.activeAudioBlob = null;
    state.isPdf = isPdf;
    state.pdfPages = [];
    state.currentPageIndex = 0;
    state.pageTexts = [];
    state.pageBrailles = [];

    if (isPdf) {
        const previewImg = getElement("previewImg");
        const placeholder = getElement("placeholderText");
        previewImg.style.display = "none";
        placeholder.style.display = "block";
        placeholder.textContent = "Loading PDF Reader...";

        try {
            const formData = new FormData();
            formData.append("file", selectedFile, selectedFile.name);

            const response = await postForm("/preview-pdf", formData, "Failed to render PDF pages.");
            const data = await response.json();

            state.pdfPages = data.pages || [];
            state.currentPageIndex = 0;
            renderCurrentPage();
        } catch (error) {
            console.error(error);
            placeholder.textContent = "No Document Selected";
            alert(`PDF Reader error: ${error.message}`);
        }
    } else {
        state.pdfPages = [trackObjectUrl(selectedFile)];
        renderCurrentPage();
    }
}

// Clear previous workspace data, capture pages sequentially via webcam, and load the resulting PDF preview.
async function captureLiveImage() {
    resetWorkspace();

    const captureBtn = getElement("captureWebcamBtn");
    captureBtn.disabled = true;

    try {
        const response = await sendRequest("/capture-image", { method: "GET" }, "Webcam capture failed.");
        const data = await response.json();

        const pdfResponse = await sendRequest(
            `/temp-pdf/${data.temp_pdf_id}`,
            { method: "GET" },
            "Failed to load captured PDF.",
        );
        const pdfBlob = await pdfResponse.blob();

        revokeAllObjectUrls();
        state.tempPdfId = data.temp_pdf_id;
        state.activeDocumentBlob = new File([pdfBlob], data.filename || "live_capture.pdf", {
            type: "application/pdf",
        });
        state.activeAudioBlob = null;
        state.isPdf = true;
        state.pdfPages = data.pages || [];
        state.currentPageIndex = 0;
        state.pageTexts = [];
        state.pageBrailles = [];

        updateDownloadPackageButton();
        renderCurrentPage();
    } catch (error) {
        console.error(error);
        if (!error.message.toLowerCase().includes("cancelled")) {
            alert(`Webcam error: ${error.message}`);
        }
    } finally {
        captureBtn.disabled = false;
    }
}

// Send the selected PDF or image to Sarvam OCR and display the extracted Telugu text.
async function extractText() {
    const extractBtn = getElement("extractBtn");
    const extractLoading = getElement("extractLoading");
    const textInput = getElement("textInput");
    const brailleOutput = getElement("brailleOutput");

    if (!state.activeDocumentBlob) {
        alert("Please select a PDF or image, or capture a live photo first.");
        return;
    }

    const formData = new FormData();
    formData.append("file", state.activeDocumentBlob, state.activeDocumentBlob.name || "document.jpg");

    extractBtn.disabled = true;
    extractLoading.style.display = "block";
    extractLoading.textContent = state.isPdf ? "Extracting text page by page..." : "Processing image...";
    textInput.value = "";
    brailleOutput.value = "";

    try {
        const response = await postForm("/extract-text", formData, "Failed to extract text from the server.");
        const data = await response.json();

        if (data.pages && data.pages.length > 0) {
            state.pdfPages = data.pages;
            state.isPdf = Boolean(data.is_pdf);
            if (state.currentPageIndex >= state.pdfPages.length) {
                state.currentPageIndex = 0;
            }
            renderCurrentPage();
        }

        const extractedTexts =
            data.page_results && data.page_results.length > 0
                ? data.page_results.map((item) => (item.text || "").trim())
                : data.text
                  ? [data.text.trim()]
                  : [];

        const hasAllowedText = extractedTexts.some((text) => ALLOWED_OCR_TEXT_PATTERN.test(text));

        if (!hasAllowedText) {
            state.pageTexts = [];
            state.pageBrailles = [];
            textInput.value = "";
            brailleOutput.value = "";
            alert(
                state.isPdf
                    ? "No Telugu, English letters, numbers, or supported symbols were found in this PDF."
                    : "No Telugu, English letters, numbers, or supported symbols were found in this image.",
            );
            return;
        }

        state.pageTexts = extractedTexts;
        state.pageBrailles = new Array(state.pageTexts.length).fill("");
        refreshTextAndBrailleDisplay();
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
        generateBtn.disabled = !getElement("textInput").hasAttribute("readonly");
        audioLoading.style.display = "none";
    }
}

// Convert the current Telugu text (per page or full document) to Bharati Braille.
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
        const hasPageDelimiters = /---\s*Page\s+\d+\s*---/.test(textValue);

        if (state.isPdf && state.pageTexts.length > 0 && hasPageDelimiters) {
            const convertedPages = await Promise.all(
                state.pageTexts.map(async (pageText) => {
                    if (!pageText || !pageText.trim()) return "";
                    const res = await postJson(
                        "/convert-braille",
                        { text: pageText },
                        "Failed to convert text to Braille.",
                    );
                    const json = await res.json();
                    return json.braille || "";
                }),
            );
            state.pageBrailles = convertedPages;
            refreshTextAndBrailleDisplay();
        } else {
            const response = await postJson(
                "/convert-braille",
                { text: textValue },
                "Failed to convert text to Braille.",
            );
            const data = await response.json();
            state.pageBrailles = [data.braille];
            brailleOutput.value = data.braille;
        }
    } catch (error) {
        console.error(error);
        alert(`Failed to generate Braille: ${error.message}`);
    } finally {
        brailleBtn.disabled = !getElement("textInput").hasAttribute("readonly");
        brailleBtn.textContent = "Generate Braille";
    }
}

// Run OCR, TTS, and Braille generation as one workflow.
async function generateFullPackage() {
    const pkgBtn = getElement("generatePackageBtn");

    if (!state.activeDocumentBlob) {
        alert("Please choose a PDF or image, or capture a live photo first.");
        return;
    }

    // Lock text editing if it was left open before generating the full package.
    const textInput = getElement("textInput");
    if (!textInput.hasAttribute("readonly")) {
        textInput.setAttribute("readonly", true);
        getElement("editToggleBtn").textContent = "Enable Editing";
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

// Send the generated files (including temporary captured PDF when present) to the backend archive.
async function saveAllFiles() {
    const regNumber = getElement("regNumberInput").value.trim().toUpperCase();

    if (!regNumber) {
        alert("Please enter a valid registration number.");
        return;
    }

    closeRegModal();

    const textContent = getElement("textInput").value.trim();
    const brailleContent = getElement("brailleOutput").value.trim();

    const formData = new FormData();
    formData.append("reg_number", regNumber);
    formData.append("text_content", textContent);
    formData.append("braille_content", brailleContent);
    formData.append("audio_file", state.activeAudioBlob, "Telugu_TTS.mp3");

    if (state.tempPdfId) {
        formData.append("temp_pdf_id", state.tempPdfId);
    }

    const saveBtn = getElement("saveFilesBtn");
    saveBtn.disabled = true;

    try {
        const response = await postForm("/save-local-files", formData, "Failed to save files to the local library.");
        const result = await response.json();

        if (result.success) {
            if (result.saved_count === 4) {
                state.tempPdfId = null;
                updateDownloadPackageButton();
            }
            alert(`Saved ${result.saved_count || 3} files to:\n${result.path}`);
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

// Allow Left/Right arrow keys to flip pages in the PDF Reader when not typing in inputs.
document.addEventListener("keydown", (event) => {
    const activeTag = document.activeElement?.tagName || "";
    if (activeTag === "TEXTAREA" || activeTag === "INPUT") return;
    if (!state.isPdf || state.pdfPages.length <= 1) return;

    if (event.key === "ArrowLeft") {
        changePage(-1);
    } else if (event.key === "ArrowRight") {
        changePage(1);
    }
});

// Clean up any temporary captured PDF if the user refreshes or closes the tab.
window.addEventListener("beforeunload", () => cleanupTempPdf(true));

window.addEventListener("DOMContentLoaded", resetWorkspace);
