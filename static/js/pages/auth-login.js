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

    async function login(event) {
      event.preventDefault();

      const loginBtn = document.getElementById('loginBtn');
      const errorMessage = document.getElementById('errorMessage');
      const loginCard = document.querySelector('.login-card');

      // Clear previous errors
      errorMessage.style.display = 'none';
      errorMessage.textContent = '';

      // Show loading state
      loginBtn.classList.add('btn-loading');

      try {
        const username = document.getElementById("username").value;
        const password = document.getElementById("password").value;

        const formData = new FormData();
        formData.append("username", username);
        formData.append("password", password);

        const response = await fetch("/api/token", {
          method: "POST",
          body: formData
        });

        if (response.ok) {
          const data = await response.json();
          localStorage.setItem("token", `${data.token_type} ${data.access_token}`);

          // Smooth redirect after a brief delay
          setTimeout(() => {
            window.location.href = "/";
          }, 300);

        } else {
          const errorData = await response.json();
          const message = errorData.detail || "Login failed. Please check your credentials.";

          // Show error
          errorMessage.textContent = message;
          errorMessage.style.display = 'block';
          loginCard.classList.add('shake');
          setTimeout(() => loginCard.classList.remove('shake'), 400);
        }
      } catch (error) {
        errorMessage.textContent = "An error occurred. Please try again.";
        errorMessage.style.display = 'block';
        loginCard.classList.add('shake');
        setTimeout(() => loginCard.classList.remove('shake'), 400);
      } finally {
        loginBtn.classList.remove('btn-loading');
      }
    }
