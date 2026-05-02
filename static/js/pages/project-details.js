document.addEventListener("DOMContentLoaded", function () {
    const usernameElement = document.getElementById("username");
    if (usernameElement && typeof get_username === "function") {
        usernameElement.textContent = get_username();
    }

    fetchProjectDetails();

    const menuToggle = document.getElementById("menuToggle");
    const links = document.querySelector(".links");
    const navbar = document.querySelector(".navbar");

    if (menuToggle) {
        menuToggle.addEventListener("click", function () {
            links.classList.toggle("active");
        });
    }

    document.addEventListener("click", function (event) {
        if (!event.target.closest(".navbar")) {
            links.classList.remove("active");
        }
    });

    if (navbar) {
        navbar.addEventListener("click", function (event) {
            event.stopPropagation();
        });
    }
});

// Format date for display
function formatDate(dateString) {
            if (!dateString) return "-";
            const date = new Date(dateString);
            return date.toLocaleString("en-US", {
                year: "numeric",
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit"
            });
    }

        // Get project ID from URL
function getProjectId() {
            const path = window.location.pathname;
            const projectId = path.split('/').pop();
            return projectId;
}

        // Fetch project details
    async function fetchProjectDetails() {
            const projectId = getProjectId();
            try {
                const response = await fetch(`/api/project/${projectId}`, {
                    method: "GET",
                    headers: {
                        "Authorization": `${localStorage.getItem("token")}`,
                    },
                });

                if (response.status === 401) {
                    localStorage.removeItem("token");
                    window.location.href = "/login";
                    return;
                }

                if (!response.ok) {
                    throw new Error("Failed to fetch project details");
                }

                const project = await response.json();

                // Update project info
                document.getElementById("projectName").textContent = project.name || "Untitled Project";
                document.getElementById("projectDescription").textContent = project.description || "No description provided";
                document.getElementById("createdAt").textContent = formatDate(project.created_at);
                document.getElementById("updatedAt").textContent = formatDate(project.updated_at);

                // Set access level with appropriate styling
                console.log(project.access_type);
                const accessLevel = document.getElementById("accessLevelBadge");
                if (project.access_type === "Read/Write") {
                    accessLevel.textContent = "Full Access";
                    accessLevel.className = "access-badge edit";
                } else if (project.access_type === "VIEW") {
                    accessLevel.textContent = "Read Only";
                    accessLevel.className = "access-badge read";
                } else {
                    accessLevel.textContent = "Owner";
                    accessLevel.className = "access-badge edit";
                }
                // Show/hide delete button based on permissions
                if (project.access_level !== "FULL_ACCESS") {
                    document.getElementById("deleteProject").style.display = "none";
                }

                // Populate access list
                const accessList = document.getElementById("accessList");
                accessList.innerHTML = ''; // Clear existing list

                if (project.access_list && project.access_list.length > 0) {
                    project.access_list.forEach(access => {
                        const accessType = access.type === "FULL_ACCESS" ? "edit" : "read";
                        const accessText = access.type === "FULL_ACCESS" ? "Full Access" : "Read Only";

                        const listItem = document.createElement("li");
                        listItem.className = "access-item";
                        listItem.innerHTML = `
                            <div class="access-user">
                                <div class="access-avatar">${access.username.charAt(0).toUpperCase()}</div>
                                <span>${access.username}</span>
                            </div>
                            <div class="access-info">
                                <span class="access-badge ${accessType}">${accessText}</span>
                                <button class="btn-remove-access" onclick="removeAccess('${access.id}')">×</button>
                            </div>
                        `;
                        accessList.appendChild(listItem);
                    });
                } else {
                    accessList.innerHTML = `
                        <div class="empty-state">
                            <div>👥</div>
                            <p>No users added yet</p>
                        </div>
                    `;
                }

                // Populate file list
                const fileList = document.getElementById("fileList");
                fileList.innerHTML = ''; // Clear existing list

                if (project.files && project.files.length > 0) {
                    project.files.forEach(file => {
                        const listItem = document.createElement("li");
                        listItem.className = "file-item";

                        // Determine file icon based on type/extension
                        let icon = "📄";
                        if (file.name.endsWith(".py")) icon = "🐍";
                        else if (file.name.endsWith(".js")) icon = "📜";
                        else if (file.name.endsWith(".html")) icon = "🌐";
                        else if (file.name.endsWith(".css")) icon = "🎨";
                        else if (file.name.endsWith(".md")) icon = "📝";

                        listItem.innerHTML = `
                            <div class="file-info">
                                <span class="file-icon">${icon}</span>
                                <div>
                                    <div class="file-name">${file.name}</div>
                                    <div class="file-meta">Modified: ${formatDate(file.updated_at)}</div>
                                </div>
                            </div>
                            <div class="file-actions">
                                <button class="btn-file-action" onclick="viewFile('${file.id}')">👁️</button>
                                <button class="btn-file-action" onclick="editFile('${file.id}')">✏️</button>
                                <button class="btn-file-action" onclick="deleteFile('${file.id}')">🗑️</button>
                            </div>
                        `;
                        fileList.appendChild(listItem);
                    });
                } else {
                    fileList.innerHTML = `
                        <div class="empty-state">
                            <div>📁</div>
                            <p>No files yet</p>
                        </div>
                    `;
                }

            } catch (error) {
                console.error("Error:", error);
                alert("Error loading project details");
            }
    }

        // Search for username
    function searchUsername() {
            const query = document.getElementById("usernameInput").value;
            const resultsContainer = document.getElementById("autocompleteResults");

            if (query.length >= 3) {
                fetch(`/api/search-username?q=${query}`)
                    .then(response => response.json())
                    .then(data => {
                        resultsContainer.innerHTML = '';
                        if (data && data.length > 0) {
                            data.forEach(user => {
                                const userItem = document.createElement("div");
                                userItem.classList.add("autocomplete-item");
                                userItem.textContent = user.username;
                                userItem.setAttribute("data-id", user.id);
                                userItem.onclick = function () {
                                    document.getElementById("usernameInput").value = user.username;
                                    document.getElementById("usernameInput").setAttribute("data-id", user.id);
                                    resultsContainer.style.display = 'none';
                                };
                                resultsContainer.appendChild(userItem);
                            });
                            resultsContainer.style.display = 'block';
                        } else {
                            resultsContainer.style.display = 'none';
                        }
                    })
                    .catch(err => console.error(err));
            } else {
                resultsContainer.style.display = 'none';
            }
    }

        // Add user to access list
    function addUserToAccessList() {
            const projectId = getProjectId();
            const username = document.getElementById("usernameInput").value;
            const userId = document.getElementById("usernameInput").getAttribute("data-id");
            const accessType = document.getElementById("accessType").value;

            if (!username || !userId || !accessType) {
                alert("Please select a valid username and access type");
                return;
            }

            // Check if user is project owner
            if (username === get_username()) {
                alert("You cannot add yourself to the access list");
                return;
            }

            fetch(`/api/project/${projectId}/access`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `${localStorage.getItem("token")}`,
                },
                body: JSON.stringify({
                    user_id: userId,
                    access_level: accessType
                }),
            })
                .then(response => {
                    if (!response.ok) {
                        throw new Error("Failed to add user");
                    }
                    document.getElementById("usernameInput").value = '';
                    fetchProjectDetails(); // Refresh the page data
                })
                .catch(error => {
                    console.error("Error:", error);
                    alert("Failed to add user to access list");
                });
    }

        // Remove access for a user
    function removeAccess(accessId) {
            const projectId = getProjectId();

            if (confirm("Are you sure you want to remove this user's access?")) {
                fetch(`/api/project/${projectId}/access/${accessId}`, {
                    method: "DELETE",
                    headers: {
                        "Authorization": `${localStorage.getItem("token")}`,
                    },
                })
                    .then(response => {
                        if (!response.ok) {
                            throw new Error("Failed to remove access");
                        }
                        fetchProjectDetails(); // Refresh the page data
                    })
                    .catch(error => {
                        console.error("Error:", error);
                        alert("Failed to remove user access");
                    });
            }
    }

        // Browse project
document.getElementById("browseProject").addEventListener("click", function () {
            const projectId = getProjectId();
            window.location.href = `/project/${projectId}/browse`;
});

        // Delete project
    function deleteProject() {
            const projectId = getProjectId();

            if (confirm("Are you sure you want to delete this project? This action cannot be undone.")) {
                fetch(`/api/project/${projectId}`, {
                    method: "DELETE",
                    headers: {
                        "Authorization": `${localStorage.getItem("token")}`,
                    },
                })
                    .then(response => {
                        if (!response.ok) {
                            throw new Error("Failed to delete project");
                        }
                        alert("Project deleted successfully!");
                        window.location.href = "/";
                    })
                    .catch(error => {
                        console.error("Error:", error);
                        alert("Failed to delete project");
                    });
            }
    }

        // File operations
function viewFile(fileId) {
            const projectId = getProjectId();
            window.location.href = `/project/${projectId}/file/${fileId}`;
}

function editFile(fileId) {
            const projectId = getProjectId();
            window.location.href = `/project/${projectId}/file/${fileId}/edit`;
}

    function deleteFile(fileId) {
            const projectId = getProjectId();

            if (confirm("Are you sure you want to delete this file? This action cannot be undone.")) {
                fetch(`/api/project/${projectId}/file/${fileId}`, {
                    method: "DELETE",
                    headers: {
                        "Authorization": `${localStorage.getItem("token")}`,
                    },
                })
                    .then(response => {
                        if (!response.ok) {
                            throw new Error("Failed to delete file");
                        }
                        fetchProjectDetails(); // Refresh the page data
                    })
                    .catch(error => {
                        console.error("Error:", error);
                        alert("Failed to delete file");
                    });
            }
}
