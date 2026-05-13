        function setupPasswordToggles() {
            const toggles = document.querySelectorAll('.password-toggle');

            toggles.forEach((toggle) => {
                toggle.addEventListener('click', () => {
                    const targetId = toggle.getAttribute('data-target');
                    const input = document.getElementById(targetId);

                    if (!input) {
                        return;
                    }

                    const isHidden = input.type === 'password';
                    const srText = toggle.querySelector('.sr-only');

                    input.type = isHidden ? 'text' : 'password';
                    toggle.classList.toggle('is-visible', isHidden);
                    toggle.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');

                    if (srText) {
                        srText.textContent = isHidden ? 'Hide password' : 'Show password';
                    }
                });
            });
        }

        document.addEventListener('DOMContentLoaded', setupPasswordToggles);

        async function signup(event) {
            event.preventDefault();

            const signupBtn = document.getElementById('signupBtn');
            const errorMessage = document.getElementById('errorMessage');
            const signupCard = document.querySelector('.signup-card');

            // Clear previous errors
            errorMessage.style.display = 'none';
            errorMessage.textContent = '';

            // Show loading state
            signupBtn.classList.add('btn-loading');

            try {
                const username = document.getElementById("username").value;
                const password1 = document.getElementById("password1").value;
                const password2 = document.getElementById("password2").value;
                const first_name = document.getElementById("first_name").value;
                const last_name = document.getElementById("last_name").value;

                const response = await fetch("/api/register", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        username: username,
                        password1: password1,
                        password2: password2,
                        first_name: first_name,
                        last_name: last_name
                    }),
                });

                if (response.ok) {
                    // Show success message and redirect
                    setTimeout(() => {
                        window.location.href = "/login";
                    }, 300);

                } else {
                    if (response.status == 400) {
                        const errorData = await response.json();
                        const messages = errorData.detail || ["Signup failed."];

                        // Show errors
                        errorMessage.innerHTML = messages.map(msg => `<div>${msg}</div>`).join('');
                        errorMessage.style.display = 'block';
                        signupCard.classList.add('shake');
                        setTimeout(() => signupCard.classList.remove('shake'), 400);
                    } else {
                        errorMessage.textContent = "An error occurred. Please try again.";
                        errorMessage.style.display = 'block';
                        signupCard.classList.add('shake');
                        setTimeout(() => signupCard.classList.remove('shake'), 400);
                    }
                }
            } catch (error) {
                errorMessage.textContent = "An error occurred. Please try again later.";
                errorMessage.style.display = 'block';
                signupCard.classList.add('shake');
                setTimeout(() => signupCard.classList.remove('shake'), 400);
            } finally {
                signupBtn.classList.remove('btn-loading');
            }
        }
