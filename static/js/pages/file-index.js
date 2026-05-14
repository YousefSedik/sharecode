// --- Global Variables ---
let userMode = null; // 'edit' or 'view'
let files = {}; // { "filename.ext": "content" }
let activeFile = null;
let users = new Set();
let automergeDocs = {}; // { "filename.ext": Automerge.Doc }
let isApplyingRemote = false;
let pendingWsMessages = [];
const supportsBinaryChanges = typeof Automerge !== "undefined" && typeof Automerge.encodeChange === "function";
const MAX_CHARS = 3000; // Maximum chars allowed
let lineLimitNotificationTimeout = null; // Timeout for hiding notification

// --- DOM Elements ---
const sidebar = document.getElementById("sidebar");
const sidebarToggle = document.getElementById("sidebar-toggle");
const fileListElement = document.getElementById("file-list");
const userListElement = document.getElementById("user-list");
const newFileNameInput = document.getElementById("new-file-name");
const createFileButton = document.getElementById("create-file");
const saveProjectButton = document.getElementById("save-project");
const activeFileNameElement = document.getElementById("file-name");
const activeFileTypeBadge = document.getElementById("file-type");
const activeFileIconElement = document.getElementById("file-icon");
const lineLimitNotificationElement = document.getElementById('line-limit-notification');
const codeTextArea = document.getElementById("code-editor");
const editorActions = document.querySelector('.editor-actions'); // Container for editor buttons
const createFileSection = document.querySelector('.create-file-section'); // Container for file creation


// --- WebSocket Setup ---
const domain = window.location.host;
const protocol = window.location.protocol;
const projectId = window.location.pathname.split("/")[2]; // Ensure this path is correct
const token = localStorage.getItem("token"); // Assuming token is stored in localStorage

if (!projectId) {
    console.error("Project ID not found in URL.");
    alert("Error: Could not determine the project ID from the URL.");
}
if (!token) {
    console.warn("Auth token not found in localStorage.");
    // Potentially redirect to login or show a message
}

const wsUrl = `${protocol === "https:" ? "wss://" : "ws://"}${domain}/api/ws/join-project/${projectId}?token=${token}`;
let webSocket;

try {
    webSocket = new WebSocket(wsUrl);
} catch (error) {
    console.error("WebSocket connection failed:", error);
    alert("Failed to establish connection with the server. Please check your network or try again later.");
}

// --- CodeMirror Initialization ---
const codeEditor = CodeMirror.fromTextArea(codeTextArea, {
    lineNumbers: true,
    mode: "javascript", // Default mode
    theme: "material-darker", // Use the new theme
    styleActiveLine: true,
    matchBrackets: true,
    autoCloseBrackets: true,
    indentUnit: 4,
    tabSize: 4,
    lineWrapping: true,
    // extraKeys: { // Example: Could add more shortcuts if needed
    //     "Ctrl-S": function(cm) { saveProjectButton.click(); }
    // }
});

// --- Functions ---

function bytesToBase64(bytes) {
    if (bytes instanceof ArrayBuffer) {
        bytes = new Uint8Array(bytes);
    }
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
}

function normalizeChangeBytes(change) {
    if (!change) {
        return null;
    }
    if (change instanceof Uint8Array) {
        return change;
    }
    if (change instanceof ArrayBuffer) {
        return new Uint8Array(change);
    }
    if (typeof Automerge !== "undefined" && typeof Automerge.encodeChange === "function") {
        return Automerge.encodeChange(change);
    }
    return null;
}

function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

function createDocWithContent(content) {
    let doc = Automerge.init();
    doc = Automerge.change(doc, d => {
        d.text = new Automerge.Text();
        if (content) {
            d.text.insertAt(0, ...content.split(""));
        }
    });
    return doc;
}

function getDocText(fileName) {
    const doc = automergeDocs[fileName];
    if (!doc || !doc.text) {
        return null;
    }
    return doc.text.toString();
}

function ensureDoc(fileName, contentFallback = "") {
    if (!automergeDocs[fileName]) {
        automergeDocs[fileName] = createDocWithContent(contentFallback);
    }
    return automergeDocs[fileName];
}

function createDocFromChanges(changes) {
    let doc = Automerge.init();
    const binaryChanges = [];
    const jsonChanges = [];

    (changes || []).forEach(change => {
        if (typeof change === "string") {
            if (supportsBinaryChanges) {
                binaryChanges.push(base64ToBytes(change));
            }
            return;
        }
        if (change instanceof Uint8Array || change instanceof ArrayBuffer) {
            if (supportsBinaryChanges) {
                binaryChanges.push(change instanceof Uint8Array ? change : new Uint8Array(change));
            }
            return;
        }
        if (typeof change === "object" && change !== null) {
            jsonChanges.push(change);
        }
    });

    if (supportsBinaryChanges && binaryChanges.length > 0) {
        doc = Automerge.applyChanges(doc, binaryChanges);
    }
    if (!supportsBinaryChanges && jsonChanges.length > 0) {
        doc = Automerge.applyChanges(doc, jsonChanges);
    }
    return doc;
}

function getDiffSummary(beforeText, afterText, contextSize = 20) {
    if (beforeText === afterText) {
        return { changed: false };
    }
    const minLength = Math.min(beforeText.length, afterText.length);
    let firstDiff = 0;
    while (firstDiff < minLength && beforeText[firstDiff] === afterText[firstDiff]) {
        firstDiff += 1;
    }
    const beforeStart = Math.max(0, firstDiff - contextSize);
    const beforeEnd = Math.min(beforeText.length, firstDiff + contextSize);
    const afterStart = Math.max(0, firstDiff - contextSize);
    const afterEnd = Math.min(afterText.length, firstDiff + contextSize);

    return {
        changed: true,
        firstDiff,
        beforeSnippet: beforeText.slice(beforeStart, beforeEnd),
        afterSnippet: afterText.slice(afterStart, afterEnd),
    };
}

function applyRemoteChanges(fileName, changes) {
    let doc = automergeDocs[fileName] || Automerge.init();
    const binaryChanges = [];
    const jsonChanges = [];

    changes.forEach(change => {
        if (typeof change === "string") {
            if (supportsBinaryChanges) {
                binaryChanges.push(base64ToBytes(change));
            }
            return;
        }
        if (change instanceof Uint8Array || change instanceof ArrayBuffer) {
            if (supportsBinaryChanges) {
                binaryChanges.push(change instanceof Uint8Array ? change : new Uint8Array(change));
            }
            return;
        }
        if (typeof change === "object" && change !== null) {
            jsonChanges.push(change);
        }
    });

    if (supportsBinaryChanges && binaryChanges.length > 0) {
        doc = Automerge.applyChanges(doc, binaryChanges);
    }
    if (!supportsBinaryChanges && jsonChanges.length > 0) {
        doc = Automerge.applyChanges(doc, jsonChanges);
    }
    automergeDocs[fileName] = doc;
    files[fileName] = getDocText(fileName) || "";
}

// Get CodeMirror mode based on file extension
function getFileMode(fileName) {
    if (!fileName) return "text/plain";
    const ext = fileName.split(".").pop().toLowerCase();
    switch (ext) {
        case "html": return "htmlmixed";
        case "css": return "css";
        case "js": return "javascript";
        case "json": return { name: "javascript", json: true };
        case "py": return "python";
        case "java": return "text/x-java";
        case "c": case "h": return "text/x-csrc";
        case "cpp": case "hpp": return "text/x-c++src";
        case "xml": return "xml";
        case "md": return "markdown";
        default: return "text/plain";
    }
}

// Get Font Awesome icon class based on file extension
function getFileIconClass(fileName) {
    if (!fileName) return 'fas fa-file'; // Default icon
    const ext = fileName.split('.').pop().toLowerCase();
    switch (ext) {
        case 'html': return 'fab fa-html5 text-orange-500';
        case 'css': return 'fab fa-css3-alt text-blue-500';
        case 'js': return 'fab fa-js-square text-yellow-400';
        case 'jsx': return 'fab fa-react text-blue-400'; // Example for React
        case 'py': return 'fab fa-python text-green-500';
        case 'java': return 'fab fa-java text-red-500';
        case 'json': return 'fas fa-database text-purple-400'; // Using database icon for JSON
        case 'md': return 'fab fa-markdown text-gray-300';
        case 'png': case 'jpg': case 'jpeg': case 'gif': return 'fas fa-image text-teal-400';
        case 'txt': return 'fas fa-file-alt text-gray-300';
        default: return 'fas fa-file-code text-gray-400'; // Generic code file
    }
}

// Update the file type badge and icon in the header
function updateEditorHeader(fileName) {
    activeFileNameElement.textContent = fileName || "Untitled";
    const ext = fileName ? fileName.split('.').pop().toUpperCase() : "";
    activeFileTypeBadge.textContent = ext;
    activeFileTypeBadge.style.display = ext ? 'inline-block' : 'none'; // Hide if no extension
    activeFileIconElement.innerHTML = `<i class="${getFileIconClass(fileName)}"></i>`;


}

// Load content into the editor
function loadFile(fileName) {
    if (!files.hasOwnProperty(fileName)) {
        console.warn(`Attempted to load non-existent file: ${fileName}`);
        return;
    }
    activeFile = fileName;
    updateEditorHeader(fileName); // Update header info

    const fileContent = getDocText(fileName) || files[fileName] || ""; // Ensure content is never undefined
    const currentCursor = codeEditor.getCursor(); // Save cursor position

    codeEditor.setValue(fileContent);
    codeEditor.setOption("mode", getFileMode(fileName));

    // Try to restore cursor, handle potential errors if position is invalid after content change
    try {
        codeEditor.setCursor(currentCursor);
    } catch (e) {
        console.warn("Could not restore cursor position.", e);
        codeEditor.setCursor({ line: 0, ch: 0 }); // Reset to start
    }

    codeEditor.refresh(); // Ensure editor display updates correctly
    highlightActiveFileInList(fileName);
}

// Highlight the active file in the sidebar list
function highlightActiveFileInList(fileName) {
    document.querySelectorAll('#file-list li[data-file-name]').forEach(li => {
        li.classList.remove('bg-purple-600', 'bg-opacity-40', 'text-white');
        li.classList.add('hover:bg-gray-700');
        if (li.dataset.fileName === fileName) {
            li.classList.add('bg-purple-600', 'bg-opacity-40', 'text-white');
            li.classList.remove('hover:bg-gray-700');
        }
    });
}


// Create a list item for the file list
function createFileListItem(fileName) {
    const li = document.createElement("li");
    li.dataset.fileName = fileName; // Store filename for easy access
    li.className = `p-2 rounded-md hover:bg-gray-700 cursor-pointer flex justify-between items-center text-sm transition-colors group`;

    const fileIconClass = getFileIconClass(fileName);

    // Content structure (Name + Actions)
    const contentDiv = document.createElement('div');
    contentDiv.className = 'flex items-center space-x-2 overflow-hidden'; // Prevent long names breaking layout
    contentDiv.innerHTML = `
                <i class="${fileIconClass} flex-shrink-0"></i>
                <span class="truncate" title="${fileName}">${fileName}</span>
            `;

    // Action buttons (only if user has edit rights)
    const actionsDiv = document.createElement('div');
    actionsDiv.className = `file-actions flex space-x-1 opacity-0 group-hover:opacity-100 transition-opacity ${userMode === 'view' ? 'hidden' : ''}`; // Hide actions in view mode & show on hover
    actionsDiv.innerHTML = `
                <button onclick="event.stopPropagation(); renameFile('${fileName}')" title="Rename File"
                        class="p-1 text-gray-400 hover:text-yellow-400 transition-colors rounded">
                    <i class="fas fa-edit fa-xs"></i>
                </button>
                <button onclick="event.stopPropagation(); deleteFile('${fileName}')" title="Delete File"
                        class="p-1 text-gray-400 hover:text-red-500 transition-colors rounded">
                    <i class="fas fa-trash fa-xs"></i>
                </button>
            `;

    li.appendChild(contentDiv);
    li.appendChild(actionsDiv);


    // Click listener for loading the file (only on the li itself, not buttons)
    li.addEventListener("click", (e) => {
        // Check if the click target is NOT a button inside the actions div
        if (!e.target.closest('.file-actions button')) {
            loadFile(fileName);
        }
    });


    return li;
}

// Update the file list in the UI
function updateFileListUI() {
    fileListElement.innerHTML = ""; // Clear existing list

    const fileNames = Object.keys(files).sort(); // Sort alphabetically

    if (fileNames.length === 0) {
        fileListElement.innerHTML = '<li class="text-gray-500 text-sm italic p-2">No files yet...</li>';
        if (activeFile) { // If the active file was deleted
            activeFile = null;
            codeEditor.setValue("");
            updateEditorHeader(null);
        }
        return;
    }


    fileNames.forEach(fileName => {
        const li = createFileListItem(fileName);
        fileListElement.appendChild(li);
    });

    // If no file is active OR the active file no longer exists, load the first file
    if ((!activeFile || !files.hasOwnProperty(activeFile)) && fileNames.length > 0) {
        loadFile(fileNames[0]);
    } else if (activeFile) {
        // Ensure the currently active file remains highlighted
        highlightActiveFileInList(activeFile);
    }
}

// Update the collaborator list in the UI
function updateUserListUI() {
    userListElement.innerHTML = ""; // Clear existing list
    if (users.size === 0) {
        userListElement.innerHTML = '<li class="text-gray-500 text-sm italic">No collaborators online.</li>';
        return;
    }

    Array.from(users).sort().forEach(username => { // Sort usernames
        const li = document.createElement("li");
        li.className = "flex items-center space-x-2 text-sm p-1";
        li.innerHTML = `
                    <span class="w-2 h-2 rounded-full bg-green-500 flex-shrink-0"></span>
                    <span class="truncate" title="${username}">${username}</span>
                `;
        userListElement.appendChild(li);
    });
}

// Show toast-like notifications
function showNotification(message, type = 'info') {
    const notification = document.createElement("div");
    let bgColor = 'bg-blue-600'; // Default info
    if (type === 'success') bgColor = 'bg-green-600';
    if (type === 'error') bgColor = 'bg-red-600';
    if (type === 'warning') bgColor = 'bg-yellow-500';


    notification.className = `fixed bottom-4 right-4 p-4 ${bgColor} text-white rounded-lg shadow-xl text-sm z-50 transition-opacity duration-300 ease-out`;
    notification.textContent = message;
    document.body.appendChild(notification);

    // Fade out and remove
    setTimeout(() => {
        notification.style.opacity = '0';
        setTimeout(() => {
            notification.remove();
        }, 300); // Wait for fade out transition
    }, 3000); // Display duration
}


// Send message via WebSocket safely
function sendWebSocketMessage(payload) {
    if (webSocket && webSocket.readyState === WebSocket.OPEN) {
        webSocket.send(JSON.stringify(payload));
    } else {
        pendingWsMessages.push(payload);
    }
}

function flushPendingWsMessages() {
    if (!webSocket || webSocket.readyState !== WebSocket.OPEN) {
        return;
    }
    if (pendingWsMessages.length === 0) {
        return;
    }
    pendingWsMessages.forEach(payload => {
        webSocket.send(JSON.stringify(payload));
    });
    pendingWsMessages = [];
}

// Handle incoming WebSocket messages
function handleWebSocketMessage(event) {
    try {
        const message = JSON.parse(event.data);

        switch (message.type) {
            case "init-files":
                files = {}; // Reset local files
                message.files.forEach(file => {
                    files[file.name] = file.content || "";
                });
                updateFileListUI();
                // Load first file automatically if needed (handled in updateFileListUI)
                break;

            case "crdt-init":
                (message.files || []).forEach(file => {
                    const fileName = file.file_name;
                    const changes = file.changes || [];
                    if (!fileName) {
                        return;
                    }
                    if (changes.length > 0) {
                        automergeDocs[fileName] = createDocFromChanges(changes);
                        files[fileName] = getDocText(fileName) || files[fileName] || "";
                        return;
                    }

                    if (!automergeDocs[fileName]) {
                        const seededDoc = createDocWithContent(files[fileName] || "");
                        automergeDocs[fileName] = seededDoc;
                        const seededChanges = Automerge.getAllChanges(seededDoc) || [];
                        if (seededChanges.length > 0) {
                            const encodedChanges = supportsBinaryChanges
                                ? seededChanges
                                    .map(normalizeChangeBytes)
                                    .filter(changeBytes => changeBytes && changeBytes.length > 0)
                                    .map(bytesToBase64)
                                : seededChanges;
                            sendWebSocketMessage({
                                type: "crdt-init",
                                files: [
                                    {
                                        file_name: fileName,
                                        changes: encodedChanges,
                                        changes_format: supportsBinaryChanges ? "binary" : "json",
                                    },
                                ],
                            });
                        }
                    }
                });
                updateFileListUI();
                if (activeFile) {
                    const latest = getDocText(activeFile);
                    if (latest !== null) {
                        isApplyingRemote = true;
                        codeEditor.setValue(latest);
                        isApplyingRemote = false;
                        updateEditorHeader(activeFile);
                    }
                }
                break;

            case "file-update":
                if (files.hasOwnProperty(message.file_name)) {
                    files[message.file_name] = message.content;
                    ensureDoc(message.file_name, message.content || "");
                    if (message.file_name === activeFile) {
                        // Only update editor if the change wasn't local & content differs
                        if (codeEditor.getValue() !== message.content) {
                            const cursor = codeEditor.getCursor(); // Preserve cursor
                            codeEditor.setValue(message.content);
                            try { codeEditor.setCursor(cursor); } catch (e) { /* ignore */ }
                            // Update line count display after remote update
                            updateEditorHeader(activeFile);
                        }
                    }
                } else {
                    console.warn("Received update for unknown file:", message.file_name);
                }
                break;

            case "crdt-change":
                if (message.file_name) {
                    const decodedChanges = message.changes || [];
                    const beforeText = getDocText(message.file_name) || "";
                    console.log("[crdt-change] incoming", {
                        file: message.file_name,
                        changeCount: decodedChanges.length,
                        beforeLength: beforeText.length,
                    });
                    applyRemoteChanges(message.file_name, decodedChanges);
                    const afterText = getDocText(message.file_name) || "";
                    console.log("[crdt-change] applied", {
                        file: message.file_name,
                        afterLength: afterText.length,
                        deltaLength: afterText.length - beforeText.length,
                        diff: getDiffSummary(beforeText, afterText),
                    });
                    if (message.file_name === activeFile) {
                        const latest = getDocText(activeFile);
                        if (latest !== null && codeEditor.getValue() !== latest) {
                            const cursor = codeEditor.getCursor();
                            isApplyingRemote = true;
                            codeEditor.setValue(latest);
                            isApplyingRemote = false;
                            try { codeEditor.setCursor(cursor); } catch (e) { /* ignore */ }
                            updateEditorHeader(activeFile);
                        }
                    }
                }
                break;

            case "file-create":
                if (!files.hasOwnProperty(message.file_name)) {
                    files[message.file_name] = "";
                    ensureDoc(message.file_name, "");
                    updateFileListUI();
                }
                break;

            case "file-delete":
                if (files.hasOwnProperty(message.file_name)) {
                    delete files[message.file_name];
                    delete automergeDocs[message.file_name];
                    updateFileListUI();
                }
                break;

            case "file-rename":
                if (files.hasOwnProperty(message.old_name) && !files.hasOwnProperty(message.new_name)) {
                    files[message.new_name] = files[message.old_name];
                    delete files[message.old_name];
                    if (automergeDocs[message.old_name]) {
                        automergeDocs[message.new_name] = automergeDocs[message.old_name];
                        delete automergeDocs[message.old_name];
                    }
                    if (activeFile === message.old_name) {
                        activeFile = message.new_name;
                    }
                    updateFileListUI();
                }
                break;

            case "user-joined":
                if (message.username) {
                    users.add(message.username);
                    updateUserListUI();
                    showNotification(`${message.username} joined.`, 'success');
                }
                break;

            case "user-left":
                if (message.username && users.has(message.username)) {
                    users.delete(message.username);
                    updateUserListUI();
                    showNotification(`${message.username} left.`, 'warning');
                }
                break;

            case "joined-users": // Initial list of users
                users = new Set(message.usernames || []);
                updateUserListUI();
                break;

            case "access": // Handle user permissions
                userMode = message.role; // Expecting 'edit' or 'view'
                configureUIAccess();
                updateFileListUI(); // Re-render file list to show/hide actions
                break;

            case "error": // General server-side errors
                console.error("Server error:", message.message);
                showNotification(`Error: ${message.message}`, "error");
                break;

            case "file-update-error":
                console.error("File update error:", message.error);
                showNotification(`File update failed: ${message.error}`, "error");
                break;

            default:
                console.warn("Unknown message type:", message.type);
        }
    } catch (error) {
        console.error("Failed to parse WebSocket message or handle event:", error);
    }
}

// Configure UI elements based on user access mode ('view' or 'edit')
function configureUIAccess() {
    const isViewMode = userMode === 'view';

    // Disable/Enable CodeMirror editor
    codeEditor.setOption("readOnly", isViewMode);

    // Show/Hide create file section
    if (createFileSection) {
        createFileSection.style.display = isViewMode ? 'none' : 'block';
    }

    // Show/Hide editor actions (like save button)
    if (editorActions) {
        editorActions.style.display = isViewMode ? 'none' : 'flex';
    }

    // File list item actions are handled during creation/update in createFileListItem/updateFileListUI
}


// --- Action Functions (triggered by user interaction) ---

function createFile() {
    const fileName = newFileNameInput.value.trim();
    if (!fileName) {
        showNotification("Please enter a file name.", "warning");
        return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) {
        showNotification("Invalid characters in file name. Use letters, numbers, dots, underscores, hyphens.", "warning");
        return;
    }
    if (files.hasOwnProperty(fileName)) {
        showNotification(`File "${fileName}" already exists.`, "error");
        return;
    }

    // Optimistically update UI
    files[fileName] = ""; // Add locally
    ensureDoc(fileName, "");
    updateFileListUI();
    loadFile(fileName); // Load the new empty file
    newFileNameInput.value = ""; // Clear input

    // Send message to server
    sendWebSocketMessage({
        type: "file-create",
        file_name: fileName,
    });
}

function renameFile(oldFileName) {
    if (userMode === 'view') return; // Prevent action in view mode

    const newFileName = prompt(`Enter new name for "${oldFileName}":`, oldFileName);

    if (!newFileName || newFileName === oldFileName || !newFileName.trim()) {
        return; // User cancelled or didn't change the name
    }

    const trimmedNewName = newFileName.trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(trimmedNewName)) {
        showNotification("Invalid characters in file name.", "warning");
        return;
    }
    if (files.hasOwnProperty(trimmedNewName)) {
        showNotification(`File "${trimmedNewName}" already exists.`, "error");
        return;
    }


    // Optimistically update UI
    files[trimmedNewName] = files[oldFileName];
    delete files[oldFileName];
    if (automergeDocs[oldFileName]) {
        automergeDocs[trimmedNewName] = automergeDocs[oldFileName];
        delete automergeDocs[oldFileName];
    }
    if (activeFile === oldFileName) {
        activeFile = trimmedNewName; // Update active file reference if it was renamed
    }
    updateFileListUI(); // This will re-render the list and update header if needed


    // Send message to server
    sendWebSocketMessage({
        type: "file-rename",
        old_name: oldFileName,
        new_name: trimmedNewName,
    });
}

function deleteFile(fileName) {
    if (userMode === 'view') return; // Prevent action in view mode

    if (confirm(`Are you sure you want to delete "${fileName}"? This cannot be undone.`)) {
        // Optimistically update UI
        const wasActive = activeFile === fileName;
        delete files[fileName];
        delete automergeDocs[fileName];
        updateFileListUI(); // Re-renders list, handles loading next file if needed

        // Send message to server
        sendWebSocketMessage({
            type: "file-delete",
            file_name: fileName,
        });
    }
}

function saveProject() {
    if (userMode === 'view') return;
    sendWebSocketMessage({ type: "save-project" });
    showNotification("Project save request sent.", 'info'); // Server should confirm actual save
}

// --- Event Listeners ---

// WebSocket Events
if (webSocket) {
    webSocket.onopen = () => {
        showNotification("Connected to project!", "success");
        // Connection is open, server should send initial state (files, users, access)
        flushPendingWsMessages();
    };
    webSocket.onclose = (event) => {
        showNotification("Connection lost. Please refresh.", "error");
        // Implement reconnection logic if desired
    };
    webSocket.onerror = (error) => {
        console.error("WebSocket error:", error);
        showNotification("WebSocket connection error.", "error");
    };
    webSocket.onmessage = handleWebSocketMessage;
}


// CodeMirror Events
codeEditor.on("change", (instance, changeObj) => {
    console.log("Editor change detected:", changeObj, instance);
    // Ignore changes triggered programmatically (setValue) or in view mode
    if (changeObj.origin === "setValue" || userMode === 'view' || isApplyingRemote) {
        return;
    }

    const content = instance.getValue();

    // Update line count display on change
    updateEditorHeader(activeFile);


    // Send CRDT change to server (debouncing could be added here for performance)
    if (activeFile) {
        const oldDoc = ensureDoc(activeFile, files[activeFile] || "");
        const start = codeEditor.indexFromPos(changeObj.from);
        const end = codeEditor.indexFromPos(changeObj.to);
        const insertText = changeObj.text.join("\n");
        const newDoc = Automerge.change(oldDoc, d => {
            if (!d.text) {
                d.text = new Automerge.Text();
            }
            if (end > start) {
                d.text.deleteAt(start, end - start);
            }
            if (insertText.length > 0) {
                d.text.insertAt(start, ...insertText.split(""));
            }
        });
        automergeDocs[activeFile] = newDoc;
        const changes = Automerge.getChanges(oldDoc, newDoc);
        console.log("Old content length:", oldDoc.text ? oldDoc.text.length : 0);
        console.log("New content length:", newDoc.text ? newDoc.text.length : 0);
        console.log("Generated CRDT changes:", changes);
        if (supportsBinaryChanges) {
            const encodedChanges = changes
                .map(normalizeChangeBytes)
                .filter(changeBytes => changeBytes && changeBytes.length > 0)
                .map(bytesToBase64);
            console.log("Encoded CRDT changes (base64):", encodedChanges);
            console.log("Encoded CRDT changes (base64) length:", encodedChanges.length);

            if (encodedChanges.length > 0) {
                sendWebSocketMessage({
                    type: "crdt-change",
                    file_name: activeFile,
                    changes: encodedChanges,
                    changes_format: "binary",
                });
            }
        } else if (changes.length > 0) {
            sendWebSocketMessage({
                type: "crdt-change",
                file_name: activeFile,
                changes: changes,
                changes_format: "json",
            });
        }

        if (files.hasOwnProperty(activeFile)) {
            files[activeFile] = content;
        }
    }
});



// DOM Event Listeners
sidebarToggle.addEventListener("click", () => {
    sidebar.classList.toggle("sidebar-hidden");
});

createFileButton.addEventListener("click", createFile);
saveProjectButton.addEventListener("click", saveProject);

// Allow creating file by pressing Enter in the input field
newFileNameInput.addEventListener("keypress", (event) => {
    if (event.key === "Enter") {
        event.preventDefault(); // Prevent form submission if it were in a form
        createFile();
    }
});

// Adjust editor size on window resize
window.addEventListener("resize", () => {
    codeEditor.refresh();
});

// --- Initial Setup ---
// updateFileListUI(); // Initial call, might be redundant if server sends init-files quickly
// updateUserListUI(); // Initial call
configureUIAccess(); // Set initial UI state based on default userMode (likely null/view until server confirms)
updateEditorHeader(null); // Set initial header state

