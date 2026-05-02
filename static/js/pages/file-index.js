        // --- Global Variables ---
        let userMode = null; // 'edit' or 'view'
        let files = {}; // { "filename.ext": "content" }
        let activeFile = null;
        let users = new Set();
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
        const lineCountDisplay = document.getElementById('line-count-display');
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

            // Update line count display
            const lineCount = codeEditor.lineCount();
            lineCountDisplay.textContent = `Lines: ${lineCount} / ${MAX_CHARS}`;

        }

        // Load content into the editor
        function loadFile(fileName) {
            if (!files.hasOwnProperty(fileName)) {
                console.warn(`Attempted to load non-existent file: ${fileName}`);
                return;
            }
            activeFile = fileName;
            updateEditorHeader(fileName); // Update header info

            const fileContent = files[fileName] || ""; // Ensure content is never undefined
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
                console.error("WebSocket is not open. Cannot send message:", payload);
                // Optionally queue the message or show an error
                showNotification("Connection error. Cannot send data.", "error");
            }
        }

        // Handle incoming WebSocket messages
        function handleWebSocketMessage(event) {
            try {
                const message = JSON.parse(event.data);

                switch (message.type) {
                    case "init-files":
                        files = {}; // Reset local files
                        message.files.forEach(file => {
                            files[file.name] = file.content || ""; // Ensure content is string
                        });
                        updateFileListUI();
                        // Load first file automatically if needed (handled in updateFileListUI)
                        break;

                    case "file-update":
                        if (files.hasOwnProperty(message.file_name)) {
                            files[message.file_name] = message.content;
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

                    case "file-create":
                        if (!files.hasOwnProperty(message.file_name)) {
                            files[message.file_name] = ""; // Add new file with empty content
                            updateFileListUI();
                            // Optional: Show notification that a file was created by someone else
                            // showNotification(`${message.username || 'Someone'} created ${message.file_name}`, 'info');
                        }
                        break;

                    case "file-delete":
                        if (files.hasOwnProperty(message.file_name)) {
                            delete files[message.file_name];
                            updateFileListUI();
                            // If the deleted file was active, UI update handles clearing editor
                        }
                        break;

                    case "file-rename":
                        if (files.hasOwnProperty(message.old_name) && !files.hasOwnProperty(message.new_name)) {
                            files[message.new_name] = files[message.old_name];
                            delete files[message.old_name];
                            if (activeFile === message.old_name) {
                                activeFile = message.new_name; // Update active file reference
                            }
                            updateFileListUI();
                            // Update editor header if the renamed file was active (handled by loadFile or highlightActiveFileInList via updateFileListUI)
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
            // Ignore changes triggered programmatically (setValue) or in view mode
            if (changeObj.origin === "setValue" || userMode === 'view') {
                return;
            }

            const content = instance.getValue();
            // Update local state immediately for responsiveness
            if (activeFile && files.hasOwnProperty(activeFile)) {
                files[activeFile] = content;
            }

            // Update line count display on change
            updateEditorHeader(activeFile);


            // Send update to server (debouncing could be added here for performance)
            if (activeFile) {
                sendWebSocketMessage({
                    type: "file-update",
                    file_name: activeFile,
                    content: content,
                    // timestamp: Date.now() // Optional: for potential conflict resolution
                });
            }
        });


        // *** LINE LIMIT IMPLEMENTATION ***
        codeEditor.on("beforeChange", (instance, changeObj) => {
            // Allow programmatic changes and changes in view mode (though editing shouldn't happen there anyway)
            if (changeObj.origin === "setValue" || userMode === 'view') {
                return;
            }

            const currentLineCount = instance.lineCount();
            // Calculate the number of lines being added by the new text.
            // changeObj.text is an array of strings, each representing a line.
            const addedLineCount = changeObj.text.length;
            // Calculate the number of lines being removed by the replacement.
            const removedLineCount = changeObj.to.line - changeObj.from.line + 1;

            // Calculate the final number of lines after the change.
            const finalLineCount = currentLineCount - removedLineCount + addedLineCount;


            if (finalLineCount > MAX_CHARS) {
                changeObj.cancel(); // Prevent the change

                // Notify the user
                const message = `Action prevented: Cannot exceed ${MAX_CHARS} characters.`;

                // Option 1: Use Alert (Simple)
                alert(message);

                // Option 2: Use custom notification element (Less intrusive)
                /*
                if (lineLimitNotificationElement) {
                    lineLimitNotificationElement.textContent = message;
                    lineLimitNotificationElement.style.display = 'block';
                    lineLimitNotificationElement.style.opacity = '1';

                    clearTimeout(lineLimitNotificationTimeout); // Clear previous timeout if any
                    lineLimitNotificationTimeout = setTimeout(() => {
                       if (lineLimitNotificationElement) {
                           lineLimitNotificationElement.style.opacity = '0';
                            // Wait for fade out before hiding completely
                            setTimeout(() => { lineLimitNotificationElement.style.display = 'none'; }, 300);
                        }
                    }, 3000); // Hide after 3 seconds
                } else {
                    alert(message); // Fallback to alert if element not found
                }
                */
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

