document.addEventListener("DOMContentLoaded", function () {
    const usernameElement = document.getElementById("username");
    if (usernameElement && typeof get_username === "function") {
        usernameElement.textContent = get_username();
    }

    fetchProjects();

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

// Mock data for projects
async function fetchProjects() {
            try {
                const response = await fetch("/api/project", {
                    method: "GET",
                    headers: {
                        "Authorization": `${localStorage.getItem("token")}`,
                    },
                });
                if (response.status === 401) {
                    localStorage.removeItem("token");
                    window.location.href = "/login";
                }
                else if (!response.ok) {
                    throw new Error("Failed to fetch project details");
                }
                else {
                    const projects = await response.json();
                    const projectGrid = document.getElementById("projectGrid");
                    const emptyState = document.getElementById("empty-state");

                    // Show empty state if no projects
                    if (projects.length === 0) {
                        emptyState.style.display = "block";
                        return;
                    }

                    // Hide empty state if there are projects
                    emptyState.style.display = "none";

                    projects.forEach((project, index) => {
                        // Add a slight delay for each card for staggered animation
                        setTimeout(() => {
                            const div = document.createElement("div");
                            div.className = "project-card";
                            div.style.animationDelay = `${index * 0.1}s`;
                            div.innerHTML = `
                                <div class="project-header">
                                    <h3>${project.name}</h3>
                                </div>
                                <div class="project-body">
                                    <div class="project-meta">
                                        <div class="meta-item">
                                            <strong>Created:</strong> ${formatDate(project.created_at)}
                                        </div>
                                        <div class="meta-item">
                                            <strong>Last Updated:</strong> ${formatDate(project.updated_at)}
                                        </div>
                                        <div class="meta-item">
                                            <strong>Access Level:</strong> <span class="access-type ${project.type === 'VIEW' ? 'view' : 'edit'}">${project.type === 'VIEW' ? 'View Only' : 'Full Access'}</span>
                                        </div>
                                    </div>
                                </div>
                                <div class="project-footer">
                                    <button class="btn-view" onclick="viewProject('${project.id}')">Open Project</button>
                                </div>
                            `;
                            projectGrid.appendChild(div);
                        }, index * 100);
                    });
                }
            } catch (error) {
                console.error("Error:", error);
                document.getElementById("empty-state").style.display = "block";
            }
    }

        // Format date for display
    function formatDate(dateString) {
            const date = new Date(dateString);
            return date.toLocaleString("en-US", {
                year: "numeric",
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit"
            });
    }

        // Function to handle "View" button click
function viewProject(projectId) {
            window.location.href = `/project/${projectId}`;
}

    let access_list = []; // Array to store users and their access

        // Event listener for username search
        document.getElementById("accessUsername").addEventListener("input", function () {
            const query = this.value;

            if (query.length >= 3) {
                fetch(`/api/search-username?q=${query}`)
                    .then(response => response.json())
                    .then(data => {
                        const resultsContainer = document.getElementById("usernameResults");
                        resultsContainer.innerHTML = '';
                        if (data && data.length > 0) {
                            data.forEach(user => {
                                const userItem = document.createElement("div");
                                userItem.classList.add("search-item");
                                userItem.textContent = user.username;
                                userItem.setAttribute("user_id", user.id);
                                userItem.onclick = function () {
                                    document.getElementById("accessUsername").value = user.username;
                                    document.getElementById("accessUsername").setAttribute("user_id", user.id);
                                    resultsContainer.style.display = 'none'; // Hide results after selecting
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
                document.getElementById("usernameResults").style.display = 'none';
            }
        });

        // Add user to the access list
    document.getElementById("addUserButton").addEventListener("click", function () {
            const username = document.getElementById("accessUsername").value;
            const user_id = document.getElementById("accessUsername").getAttribute("user_id");
            let accessMode = document.getElementById("accessMode").value;

            // ensure that the user is not in the accessList
            const current_user_name = get_username();
            if (current_user_name === username) {
                alert("You cannot add yourself to the access list");
                return;
            }

            for (let i = 0; i < access_list.length; i++) {
                if (access_list[i].username === username) {
                    alert("User already added to the access list");
                    return;
                }
            }

            if (accessMode === "view") {
                accessMode = "VIEW";
            }
            else {
                accessMode = "FULL_ACCESS";
            }

            // Check if username is already added
            if (!username || !accessMode) {
                alert("Please select a valid username and access mode.");
                return;
            }

            // Add user to the selected users array
            access_list.push({ username, user_id, access_level: accessMode });

            // Update the access list UI
            updateAccessList();
            document.getElementById("accessUsername").value = ''; // Clear username input
        });

        // Update the access list display
        function updateAccessList() {
            const accessList = document.getElementById("accessList");
            accessList.innerHTML = ''; // Clear existing list

            if (access_list.length === 0) {
                accessList.innerHTML = '<div style="padding: 1rem; text-align: center; color: var(--text-muted);">No users added yet</div>';
                return;
            }

            access_list.forEach((user, index) => {
                const listItem = document.createElement("div");
                listItem.classList.add("access-item");
                listItem.setAttribute("user_id", user.user_id);

                const accessType = user.access_level === 'VIEW' ? 'view' : 'edit';
                const accessText = user.access_level === 'VIEW' ? 'View Only' : 'View/Edit';

                listItem.innerHTML = `
                    <span>${user.username}</span>
                    <div style="display: flex; align-items: center; gap: 0.5rem;">
                        <span class="access-type ${accessType}">${accessText}</span>
                        <button type="button" class="btn-remove" onclick="removeUser(${index})">×</button>
                    </div>
                `;

                accessList.appendChild(listItem);
            });
        }

        // Remove user from access list
        window.removeUser = function (index) {
            access_list.splice(index, 1);
            updateAccessList();
        };

        // Handle form submission
        document.getElementById("projectForm").addEventListener("submit", async function (e) {
            e.preventDefault();

            const projectName = document.getElementById("projectName").value;
            const projectDescription = document.getElementById("projectDescription").value;

            try {
                const response = await fetch("/api/project", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `${localStorage.getItem("token")}`,
                    },
                    body: JSON.stringify({
                        name: projectName,
                        description: projectDescription,
                        access_list: access_list,
                    }),
                });

                if (response.ok) {
                    alert("Project created successfully!");
                    $('#createProjectModal').modal('hide'); // Hide the modal
                    window.location.reload();
                } else {
                    alert("Failed to create project. Please try again.");
                }
            } catch (err) {
                console.error(err);
                alert("An error occurred while creating the project.");
            }
        });

        // Initialize page
