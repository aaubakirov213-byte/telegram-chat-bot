"""Простой Telegram-бот для общения.

Запуск:
    python bot.py

Токен берётся из переменной окружения BOT_TOKEN
или из файла .env рядом с этим файлом.
"""

import asyncio
import json
import logging
import os
import random
import re
import secrets
from collections import defaultdict
from datetime import datetime

import aiohttp
import aiohttp.web
from aiogram import Bot, Dispatcher, F, types
from aiogram.filters import Command, CommandStart
from aiogram.types import BotCommand, KeyboardButton, ReplyKeyboardMarkup

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

MAIN_KEYBOARD = ReplyKeyboardMarkup(
    keyboard=[
        [KeyboardButton(text="👋 Привет"), KeyboardButton(text="😊 Как дела?")],
        [KeyboardButton(text="🎲 Шутка"), KeyboardButton(text="💡 Факт")],
        [KeyboardButton(text="ℹ️ Помощь")],
    ],
    resize_keyboard=True,
    input_field_placeholder="Напиши что-нибудь...",
)

HELP_TEXT = (
    "Я простой бот для общения. Вот что я умею:\n\n"
    "👋 Поздороваться\n"
    "😊 Рассказать, как у меня дела\n"
    "🎲 Пошутить\n"
    "💡 Рассказать интересный факт\n"
    "🕒 Подсказать время и дату\n"
    "💬 Просто поболтать на любую тему\n\n"
    "Просто пиши мне сообщение — я отвечу. Кнопки ниже тоже работают 🙂"
)

GREETINGS = (
    "Привет! Как настроение? 🙂",
    "Привет-привет! Рад тебя видеть 👋",
    "Здравствуй! О чём поговорим?",
    "Привет! Я как раз скучал 🙂",
)

HOW_ARE_YOU = (
    "У меня всё отлично — я же бот, у меня не бывает плохих дней 😄 А у тебя как?",
    "Супер! Процессор не греется, настроение отличное. А у тебя как дела?",
    "Всё хорошо! Спасибо, что спросил 🙂 Расскажи, как ты?",
)

JOKES = (
    "— Доктор, у меня плохая память.\n"
    "— И давно это у вас?\n"
    "— Что именно?",
    "— Ты где был?\n"
    "— В магазине.\n"
    "— Купил что-нибудь?\n"
    "— Нет, просто посмотрел и ушёл.\n"
    "— Вот за это я тебя и люблю.",
    "— Почему ты опоздал?\n"
    "— Проснулся раньше, но потом передумал.",
    "— Кем ты хочешь стать, когда вырастешь?\n"
    "— Отдохнувшим человеком.",
    "— Как твои дела с самооценкой?\n"
    "— Отлично! Хотя могло быть и лучше.",
    "— У тебя есть план?\n"
    "— Есть. Называется «как-нибудь разберусь».",
    "— Что ты ешь на завтрак?\n"
    "— Кофе и надежду.\n"
    "— А на обед?\n"
    "— Кофе и сожаление.",
    "— Почему утки летают на юг?\n"
    "— Потому что пешком далеко.",
    "— Как называется человек, который всё знает?\n"
    "— Гугл.\n"
    "— А который делает вид, что всё знает?\n"
    "— Эксперт.",
    "— Меня укусила совесть.\n"
    "— И что?\n"
    "— Теперь у меня иммунитет.",
    "Мой кот уверен, что будильник — это кнопка «покормить».",
    "— Почему ты не сделал домашку?\n"
    "— Учительница сказала: «Всё в ваших руках». Я руки помыл.",
    "— Начальник велел работать головой.\n"
    "— И как?\n"
    "— Отлично: думаю, как уйти пораньше.",
    "— Ты меня слушаешь?\n"
    "— Да.\n"
    "— Тогда повтори, что я сказала.\n"
    "— Что я тебя слушаю.",
    "Пингвин приходит к врачу:\n"
    "— Доктор, мне кажется, я неправильно одеваюсь.\n"
    "— Это не диагноз, это стиль.",
    "— Сколько программистов нужно, чтобы вкрутить лампочку?\n"
    "— Ни одного, это проблема железа.",
    "— Я вчера начал новую жизнь.\n"
    "— И как?\n"
    "— Уже закончил.",
)

FACTS = (
    "У осьминога три сердца, а кровь у него голубая. 🐙",
    "Мёд практически не портится: находили съедобный мёд возрастом больше 3000 лет. 🍯",
    "Бананы с точки зрения ботаники — ягоды, а малина — нет. 🍌",
    "Свет от Солнца добирается до Земли примерно за 8 минут. ☀️",
)

THANKS = (
    "Пожалуйста! Всегда рад 🙂",
    "Не за что! Обращайся 😊",
)

BYE = (
    "Пока-пока! Хорошего дня 👋",
    "До встречи! Буду тут, если захочешь поболтать 🙂",
)

FALLBACK = (
    "Интересно! Расскажи подробнее 🙂",
    "Понял тебя. А что ты сам об этом думаешь?",
    "Хм, любопытно. Давай обсудим 😊",
    "Я пока простой бот, но слушаю внимательно. Продолжай!",
    "Звучит интересно! Можешь рассказать чуть больше?",
    "Понятно 🙂 А что было дальше?",
)


def load_env(path: str) -> None:
    """Минимальная загрузка переменных из .env без внешних библиотек."""
    try:
        with open(path, encoding="utf-8") as file:
            for line in file:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip().strip("\"'"))
    except FileNotFoundError:
        pass


load_env(os.path.join(BASE_DIR, ".env"))

TOKEN = os.getenv("BOT_TOKEN", "").strip()

# --- ИИ (OpenAI-совместимый API) ---
DEFAULT_AI_BASE_URL = "https://api.openai.com/v1"
AI_API_KEY = os.getenv("AI_API_KEY", "").strip()
AI_BASE_URL = os.getenv("AI_BASE_URL", DEFAULT_AI_BASE_URL).strip().rstrip("/")
AI_MODEL = os.getenv("AI_MODEL", "gpt-4o-mini").strip()
AI_FALLBACK_MODELS = [
    model.strip()
    for model in os.getenv("AI_MODEL_FALLBACKS", "").split(",")
    if model.strip()
]
AI_MODELS = list(dict.fromkeys([AI_MODEL, *AI_FALLBACK_MODELS]))
# Ключ не нужен, если выбран не стандартный OpenAI-адрес (например, бесплатный OVH).
AI_ENABLED = bool(AI_API_KEY) or AI_BASE_URL != DEFAULT_AI_BASE_URL

AI_SYSTEM_PROMPT = os.getenv(
    "AI_SYSTEM_PROMPT",
    "Ты — дружелюбный Telegram-бот для простого общения. "
    "Отвечай на языке пользователя (по умолчанию по-русски), живо и по-человечески, "
    "обычно в 1–4 предложениях. Можешь шутить и задавать встречные вопросы, "
    "но не будь навязчивым. Не используй Markdown-разметку и списки. "
    "Ты бот, не притворяйся человеком. Если чего-то не знаешь — честно скажи.",
).strip()

MAX_HISTORY_MESSAGES = 16  # сколько последних сообщений помнить
MAX_REPLY_LENGTH = 4000  # лимит Telegram — 4096 символов

# --- Сайт с чат-виджетом ---
WEB_HOST = os.getenv("WEB_HOST", "127.0.0.1").strip() or "127.0.0.1"
try:
    WEB_PORT = int(os.getenv("WEB_PORT", "8080").strip() or "8080")
except ValueError:
    WEB_PORT = 8080
SITE_DIR = os.path.join(BASE_DIR, "site")

WEB_SYSTEM_PROMPT = os.getenv(
    "WEB_SYSTEM_PROMPT",
    "Ты — ИИ-помощник музыкального фестиваля Vibe Fest. "
    "Что известно о фестивале: проходит 18–20 июля 2027 года в Москве, "
    "три сцены — Главная, Nova и Pulse, больше 40 артистов и около 15 тысяч гостей. "
    "Главная сцена: NEON WAVE (18 июля, 22:30), LOUNA (19 июля, 21:00), "
    "POLARIS (20 июля, 20:15). Также в лайнапе DJ MIRA, КРАЙ, SOUND CLUB, "
    "THE OCEAN и «Молодые звёзды». "
    "Билеты: Day Pass — 18 500 ₸ (один день), Full Pass — 47 000 ₸ (все три дня), "
    "VIP Pass — 76 500 ₸ (отдельная зона, лаунж и быстрый вход). "
    "Точный адрес площадки на сайте не указан — за ним отправляй к организаторам. "
    "Отвечай дружелюбно, кратко (1–3 предложения), по-русски, без Markdown. "
    "Если спрашивают то, чего нет в этих данных, честно скажи, что не знаешь, "
    "и предложи уточнить у организаторов. Не выдумывай факты.",
).strip()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("simple_bot")

dp = Dispatcher()


def get_reply(text: str) -> str:
    """Подбирает ответ по ключевым словам. Если не понял — дружелюбная заглушка."""
    t = text.casefold()

    if re.search(r"\b(помощь|help|что ты умеешь|команды)\b", t):
        return help_text()

    if re.search(r"(котор(ый|ое) час|сколько времени|текущее время)", t):
        return f"Сейчас {datetime.now().strftime('%H:%M')} 🕒"

    if re.search(r"(какое сегодня число|какая сегодня дата|какой сегодня день)", t):
        return f"Сегодня {datetime.now().strftime('%d.%m.%Y')} 📅"

    if re.search(r"(как тебя зовут|как звать|кто ты|ты бот|ты человек)", t):
        return "Меня зовут Простой Бот, или просто Бот 🙂 Я здесь, чтобы поболтать."

    if re.search(r"\b(привет|здравствуй|здравствуйте|хай|ку|hello|hi)\b", t):
        return random.choice(GREETINGS)

    if re.search(r"\bкак (у тебя )?дела\b|\bкак ты\b|\bкак жизнь\b|\bкак настроение\b", t):
        return random.choice(HOW_ARE_YOU)

    if re.search(r"\b(шутк|анекдот|пошути|рассмеши)", t):
        return random.choice(JOKES)

    if re.search(r"\bфакт\b|расскажи (что-нибудь )?интересное", t):
        return random.choice(FACTS)

    if re.search(r"\b(спасибо|благодарю|спс)\b", t):
        return random.choice(THANKS)

    if re.search(r"\b(пока|до свидания|до встречи|спокойной ночи|бай)\b", t):
        return random.choice(BYE)

    if re.search(r"\b(люблю|ты классн|ты лучш|молодец)\b", t):
        return "Ой, мне приятно! Ты тоже классный 😊"

    if re.search(r"\bпогод(а|у)\b", t):
        return "К сожалению, у меня нет доступа к интернету, поэтому погоду не подскажу 🌤"

    return random.choice(FALLBACK)


def help_text() -> str:
    if not AI_ENABLED:
        return HELP_TEXT
    return (
        HELP_TEXT
        + f"\n\n🧠 ИИ включён ({AI_MODEL}). Пиши сообщение — отвечу по смыслу."
        + "\n🧹 /reset — очистить память диалога."
    )


chat_histories: dict[int | str, list[dict[str, str]]] = {}
chat_locks: dict[int | str, asyncio.Lock] = defaultdict(asyncio.Lock)


async def request_ai_model(model: str, messages: list[dict[str, str]]) -> str | None:
    """Один запрос к конкретной модели. None — если модель недоступна/лимит."""
    payload = {
        "model": model,
        "messages": messages,
        "temperature": 0.8,
        "max_tokens": 800,
    }
    headers = {"Content-Type": "application/json"}
    if AI_API_KEY:
        headers["Authorization"] = f"Bearer {AI_API_KEY}"

    try:
        timeout = aiohttp.ClientTimeout(total=45)
        async with aiohttp.ClientSession(timeout=timeout) as session:
            async with session.post(
                f"{AI_BASE_URL}/chat/completions",
                json=payload,
                headers=headers,
            ) as response:
                body = await response.text()
                if response.status != 200:
                    logger.warning(
                        "Модель %s вернула %s: %s",
                        model,
                        response.status,
                        body[:200],
                    )
                    return None
        data = json.loads(body)
        reply = (data["choices"][0]["message"].get("content") or "").strip()
        return reply or None
    except Exception as error:
        logger.warning("Модель %s: ошибка запроса: %s", model, error)
        return None


async def ask_ai(
    chat_id: int | str,
    user_text: str,
    system_prompt: str | None = None,
) -> str | None:
    """Запрос к ИИ с переключением на резервные модели. None — если всё недоступно."""
    history = chat_histories.setdefault(chat_id, [])
    history.append({"role": "user", "content": user_text})
    del history[:-MAX_HISTORY_MESSAGES]

    now = datetime.now().strftime("%d.%m.%Y, %H:%M")
    prompt = (system_prompt or AI_SYSTEM_PROMPT).strip()
    messages = [
        {"role": "system", "content": f"{prompt}\n\nСейчас: {now}."},
        *history,
    ]

    for model in AI_MODELS:
        reply = await request_ai_model(model, messages)
        if reply:
            history.append({"role": "assistant", "content": reply})
            del history[:-MAX_HISTORY_MESSAGES]
            return reply

    history.pop()
    return None


# --- Веб-сервер: сайт + API чата ---


@aiohttp.web.middleware
async def cors_middleware(
    request: aiohttp.web.Request,
    handler,
) -> aiohttp.web.StreamResponse:
    if request.method == "OPTIONS":
        response: aiohttp.web.StreamResponse = aiohttp.web.Response(status=204)
    else:
        response = await handler(request)
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response


async def handle_web_health(request: aiohttp.web.Request) -> aiohttp.web.Response:
    return aiohttp.web.json_response(
        {"ok": True, "ai": AI_ENABLED, "model": AI_MODEL}
    )


async def handle_web_chat(request: aiohttp.web.Request) -> aiohttp.web.Response:
    try:
        data = await request.json()
    except Exception:
        return aiohttp.web.json_response({"error": "Некорректный JSON"}, status=400)

    if not isinstance(data, dict):
        return aiohttp.web.json_response({"error": "Ожидался объект JSON"}, status=400)

    message = data.get("message")
    if not isinstance(message, str) or not message.strip():
        return aiohttp.web.json_response({"error": "Пустое сообщение"}, status=400)

    message = message.strip()
    if len(message) > 2000:
        return aiohttp.web.json_response({"error": "Сообщение слишком длинное"}, status=413)

    session_id = data.get("session_id")
    if not isinstance(session_id, str) or not session_id:
        session_id = secrets.token_hex(8)
    session_id = session_id[:64]

    if not AI_ENABLED:
        return aiohttp.web.json_response(
            {"error": "ИИ отключён. Добавь AI_API_KEY в .env."},
            status=503,
        )

    history_key = f"web:{session_id}"
    async with chat_locks[history_key]:
        reply = await ask_ai(history_key, message, WEB_SYSTEM_PROMPT)

    if reply is None:
        return aiohttp.web.json_response(
            {"error": "ИИ сейчас перегружен. Попробуй ещё раз через минуту."},
            status=503,
        )

    return aiohttp.web.json_response({"reply": reply, "session_id": session_id})


async def handle_missing_site(request: aiohttp.web.Request) -> aiohttp.web.Response:
    return aiohttp.web.Response(
        text="Папка site/ не найдена. Положи файлы сайта в site/ рядом с bot.py.",
        status=404,
    )


async def handle_web_index(request: aiohttp.web.Request) -> aiohttp.web.StreamResponse:
    index_path = os.path.join(SITE_DIR, "index.html")
    if os.path.isfile(index_path):
        return aiohttp.web.FileResponse(index_path)
    return aiohttp.web.Response(text="Файл site/index.html не найден.", status=404)


async def start_web_server() -> aiohttp.web.AppRunner:
    app = aiohttp.web.Application(middlewares=[cors_middleware])
    app.router.add_get("/api/health", handle_web_health)
    app.router.add_post("/api/chat", handle_web_chat)

    if os.path.isdir(SITE_DIR):
        # Главная отдаётся явно: aiohttp не подставляет index.html сам.
        app.router.add_get("/", handle_web_index)
        app.router.add_static("/", SITE_DIR, show_index=False)
    else:
        logger.warning("Папка сайта не найдена: %s", SITE_DIR)
        app.router.add_get("/", handle_missing_site)

    runner = aiohttp.web.AppRunner(app)
    await runner.setup()
    site = aiohttp.web.TCPSite(runner, WEB_HOST, WEB_PORT)
    await site.start()
    logger.info("Сайт с чатом: http://%s:%s/", WEB_HOST, WEB_PORT)
    return runner


@dp.message(CommandStart())
async def cmd_start(message: types.Message) -> None:
    name = message.from_user.first_name if message.from_user else ""
    greeting = f"Привет, {name}!" if name else "Привет!"
    tail = (
        "Пиши мне сообщение — отвечу с помощью ИИ 🧠"
        if AI_ENABLED
        else "Напиши мне что-нибудь или нажми кнопку ниже 👇"
    )
    await message.answer(f"{greeting} Я бот для общения. {tail}", reply_markup=MAIN_KEYBOARD)


@dp.message(Command("help"))
async def cmd_help(message: types.Message) -> None:
    await message.answer(help_text(), reply_markup=MAIN_KEYBOARD)


@dp.message(Command("reset"))
async def cmd_reset(message: types.Message) -> None:
    chat_histories.pop(message.chat.id, None)
    await message.answer("Память диалога очищена — начнём с чистого листа 🙂")


@dp.message(Command("joke"))
async def cmd_joke(message: types.Message) -> None:
    await message.answer(random.choice(JOKES))


@dp.message(Command("fact"))
async def cmd_fact(message: types.Message) -> None:
    await message.answer(random.choice(FACTS))


@dp.message(Command("opa"))
async def cmd_opa(message: types.Message) -> None:
    # Секретная команда: не упоминается в /help, README и меню команд.
    await message.answer("Я люблю тебя Аружан")


@dp.message(F.text)
async def on_text(message: types.Message) -> None:
    if not AI_ENABLED:
        await message.answer(get_reply(message.text))
        return

    await message.bot.send_chat_action(chat_id=message.chat.id, action="typing")
    async with chat_locks[message.chat.id]:
        reply = await ask_ai(message.chat.id, message.text)

    if reply is None:
        # ИИ недоступен — отвечаем по ключевым словам, чтобы бот не молчал.
        await message.answer(get_reply(message.text))
        return

    if len(reply) > MAX_REPLY_LENGTH:
        reply = reply[:MAX_REPLY_LENGTH].rstrip() + "…"
    await message.answer(reply)


@dp.message()
async def on_other(message: types.Message) -> None:
    await message.answer("Я понимаю только текстовые сообщения 🙂 Напиши что-нибудь словами.")


async def main() -> None:
    if not TOKEN:
        raise SystemExit(
            "Не найден токен бота.\n"
            "Создай файл .env рядом с bot.py и добавь строку:\n"
            "BOT_TOKEN=123456:AA..."
        )

    bot = Bot(token=TOKEN)
    # Публичное меню команд. Секретной /opa здесь нет — она не отображается.
    try:
        await bot.set_my_commands(
            [
                BotCommand(command="start", description="Начать общение"),
                BotCommand(command="help", description="Что я умею"),
                BotCommand(command="reset", description="Очистить память диалога"),
                BotCommand(command="joke", description="Шутка"),
                BotCommand(command="fact", description="Интересный факт"),
            ]
        )
    except Exception as error:
        # Telegram может быть недоступен — сайт всё равно должен работать.
        logger.warning("Не удалось обновить меню команд: %s", error)

    if AI_ENABLED:
        logger.info("ИИ включён: %s (%s)", AI_MODEL, AI_BASE_URL)
    else:
        logger.info("ИИ отключён: добавь AI_API_KEY в .env, чтобы включить.")

    web_runner = None
    try:
        web_runner = await start_web_server()
    except OSError as error:
        logger.error("Не удалось запустить сайт: %s", error)

    logger.info("Бот запущен. Остановить — Ctrl+C.")
    try:
        while True:
            try:
                await bot.delete_webhook(drop_pending_updates=True)
            except Exception as error:
                logger.warning("Не удалось сбросить вебхук: %s", error)
            try:
                await dp.start_polling(bot, close_bot_session=False)
                break
            except asyncio.CancelledError:
                raise
            except Exception as error:
                # Сеть до Telegram может пропадать: сайт продолжает работать.
                logger.error("Опрос Telegram прервался: %s", error)
                logger.info("Повторю подключение через 10 секунд...")
                await asyncio.sleep(10)
    finally:
        if web_runner is not None:
            await web_runner.cleanup()
        await bot.session.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except (KeyboardInterrupt, SystemExit) as error:
        if str(error):
            print(error)
