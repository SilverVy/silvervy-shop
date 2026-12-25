const authApi = (...args) => (window.SilverVyApiReady ||= import('./api-client.js').then(() => window.SilverVyApi))
    .then(client => client.request(...args));

function updateCartCounter() {
    const cart = JSON.parse(localStorage.getItem('cart')) || [];
    document.querySelectorAll('#cartCounter').forEach(el => {
        el.textContent = cart.length;
    });
}

document.addEventListener('DOMContentLoaded', function() {
    // Создание контейнера для ошибок
    const errorContainer = document.createElement('div');
    errorContainer.className = 'error-container';
    document.body.appendChild(errorContainer);

    // Функция показа ошибок
    const showError = (message, duration = 5000) => {
        const errorElement = document.createElement('div');
        errorElement.className = 'error-message';
        errorElement.textContent = message;

        errorContainer.appendChild(errorElement);

        setTimeout(() => {
            errorElement.style.opacity = '0';
            setTimeout(() => errorElement.remove(), 300);
        }, duration);
    };

    // Функция обновления интерфейса
    function updateUI() {
        updateCartCounter();

        const token = localStorage.getItem('token');
        const user = JSON.parse(localStorage.getItem('user'));

        if (token && user) {
            const measurementLimits = window.SilverVyFit.ranges;
            document.querySelector('.auth-section').innerHTML = `
                <div class="user-profile">
                    <h2>Добро пожаловать, ${user.name}!</h2>
                    <p>Email: ${user.email}</p>
                    <div class="tryon-profile">
                        <h3>Параметры для подбора размера</h3>
                        <p>Измените данные в любое время. Фото тела в профиле не сохраняется.</p>
                        <form id="bodyMeasurementsForm">
                            <label>Рост, см · необязательно<input name="heightCm" type="number" min="${measurementLimits.heightCm[0]}" max="${measurementLimits.heightCm[1]}" step="0.1"></label>
                            <label>Вес, кг · необязательно<input name="weightKg" type="number" min="${measurementLimits.weightKg[0]}" max="${measurementLimits.weightKg[1]}" step="0.1"></label>
                            <label>Обхват груди, см<input name="chestCm" type="number" min="${measurementLimits.chestCm[0]}" max="${measurementLimits.chestCm[1]}" step="0.1" required></label>
                            <label>Обхват талии, см<input name="waistCm" type="number" min="${measurementLimits.waistCm[0]}" max="${measurementLimits.waistCm[1]}" step="0.1" required></label>
                            <label>Обхват бёдер, см<input name="hipCm" type="number" min="${measurementLimits.hipCm[0]}" max="${measurementLimits.hipCm[1]}" step="0.1" required></label>
                            <label>Обхват бедра одной ноги, см · необязательно<input name="thighCm" type="number" min="${measurementLimits.thighCm[0]}" max="${measurementLimits.thighCm[1]}" step="0.1"></label>
                            <small>Измерьте самую широкую часть верхней части одной ноги, лента параллельна полу.</small>
                            <label>Длина ноги по внутреннему шву, см · необязательно<input name="inseamCm" type="number" min="${measurementLimits.inseamCm[0]}" max="${measurementLimits.inseamCm[1]}" step="0.1"></label>
                            <small>От паха до пола по внутренней стороне ноги. Для силуэта в лаборатории можно не указывать.</small>
                            <label>Ширина плеч, см · необязательно<input name="shoulderCm" type="number" min="${measurementLimits.shoulderCm[0]}" max="${measurementLimits.shoulderCm[1]}" step="0.1"></label>
                            <small>По спине между плечевыми точками, не по швам одежды.</small>
                            <label>Длина руки, см · необязательно<input name="armLengthCm" type="number" min="${measurementLimits.armLengthCm[0]}" max="${measurementLimits.armLengthCm[1]}" step="0.1"></label>
                            <small>От плечевой точки через слегка согнутый локоть до запястья. Здесь и в лаборатории используйте одну методику.</small>
                            <label>Длина кисти, см · необязательно<input name="handLengthCm" type="number" min="${measurementLimits.handLengthCm[0]}" max="${measurementLimits.handLengthCm[1]}" step="0.1"></label>
                            <small>От запястья до конца среднего пальца, а не только длина ладони.</small>
                            <label>Обхват верхней части руки, см · необязательно<input name="upperArmCm" type="number" min="${measurementLimits.upperArmCm[0]}" max="${measurementLimits.upperArmCm[1]}" step="0.1"></label>
                            <small>Измерьте самую широкую часть руки, не затягивая ленту.</small>
                            <button type="submit" class="cta-button">Сохранить параметры</button>
                            <span id="measurementsStatus" role="status"></span>
                        </form>
                    </div>
                    <button id="logoutButton" class="cta-button">Выйти</button>
                </div>
            `;

            const measurementsForm = document.getElementById('bodyMeasurementsForm');
            const authHeaders = { Authorization: `Bearer ${token}` };
            authApi('/api/auth/profile', { headers: authHeaders })
                .then(async response => {
                    const data = await response.json();
                    if (!response.ok) {
                        const status = document.getElementById('measurementsStatus');
                        if (status) status.textContent = data.message || 'Не удалось загрузить профиль';
                        return null;
                    }
                    return data;
                })
                .then(data => {
                    if (!data?.user?.bodyMeasurements) return;
                    for (const [key, value] of Object.entries(data.user.bodyMeasurements)) {
                        const input = measurementsForm.elements.namedItem(key);
                        if (input) input.value = value;
                    }
                })
                .catch(() => {
                    const status = document.getElementById('measurementsStatus');
                    if (status) status.textContent = 'Не удалось загрузить мерки профиля';
                });

            measurementsForm.addEventListener('submit', async event => {
                event.preventDefault();
                const status = document.getElementById('measurementsStatus');
                const bodyMeasurements = Object.fromEntries(
                    Array.from(measurementsForm.elements)
                        .filter(input => input.name)
                        .map(input => [input.name, input.value])
                );
                try {
                    const response = await authApi('/api/auth/profile', {
                        method: 'PUT',
                        headers: { ...authHeaders, 'Content-Type': 'application/json' },
                        body: JSON.stringify(bodyMeasurements)
                    });
                    const data = await response.json();
                    status.textContent = response.ok ? 'Параметры сохранены' : data.message;
                    status.className = response.ok ? 'success' : 'error';
                    if (response.ok) localStorage.setItem('silvervy-profile-revision', String(Date.now()));
                } catch {
                    status.textContent = 'Не удалось сохранить параметры';
                    status.className = 'error';
                }
            });

            document.getElementById('logoutButton')?.addEventListener('click', function() {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                localStorage.removeItem('cart');
                updateUI();
                showError('Вы успешно вышли из системы', 3000);
            });
        } else {
            document.querySelector('.auth-section').innerHTML = `
                <div class="auth-tabs">
                    <button class="tab active" data-tab="login">Вход</button>
                    <button class="tab" data-tab="register">Регистрация</button>
                </div>
                <form id="loginForm" class="auth-form active">
                    <input type="email" placeholder="Email" required>
                    <input type="password" placeholder="Пароль" required>
                    <button type="submit" class="cta-button">Войти</button>
                </form>
                <form id="registerForm" class="auth-form">
                    <input type="text" placeholder="Имя" required>
                    <input type="email" placeholder="Email" required>
                    <input type="password" placeholder="Пароль (минимум 6 символов)" minlength="6" required>
                    <button type="submit" class="cta-button">Зарегистрироваться</button>
                </form>
            `;

            // Инициализация табов
            document.querySelectorAll('.tab').forEach(tab => {
                tab.addEventListener('click', () => {
                    document.querySelectorAll('.tab, .auth-form').forEach(el => el.classList.remove('active'));
                    tab.classList.add('active');
                    document.getElementById(tab.dataset.tab + 'Form').classList.add('active');
                });
            });

            // Привязка обработчиков форм
            document.getElementById('registerForm').addEventListener('submit', handleRegister);
            document.getElementById('loginForm').addEventListener('submit', handleLogin);
        }
    }

    // Обработчик регистрации
    async function handleRegister(e) {
        e.preventDefault();
        const form = e.target;
        const formData = {
            name: form.querySelector('input[type="text"]').value,
            email: form.querySelector('input[type="email"]').value,
            password: form.querySelector('input[type="password"]').value
        };

        // Валидация
        if (!formData.name || !formData.email || !formData.password) {
            return showError('Все поля обязательны для заполнения');
        }

        if (formData.password.length < 6) {
            return showError('Пароль должен содержать минимум 6 символов');
        }

        try {
            const response = await authApi('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });

            const data = await response.json();

            if (!response.ok) {
                const errorMsg = data.message.includes('already exists')
                    ? 'Пользователь с таким email уже существует'
                    : 'Пользователь с таким email уже существует';
                return showError(errorMsg);
            }

            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            window.location.href = 'index.html';

        } catch (error) {
            showError('Ошибка соединения с сервером');
        }
    }

    // Обработчик входа
    async function handleLogin(e) {
        e.preventDefault();
        const form = e.target;
        const formData = {
            email: form.querySelector('input[type="email"]').value,
            password: form.querySelector('input[type="password"]').value
        };

        // Валидация
        if (!formData.email || !formData.password) {
            return showError('Все поля обязательны для заполнения');
        }

        try {
            const response = await authApi('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });

            const data = await response.json();

            if (!response.ok) {
                const errorMsg = response.status === 401
                    ? 'Неверный email или пароль'
                    : 'Неверный email или пароль';
                return showError(errorMsg);
            }

            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            window.location.href = 'index.html';

        } catch (error) {
            showError('Ошибка соединения с сервером');
        }
    }

    // Инициализация
    updateUI();
    window.addEventListener('silvervy:session-expired', event => { updateUI(); showError(event.detail.message); });
});