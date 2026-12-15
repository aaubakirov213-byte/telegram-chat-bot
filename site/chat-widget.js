/* Чат-виджет Vibe Fest AI: общается с тем же ИИ, что и Telegram-бот. */
(() => {
    "use strict";

    const API_BASE = window.location.protocol === "file:" ? "http://127.0.0.1:8080" : "";
    const SESSION_KEY = "vibefest_chat_session";
    const MESSAGES_KEY = "vibefest_chat_messages";
    const MAX_STORED = 40;
    const REQUEST_TIMEOUT = 90000;

    const WELCOME = "Привет! Я ИИ-помощник Vibe Fest 🎧 Спроси про лайнап, билеты или расписание — отвечу.";
    const CHIPS = [
        "Кто выступает?",
        "Сколько стоят билеты?",
        "Где и когда проходит?"
    ];
    const CHAT_ICON = `
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3 9.6 9.6 0 0 1-3.6-.7L4 21l1.9-4.6a8 8 0 0 1-1.4-4.6A8.4 8.4 0 0 1 13 3.5a8.4 8.4 0 0 1 8 8Z"
                stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
        </svg>`;

    let sessionId = readSessionId();
    let messages = readMessages();
    let busy = false;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "vf-chat-button";
    button.setAttribute("aria-label", "Открыть чат Vibe Fest AI");
    button.setAttribute("aria-expanded", "false");
    // Иконки не пересоздаются: иначе обработчик клика «снаружи» теряет цель клика.
    button.innerHTML = `<span class="vf-chat-icon">${CHAT_ICON}</span>`
        + '<span class="vf-chat-icon-close" aria-hidden="true">&times;</span>';

    const panel = document.createElement("section");
    panel.className = "vf-chat-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Чат с ИИ-помощником Vibe Fest");
    panel.setAttribute("aria-hidden", "true");
    panel.innerHTML = `
        <header class="vf-chat-header">
            <div class="vf-chat-avatar">VF</div>
            <div>
                <div class="vf-chat-title">VIBE FEST AI</div>
                <div class="vf-chat-sub"><span class="vf-chat-dot"></span>ИИ-помощник онлайн</div>
            </div>
            <button class="vf-chat-reset" type="button" aria-label="Начать новый диалог" title="Новый диалог">&#8635;</button>
        </header>
        <div class="vf-chat-messages" aria-live="polite"></div>
        <div class="vf-chat-chips"></div>
        <form class="vf-chat-form">
            <div class="vf-chat-input-row">
                <label class="vf-sr-only" for="vf-chat-input">Сообщение для ИИ-помощника</label>
                <textarea id="vf-chat-input" class="vf-chat-input" rows="1"
                    placeholder="Спроси про фестиваль..." maxlength="2000"></textarea>
                <button class="vf-chat-send" type="submit" aria-label="Отправить сообщение">&#8593;</button>
            </div>
            <div class="vf-chat-note">Отвечает ИИ · может ошибаться</div>
        </form>`;

    document.body.append(button, panel);

    const messagesEl = panel.querySelector(".vf-chat-messages");
    const chipsEl = panel.querySelector(".vf-chat-chips");
    const form = panel.querySelector(".vf-chat-form");
    const input = panel.querySelector(".vf-chat-input");
    const sendButton = panel.querySelector(".vf-chat-send");
    const resetButton = panel.querySelector(".vf-chat-reset");

    function createId() {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
            return window.crypto.randomUUID();
        }
        return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    }

    function readSessionId() {
        try {
            const stored = localStorage.getItem(SESSION_KEY);
            if (stored) {
                return stored;
            }
            const fresh = createId();
            localStorage.setItem(SESSION_KEY, fresh);
            return fresh;
        } catch (error) {
            return createId();
        }
    }

    function readMessages() {
        try {
            const stored = JSON.parse(localStorage.getItem(MESSAGES_KEY) || "[]");
            if (!Array.isArray(stored)) {
                return [];
            }
            return stored.filter((item) => (
                item && (item.role === "user" || item.role === "bot")
                && typeof item.text === "string"
            )).slice(-MAX_STORED);
        } catch (error) {
            return [];
        }
    }

    function saveMessages() {
        try {
            localStorage.setItem(MESSAGES_KEY, JSON.stringify(messages.slice(-MAX_STORED)));
        } catch (error) {
            /* Приватный режим может запрещать localStorage — чат продолжит работать. */
        }
    }

    function scrollToBottom() {
        messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function renderMessage(role, text, isError = false) {
        const row = document.createElement("div");
        row.className = `vf-chat-row ${role}${isError ? " error" : ""}`;

        if (role === "bot") {
            const avatar = document.createElement("div");
            avatar.className = "vf-chat-avatar-sm";
            avatar.textContent = "VF";
            row.append(avatar);
        }

        const bubble = document.createElement("div");
        bubble.className = "vf-chat-bubble";
        bubble.textContent = text;
        row.append(bubble);

        messagesEl.append(row);
        scrollToBottom();
        return row;
    }

    function addMessage(role, text) {
        messages.push({ role, text });
        messages = messages.slice(-MAX_STORED);
        saveMessages();
        renderMessage(role, text);
        updateChips();
    }

    function showTyping() {
        const row = document.createElement("div");
        row.className = "vf-chat-row bot";
        row.innerHTML = `
            <div class="vf-chat-avatar-sm">VF</div>
            <div class="vf-chat-bubble vf-chat-typing-bubble" aria-label="ИИ печатает">
                <i></i><i></i><i></i>
            </div>`;
        messagesEl.append(row);
        scrollToBottom();
        return row;
    }

    function updateChips() {
        const hasUserMessage = messages.some((item) => item.role === "user");
        chipsEl.hidden = hasUserMessage;
    }

    function buildChips() {
        CHIPS.forEach((text) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "vf-chat-chip";
            chip.textContent = text;
            chip.addEventListener("click", () => sendMessage(text));
            chipsEl.append(chip);
        });
    }

    function setBusy(value) {
        busy = value;
        sendButton.disabled = value;
        sendButton.textContent = value ? "…" : "↑";
    }

    function autoGrow() {
        input.style.height = "auto";
        input.style.height = `${Math.min(input.scrollHeight, 90)}px`;
    }

    async function sendMessage(rawText) {
        const text = String(rawText).trim();
        if (!text || busy) {
            return;
        }

        addMessage("user", text);
        input.value = "";
        autoGrow();
        setBusy(true);
        const typingRow = showTyping();

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

        try {
            const response = await fetch(`${API_BASE}/api/chat`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ session_id: sessionId, message: text }),
                signal: controller.signal
            });

            let data = {};
            try {
                data = await response.json();
            } catch (error) {
                data = {};
            }

            if (!response.ok) {
                throw new Error(data.error || `Ошибка сервера (${response.status})`);
            }
            if (!data.reply) {
                throw new Error("ИИ не прислал ответ");
            }

            addMessage("bot", data.reply);
        } catch (error) {
            let textError = "Не удалось получить ответ. Попробуй ещё раз.";

            if (error.name === "AbortError") {
                textError = "Ответ занял слишком долго. Попробуй ещё раз через минуту.";
            } else if (error instanceof TypeError) {
                textError = "Не удалось связаться с сервером. Убедись, что bot.py запущен.";
            } else if (error.message) {
                textError = error.message;
            }

            renderMessage("bot", textError, true);
        } finally {
            clearTimeout(timer);
            typingRow.remove();
            setBusy(false);
            input.focus();
        }
    }

    function resetConversation() {
        if (busy) {
            return;
        }
        messages = [];
        sessionId = createId();
        try {
            localStorage.setItem(SESSION_KEY, sessionId);
        } catch (error) {
            /* ignore */
        }
        saveMessages();
        messagesEl.innerHTML = "";
        addMessage("bot", WELCOME);
        input.value = "";
        autoGrow();
        input.focus();
    }

    function setOpen(open) {
        panel.classList.toggle("open", open);
        panel.setAttribute("aria-hidden", String(!open));
        button.setAttribute("aria-expanded", String(open));
        button.setAttribute("aria-label", open ? "Закрыть чат Vibe Fest AI" : "Открыть чат Vibe Fest AI");
        button.classList.toggle("open", open);
        if (open) {
            scrollToBottom();
            setTimeout(() => input.focus(), 60);
        }
    }

    button.addEventListener("click", () => {
        setOpen(!panel.classList.contains("open"));
    });

    resetButton.addEventListener("click", resetConversation);

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        sendMessage(input.value);
    });

    input.addEventListener("input", autoGrow);
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            sendMessage(input.value);
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && panel.classList.contains("open")) {
            setOpen(false);
        }
    });

    document.addEventListener("click", (event) => {
        if (!panel.classList.contains("open")) {
            return;
        }
        const path = typeof event.composedPath === "function" ? event.composedPath() : [];
        if (path.includes(button) || path.includes(panel)) {
            return;
        }
        if (!panel.contains(event.target) && !button.contains(event.target)) {
            setOpen(false);
        }
    });

    buildChips();

    if (!messages.length) {
        messages.push({ role: "bot", text: WELCOME });
        saveMessages();
    }

    messages.forEach((item) => renderMessage(item.role, item.text));
    updateChips();
    autoGrow();
})();
