document.addEventListener('DOMContentLoaded', function() {
    // Toggle para contraseña de login
    const togglePasswordLogin = document.getElementById('toggle-password-login');
    const passwordInputLogin = document.getElementById('password');
    const iconoPasswordLogin = document.getElementById('icono-password-login');
    const modo = localStorage.getItem('modo') || 'claro';
    if (iconoPasswordLogin) {
        iconoPasswordLogin.src = modo === 'oscuro' ? 'assets/ocultaroscuro.png' : 'assets/ocultarclaro.png';
    }
    if (togglePasswordLogin) {
        togglePasswordLogin.addEventListener('click', function(e) {
            e.preventDefault();
            const isPassword = passwordInputLogin.type === 'password';
            passwordInputLogin.type = isPassword ? 'text' : 'password';
        });
    }
    const iconoOcultar = document.getElementById('icono-ocultar');
    document.querySelector('form').addEventListener('submit', function(e) {
        e.preventDefault();
        document.getElementById('spinner-overlay').style.display = 'flex';
        setTimeout(function() {
            const username = document.getElementById('username').value;
            const password = document.getElementById('password').value;
            const userData = localStorage.getItem('user_' + username);
            document.getElementById('spinner-overlay').style.display = 'none';
            if (!userData) {
                alert('Usuario no encontrado.');
                return;
            }
            const user = JSON.parse(userData);
            if (user.password !== password) {
                alert('Contraseña incorrecta.');
                return;
            }
            // Guardar usuario logueado
            localStorage.setItem('currentUser', username);
            window.location.href = 'Pantallainicial.html';
        }, 2000);
    });

    const modal = document.getElementById('recuperacion-modal');
    const content = document.getElementById('recuperacion-content');
    let userToRecover = null;

    // Mostrar modal al hacer click en "¿Olvidaste tu clave?"
    document.querySelector('.forgot-link').addEventListener('click', function(e) {
        e.preventDefault();
        const username = document.getElementById('username').value.trim();
        if (!username) {
            alert('Por favor, ingresa tu usuario para recuperar la clave.');
            return;
        }
        const userData = localStorage.getItem('user_' + username);
        if (!userData) {
            alert('Usuario no encontrado.');
            return;
        }

        userToRecover = username;
        const user = JSON.parse(userData);

        content.innerHTML = `
            <h3>Recuperación de cuenta</h3>
            <p>Le hemos enviado un codigo de 6 digitos a su correo asociado, intoduzca el codigo para recuperar su contraseña (Esto es una simulacion ingrese cualquier numero de 6 digitos)</p>
            <input type="text" id="recovery-code" placeholder="Ingrese el código de 6 dígitos" maxlength="6" required>
            <button id="verify-recovery-code" class="login-btn">Aceptar</button>
            <button id="close-modal" class="cancelar-btn">Cancelar</button>
            <p id="mensaje-error"></p>
        `;
        modal.classList.add('activo');

        document.getElementById('verify-recovery-code').onclick = function() {
            const recoveryCode = document.getElementById('recovery-code').value.trim();
            const mensaje = document.getElementById('mensaje-error');

            if (!/^\d{6}$/.test(recoveryCode)) {
                mensaje.textContent = 'Debes ingresar un código de 6 dígitos.';
                mensaje.style.display = 'block';
                return;
            }

            content.innerHTML = `
                <h3>Recuperación de cuenta</h3>
                <p>Tu contraseña es:</p>
                <p><strong>${user.password}</strong></p>
                <button id="close-modal" class="cancelar-btn">Cerrar</button>
            `;
            document.getElementById('close-modal').onclick = function() {
                modal.classList.remove('activo');
            };
        };

        document.getElementById('close-modal').onclick = function() {
            modal.classList.remove('activo');
        };
    });

    // Cerrar modal si se hace click fuera del contenido
    modal.onclick = function(e) {
        if (e.target === modal) modal.classList.remove('activo');
    };
});


const usernameInput = document.getElementById('username') || document.querySelector('input[type="text"]');
const passwordInput = document.getElementById('password') || document.querySelector('input[type="password"]');
const loginForm = document.getElementById('login-form') || document.querySelector('form');


if (usernameInput) {
    usernameInput.addEventListener('keydown', function(event) {
        if (event.key === 'Enter') {
            event.preventDefault(); // Evitamos que intente enviar el formulario antes de tiempo
            if (passwordInput) {
                passwordInput.focus(); // Movemos el cursor al campo de contraseña
            }
        }
    });
}


if (passwordInput) {
    passwordInput.addEventListener('keydown', function(event) {
        if (event.key === 'Enter') {
            event.preventDefault(); 
            
            if (loginForm) {
                loginForm.requestSubmit ? loginForm.requestSubmit() : loginForm.submit(); 
            } else {
                var loginBtn = document.getElementById('login-btn') || document.querySelector('.btn-login');
                if (loginBtn) {
                    loginBtn.click(); 
                }
            }
        }
    });
}
