// ArgoAI Potato Disease Diagnostic Hub - Application Controller

const API_BASE_URL = "http://127.0.0.1:8000";

// Disease Database
const DISEASE_DATABASE = {
    "Healthy": {
        badgeClass: "badge-healthy",
        color: "#10b981",
        description: "The potato leaf displays excellent health with no signs of fungal or bacterial pathogen activity. Cell structures are sound, and chlorophyll distribution appears uniform.",
        remedies: [
            "Maintain current crop rotation schedules (3-4 years between nightshades).",
            "Monitor soil nutrients to sustain optimal plant immunity.",
            "Inspect weekly for early detection of airborne spore landing."
        ]
    },
    "Early_Blight": {
        badgeClass: "badge-early",
        color: "#f59e0b",
        description: "Caused by the fungus Alternaria solani. It typically targets older foliage first, producing dark brown, concentric rings ('target-board' pattern). While slower-moving than Late Blight, it can significantly limit crop yield.",
        remedies: [
            "Prune and destroy infected lower leaves to increase aeration.",
            "Avoid overhead watering; instead, use drip irrigation to keep foliage dry.",
            "If severe, apply preventive copper-based fungicides or bio-fungicides."
        ]
    },
    "Late_Blight": {
        badgeClass: "badge-late",
        color: "#ef4444",
        description: "Caused by the water-mold Phytophthora infestans. This is a highly destructive pathogen that spreads rapidly in cool, humid environments. Leads to dark, water-soaked lesions and rapid decay. Prompt quarantine is required.",
        remedies: [
            "Uproot and securely bag/dispose of infected plants (do not compost).",
            "Apply specialized systemic fungicides immediately to surrounding healthy zones.",
            "Improve drainage and space plants widely to dry dew and rainwater quickly."
        ]
    }
};

// State Variables
let selectedFile = null;
let lastPredictionData = null;

// DOM Elements
const elements = {
    statusDot: document.getElementById("statusDot"),
    statusText: document.getElementById("statusText"),
    dropzone: document.getElementById("dropzone"),
    fileInput: document.getElementById("fileInput"),
    previewContainer: document.getElementById("previewContainer"),
    previewImage: document.getElementById("previewImage"),
    scanOverlay: document.getElementById("scanOverlay"),
    scanProgressText: document.getElementById("scanProgressText"),
    
    // Buttons
    btnAnalyze: document.getElementById("btnAnalyze"),
    btnReset: document.getElementById("btnReset"),
    btnDownloadReport: document.getElementById("btnDownloadReport"),
    
    // Error & Results Panels
    errorCard: document.getElementById("errorCard"),
    errorMessage: document.getElementById("errorMessage"),
    resultPlaceholder: document.getElementById("resultPlaceholder"),
    resultsDisplay: document.getElementById("resultsDisplay"),
    
    // Output fields
    diagnosisLabel: document.getElementById("diagnosisLabel"),
    confidenceCircleVal: document.getElementById("confidenceCircleVal"),
    confidenceTextVal: document.getElementById("confidenceTextVal"),
    resultOriginalImg: document.getElementById("resultOriginalImg"),
    resultGradcamImg: document.getElementById("resultGradcamImg"),
    diseaseTitle: document.getElementById("diseaseTitle"),
    diseaseDesc: document.getElementById("diseaseDesc"),
    remedyList: document.getElementById("remedyList"),
    
    // Tab switching
    tabOriginal: document.getElementById("tabOriginal"),
    tabGradcam: document.getElementById("tabGradcam"),
    panelOriginal: document.getElementById("panelOriginal"),
    panelGradcam: document.getElementById("panelGradcam")
};

// Initialize Application
document.addEventListener("DOMContentLoaded", () => {
    checkBackendHealth();
    setupUploadHandlers();
    setupTabHandlers();
    setupReportHandlers();
});

// 1. Health Check
async function checkBackendHealth() {
    setConnectionState("checking", "Connecting to API...");
    try {
        const response = await fetch(`${API_BASE_URL}/`);
        if (response.ok) {
            setConnectionState("connected", "API Online");
        } else {
            setConnectionState("disconnected", "API Error Status");
        }
    } catch (error) {
        console.error("Health check error:", error);
        setConnectionState("disconnected", "API Offline");
    }
}

function setConnectionState(state, message) {
    elements.statusDot.className = "status-dot " + state;
    elements.statusText.textContent = message;
}

// 2. Upload Handlers
function setupUploadHandlers() {
    // Dropzone drag/drop
    elements.dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        elements.dropzone.classList.add("dragover");
    });

    elements.dropzone.addEventListener("dragleave", () => {
        elements.dropzone.classList.remove("dragover");
    });

    elements.dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        elements.dropzone.classList.remove("dragover");
        if (e.dataTransfer.files.length > 0) {
            handleFileSelection(e.dataTransfer.files[0]);
        }
    });

    // Dropzone click triggers input
    elements.dropzone.addEventListener("click", () => {
        elements.fileInput.click();
    });

    elements.fileInput.addEventListener("change", (e) => {
        if (e.target.files.length > 0) {
            handleFileSelection(e.target.files[0]);
        }
    });

    // Analyze Button
    elements.btnAnalyze.addEventListener("click", runPrediction);

    // Reset Button
    elements.btnReset.addEventListener("click", resetUploader);
}

function handleFileSelection(file) {
    // Basic format validation
    if (!file.type.startsWith("image/")) {
        showError("Invalid file type. Please select a valid leaf image (PNG, JPG, JPEG).");
        return;
    }
    
    // Size limit check (10MB)
    if (file.size > 10 * 1024 * 1024) {
        showError("File is too large. Please upload an image under 10MB.");
        return;
    }

    selectedFile = file;
    clearError();

    // Show preview
    const objectUrl = URL.createObjectURL(file);
    elements.previewImage.src = objectUrl;
    elements.previewContainer.style.display = "block";
    elements.dropzone.classList.add("has-file");
    
    // Update dropzone content
    elements.dropzone.querySelector(".upload-icon").style.display = "none";
    elements.dropzone.querySelector(".dropzone-text").style.display = "none";
    elements.dropzone.querySelector(".file-specs").style.display = "none";
    
    // Enable Analyze Button
    elements.btnAnalyze.disabled = false;
}

function resetUploader() {
    selectedFile = null;
    lastPredictionData = null;
    elements.fileInput.value = "";
    elements.previewContainer.style.display = "none";
    elements.previewImage.src = "";
    elements.dropzone.classList.remove("has-file");
    
    // Restore dropzone texts
    elements.dropzone.querySelector(".upload-icon").style.display = "block";
    elements.dropzone.querySelector(".dropzone-text").style.display = "block";
    elements.dropzone.querySelector(".file-specs").style.display = "block";
    
    // Reset buttons and overlay
    elements.btnAnalyze.disabled = true;
    elements.scanOverlay.classList.remove("active");
    
    // Reset output views
    elements.resultsDisplay.style.display = "none";
    elements.resultPlaceholder.style.display = "flex";
    clearError();
}

// 3. Tab switching handlers
function setupTabHandlers() {
    elements.tabOriginal.addEventListener("click", () => switchTab("original"));
    elements.tabGradcam.addEventListener("click", () => switchTab("gradcam"));
}

function switchTab(tab) {
    if (tab === "original") {
        elements.tabOriginal.classList.add("active");
        elements.tabGradcam.classList.remove("active");
        elements.panelOriginal.classList.add("active");
        elements.panelGradcam.classList.remove("active");
    } else {
        elements.tabOriginal.classList.remove("active");
        elements.tabGradcam.classList.add("active");
        elements.panelOriginal.classList.remove("active");
        elements.panelGradcam.classList.add("active");
    }
}

// 4. API Request and Prediction
async function runPrediction() {
    if (!selectedFile) return;

    // Show active scanning animations
    elements.scanOverlay.classList.add("active");
    elements.btnAnalyze.disabled = true;
    elements.btnReset.disabled = true;
    clearError();

    // Sequence stages of mock processing texts
    const stages = [
        "Uploading leaf tissue image...",
        "Feeding input to EfficientNet-B0...",
        "Evaluating lesion markers...",
        "Extracting top convolutional layers...",
        "Superimposing Grad-CAM heatmaps..."
    ];
    
    let stageIdx = 0;
    const interval = setInterval(() => {
        if (stageIdx < stages.length - 1) {
            stageIdx++;
            elements.scanProgressText.textContent = stages[stageIdx];
        }
    }, 900);

    elements.scanProgressText.textContent = stages[0];

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
        const response = await fetch(`${API_BASE_URL}/predict`, {
            method: "POST",
            body: formData
        });

        clearInterval(interval);

        if (!response.ok) {
            throw new Error(`API returned an error code: ${response.status}`);
        }

        const data = await response.json();
        
        // Hide scan state
        elements.scanOverlay.classList.remove("active");
        elements.btnReset.disabled = false;
        
        displayResults(data);
    } catch (error) {
        clearInterval(interval);
        console.error("Prediction failed:", error);
        
        elements.scanOverlay.classList.remove("active");
        elements.btnAnalyze.disabled = false;
        elements.btnReset.disabled = false;
        
        showError("Diagnostic failed: Could not establish secure request with backend API.");
    }
}

// 5. Render results
function displayResults(data) {
    // 1. Map backend class response
    const predictionName = data.prediction; // Healthy, Early_Blight, Late_Blight
    const info = DISEASE_DATABASE[predictionName] || {
        badgeClass: "badge-early",
        color: "#3b82f6",
        description: `Diagnosed condition: ${predictionName}. No clinical guides found for this classification.`,
        remedies: ["Monitor the plant carefully.", "Contact agricultural extension service."]
    };

    // 2. Set Diagnosis badge text
    const displayLabel = predictionName.replace("_", " ");
    elements.diagnosisLabel.className = `diagnosis-badge ${info.badgeClass}`;
    elements.diagnosisLabel.textContent = displayLabel;

    // Save prediction details for PDF generation
    lastPredictionData = {
        predictionName: predictionName,
        displayLabel: displayLabel,
        confidence: data.confidence,
        info: info,
        gradcamImage: data.gradcam_image
    };

    // 3. Render SVG circular confidence chart
    animateConfidenceRing(data.confidence, info.color);

    // 4. Set Original leaf + Grad-CAM output sources
    const originalUrl = URL.createObjectURL(selectedFile);
    elements.resultOriginalImg.src = originalUrl;
    
    // Bypass browser image caching using timestamp URL param
    elements.resultGradcamImg.src = `${data.gradcam_image}?t=${new Date().getTime()}`;

    // 5. Populate remedy block
    elements.diseaseTitle.textContent = `${displayLabel} Profile`;
    elements.diseaseDesc.textContent = info.description;
    
    elements.remedyList.innerHTML = "";
    info.remedies.forEach(rem => {
        const li = document.createElement("li");
        li.textContent = rem;
        elements.remedyList.appendChild(li);
    });

    // 6. Reveal panels
    elements.resultPlaceholder.style.display = "none";
    elements.resultsDisplay.style.display = "block";
    
    // Automatically focus the Grad-CAM tab to show AI diagnostics
    switchTab("gradcam");
    
    // Scroll results panel smoothly on mobile
    elements.resultsDisplay.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function animateConfidenceRing(confidence, color) {
    const radius = 30;
    const circumference = 2 * Math.PI * radius;
    
    elements.confidenceCircleVal.style.strokeDasharray = `${circumference} ${circumference}`;
    elements.confidenceCircleVal.style.stroke = color;
    
    // Animate the stroke-dashoffset over 800ms
    const offset = circumference - (confidence / 100) * circumference;
    elements.confidenceCircleVal.style.strokeDashoffset = offset;
    
    // Animate numbers
    let currentVal = 0;
    const duration = 800; // ms
    const startTime = performance.now();
    
    function updateVal(now) {
        const progress = Math.min((now - startTime) / duration, 1);
        currentVal = (progress * confidence).toFixed(1);
        elements.confidenceTextVal.textContent = `${currentVal}%`;
        
        if (progress < 1) {
            requestAnimationFrame(updateVal);
        } else {
            elements.confidenceTextVal.textContent = `${confidence.toFixed(1)}%`;
        }
    }
    requestAnimationFrame(updateVal);
}

// Helper: Show Error Messages
function showError(msg) {
    elements.errorMessage.textContent = msg;
    elements.errorCard.style.display = "flex";
}

function clearError() {
    elements.errorMessage.textContent = "";
    elements.errorCard.style.display = "none";
}

// 6. Report generation and helper functions
function setupReportHandlers() {
    if (elements.btnDownloadReport) {
        elements.btnDownloadReport.addEventListener("click", downloadPDFReport);
    }
}

function resizeImage(file, maxWidth = 800, maxHeight = 800) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.src = URL.createObjectURL(file);
        img.onload = () => {
            let width = img.width;
            let height = img.height;
            
            // Calculate new dimensions
            if (width > height) {
                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }
            } else {
                if (height > maxHeight) {
                    width = Math.round((width * maxHeight) / height);
                    height = maxHeight;
                }
            }
            
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, width, height);
            
            // Convert canvas to compressed jpeg
            const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
            resolve(dataUrl);
        };
        img.onerror = reject;
    });
}

async function getBase64FromImageUrl(url) {
    const response = await fetch(url);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

async function downloadPDFReport() {
    if (!lastPredictionData || !selectedFile) return;

    const btn = elements.btnDownloadReport;
    const originalText = btn.innerHTML;
    
    // Set loading state
    btn.disabled = true;
    btn.innerHTML = `
        <svg class="animate-spin" style="animation: spin 1s linear infinite; display: inline-block; vertical-align: middle; margin-right: 0.5rem;" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" stroke-opacity="0.25" fill="none"></circle>
            <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"></path>
        </svg>
        Generating Report...
    `;

    try {
        // 1. Convert original image to compressed base64
        const originalBase64 = await resizeImage(selectedFile, 800, 800);

        // 2. Fetch and convert Grad-CAM image to base64
        const gradcamUrlWithCacheBust = `${lastPredictionData.gradcamImage}?t=${new Date().getTime()}`;
        const gradcamBase64 = await getBase64FromImageUrl(gradcamUrlWithCacheBust);

        // 3. Initialize jsPDF
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({
            orientation: "portrait",
            unit: "mm",
            format: "a4"
        });

        // Define palette colors matching the app UI
        const colors = {
            primary: [16, 185, 129], // Emerald
            early: [245, 158, 11], // Amber
            late: [239, 68, 68], // Red
            textDark: [17, 24, 39],
            textGray: [75, 85, 99],
            textLight: [156, 163, 175],
            border: [229, 231, 235],
            bgLight: [249, 250, 251]
        };

        // Get color based on disease classification
        let themeColor = colors.primary;
        let bgBoxColor = [209, 250, 229]; // light green
        let textAlertColor = [6, 95, 70]; // dark green
        
        if (lastPredictionData.predictionName === "Early_Blight") {
            themeColor = colors.early;
            bgBoxColor = [254, 243, 199]; // light yellow
            textAlertColor = [146, 64, 14]; // dark amber
        } else if (lastPredictionData.predictionName === "Late_Blight") {
            themeColor = colors.late;
            bgBoxColor = [254, 226, 226]; // light red
            textAlertColor = [153, 27, 27]; // dark red
        }

        // --- Page Header Accent Bar ---
        doc.setFillColor(themeColor[0], themeColor[1], themeColor[2]);
        doc.rect(0, 0, 210, 4, "F");

        // --- Title Block ---
        // Green leaf logo icon representation
        doc.setFillColor(16, 185, 129);
        doc.ellipse(20, 20, 4, 6, "F");
        doc.setFillColor(52, 211, 153);
        doc.ellipse(24, 22, 3, 4, "F");

        doc.setFont("Helvetica", "bold");
        doc.setFontSize(20);
        doc.setTextColor(colors.textDark[0], colors.textDark[1], colors.textDark[2]);
        doc.text("ArgoAI", 31, 22);

        doc.setFont("Helvetica", "normal");
        doc.setFontSize(9.5);
        doc.setTextColor(colors.textGray[0], colors.textGray[1], colors.textGray[2]);
        doc.text("Potato Foliage Diagnostic Report", 31, 27);

        // Header Line
        doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
        doc.setLineWidth(0.4);
        doc.line(15, 33, 195, 33);

        // --- Metadata Block ---
        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(colors.textGray[0], colors.textGray[1], colors.textGray[2]);
        const dateStr = new Date().toLocaleString();
        doc.text(`Generated: ${dateStr}`, 15, 39);
        doc.text("Analysis Model: EfficientNet-B0 + Grad-CAM Integration", 15, 43);

        // --- Diagnostic Status Card ---
        doc.setFillColor(bgBoxColor[0], bgBoxColor[1], bgBoxColor[2]);
        doc.roundedRect(15, 48, 180, 18, 2, 2, "F");

        // Labels in Box
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(textAlertColor[0], textAlertColor[1], textAlertColor[2]);
        doc.text("DIAGNOSTIC STATUS / CLASSIFICATION", 20, 53);

        doc.setFont("Helvetica", "bold");
        doc.setFontSize(12);
        doc.text(`${lastPredictionData.displayLabel} — ${lastPredictionData.confidence.toFixed(1)}% Confidence`, 20, 61);

        // --- Images Grid ---
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(colors.textDark[0], colors.textDark[1], colors.textDark[2]);
        doc.text("VISUAL EVIDENCE & GRAD-CAM ACTIVATION MAP", 15, 75);

        // Draw image borders / backgrounds
        doc.setFillColor(243, 244, 246);
        doc.rect(15, 79, 85, 85, "F");
        doc.rect(110, 79, 85, 85, "F");

        // Draw Images
        doc.addImage(originalBase64, "JPEG", 15, 79, 85, 85);
        doc.addImage(gradcamBase64, "JPEG", 110, 79, 85, 85);

        // Labels under images
        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(colors.textGray[0], colors.textGray[1], colors.textGray[2]);
        doc.text("Original Leaf Input", 15, 167);
        doc.text("Grad-CAM Overlay Heatmap", 110, 167);

        // Divider line
        doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
        doc.line(15, 172, 195, 172);

        // --- Condition Profile ---
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(colors.textDark[0], colors.textDark[1], colors.textDark[2]);
        doc.text(`${lastPredictionData.displayLabel} Profile`, 15, 178);

        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(colors.textGray[0], colors.textGray[1], colors.textGray[2]);
        
        const splitDesc = doc.splitTextToSize(lastPredictionData.info.description, 180);
        doc.text(splitDesc, 15, 183);
        
        const descHeight = splitDesc.length * 4.2;

        // --- Recommended Actions ---
        const remedyHeaderY = 183 + descHeight + 5;
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(colors.textDark[0], colors.textDark[1], colors.textDark[2]);
        doc.text("Recommended Agricultural Actions", 15, remedyHeaderY);

        doc.setFont("Helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(colors.textGray[0], colors.textGray[1], colors.textGray[2]);

        let currentY = remedyHeaderY + 5;
        lastPredictionData.info.remedies.forEach(remedy => {
            // Render bullet
            doc.setFillColor(themeColor[0], themeColor[1], themeColor[2]);
            doc.circle(17.5, currentY - 1, 0.8, "F");
            
            const splitRemedy = doc.splitTextToSize(remedy, 173);
            doc.text(splitRemedy, 21, currentY);
            currentY += splitRemedy.length * 4.2 + 2;
        });

        // --- Footer Line & Text ---
        doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
        doc.line(15, 274, 195, 274);

        doc.setFont("Helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(colors.textLight[0], colors.textLight[1], colors.textLight[2]);
        const disclaimer = "Disclaimer: ArgoAI is an auxiliary AI diagnostic tool. Classifications should be verified by professional agronomists before making chemical or treatment decisions. ArgoAI Crop Analytics shall not be held liable for crop treatment outcomes.";
        const splitDisclaimer = doc.splitTextToSize(disclaimer, 180);
        doc.text(splitDisclaimer, 15, 278);

        // Save the PDF
        const filename = `ArgoAI_Report_${lastPredictionData.predictionName}_${new Date().toISOString().slice(0,10)}.pdf`;
        doc.save(filename);

    } catch (error) {
        console.error("Error generating PDF:", error);
        alert("Failed to generate PDF Report. Please check console logs.");
    } finally {
        // Restore button state
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}