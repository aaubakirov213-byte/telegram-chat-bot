const schedule = [
    [
        ["16:00", "Молодые звезды", "Сцена Nova"],
        ["18:30", "POLARIS", "Главная сцена"],
        ["22:30", "NEON WAVE", "Главная сцена"]
    ],
    [
        ["15:30", "DJ MIRA", "Сцена Pulse"],
        ["19:00", "КРАЙ", "Сцена Nova"],
        ["21:00", "LOUNA", "Главная сцена"]
    ],
    [
        ["16:00", "SOUND CLUB", "Сцена Pulse"],
        ["18:00", "THE OCEAN", "Сцена Nova"],
        ["20:15", "POLARIS", "Главная сцена"]
    ]
];

const scheduleList = document.querySelector(".schedule-list");
const dayTabs = document.querySelectorAll(".day-tab");

function renderSchedule(dayIndex) {
    scheduleList.innerHTML = schedule[dayIndex].map(([time, artist, stage]) => `
        <article class="schedule-item">
            <time>${time}</time>
            <h3>${artist}</h3>
            <span>${stage}</span>
        </article>
    `).join("");
}

dayTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
        dayTabs.forEach((item) => {
            item.classList.remove("active");
            item.setAttribute("aria-selected", "false");
        });

        tab.classList.add("active");
        tab.setAttribute("aria-selected", "true");
        renderSchedule(Number(tab.dataset.day));
    });
});

renderSchedule(0);

const menuToggle = document.querySelector(".menu-toggle");
const mainNav = document.querySelector(".main-nav");

menuToggle.addEventListener("click", () => {
    const isOpen = mainNav.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
});

mainNav.addEventListener("click", () => {
    mainNav.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
});

const festivalDate = new Date("2027-07-18T18:00:00");

function updateCountdown() {
    const difference = Math.max(0, festivalDate.getTime() - Date.now());
    const totalSeconds = Math.floor(difference / 1000);

    document.getElementById("days").textContent = String(Math.floor(totalSeconds / 86400)).padStart(2, "0");
    document.getElementById("hours").textContent = String(Math.floor(totalSeconds % 86400 / 3600)).padStart(2, "0");
    document.getElementById("minutes").textContent = String(Math.floor(totalSeconds % 3600 / 60)).padStart(2, "0");
    document.getElementById("seconds").textContent = String(totalSeconds % 60).padStart(2, "0");
}

updateCountdown();
setInterval(updateCountdown, 1000);

const ticketMessage = document.querySelector(".ticket-message");
const ticketDialog = document.querySelector(".ticket-dialog");
const ticketTypeElement = document.querySelector(".purchased-ticket-type");
const ticketNumberElement = document.querySelector(".ticket-number");
const ticketQrCanvas = document.querySelector(".ticket-qr");
const downloadTicketButton = document.querySelector(".download-ticket");
const paymentForm = document.getElementById("payment-form");
const paymentError = document.querySelector(".payment-error");
const checkoutView = document.querySelector(".checkout-view");
const ticketSuccess = document.querySelector(".ticket-success");
const selectedTicketType = document.querySelector(".selected-ticket-type");
const selectedTicketPrice = document.querySelector(".selected-ticket-price");
const seatMap = document.querySelector(".seat-map");
const selectedSeatElement = document.querySelector(".selected-seat");
const purchasedSeatElement = document.querySelector(".purchased-seat");
let purchasedTicket = null;
let selectedSeat = null;

const ticketPrices = {
    "Day Pass": "18 500 ₸",
    "Full Pass": "47 000 ₸",
    "VIP Pass": "76 500 ₸"
};

const occupiedSeatsStorageKey = "vibeFestOccupiedSeats";

function getOccupiedSeats() {
    try {
        const seats = JSON.parse(localStorage.getItem(occupiedSeatsStorageKey) || "[]");
        return Array.isArray(seats) ? seats : [];
    } catch (error) {
        console.error("Не удалось загрузить занятые места:", error);
        return [];
    }
}

function renderSeatMap() {
    const occupiedSeats = getOccupiedSeats();
    seatMap.innerHTML = "";

    for (let row = 1; row <= 5; row += 1) {
        for (let column = 1; column <= 8; column += 1) {
            const seatNumber = `${row}-${column}`;
            const isOccupied = occupiedSeats.includes(seatNumber);
            const seatButton = document.createElement("button");

            seatButton.type = "button";
            seatButton.className = `seat${isOccupied ? " occupied" : ""}`;
            seatButton.dataset.seat = seatNumber;
            seatButton.textContent = `${row}${column}`;
            seatButton.disabled = isOccupied;
            seatButton.setAttribute("aria-label", `Ряд ${row}, место ${column}${isOccupied ? ", занято" : ""}`);

            seatButton.addEventListener("click", () => {
                seatMap.querySelectorAll(".seat").forEach((seat) => seat.classList.remove("selected"));
                seatButton.classList.add("selected");
                selectedSeat = seatNumber;
                selectedSeatElement.textContent = `Выбрано: ряд ${row}, место ${column}`;
                paymentError.textContent = "";
            });

            seatMap.append(seatButton);
        }
    }
}

function createTicketNumber() {
    const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const randomValues = new Uint32Array(10);
    crypto.getRandomValues(randomValues);

    return Array.from(randomValues, (value) => characters[value % characters.length]).join("");
}

function createQrMatrix(text) {
    const size = 21;
    const modules = Array.from({ length: size }, () => Array(size).fill(null));
    const reserved = Array.from({ length: size }, () => Array(size).fill(false));

    function setFunctionModule(row, column, value) {
        modules[row][column] = value;
        reserved[row][column] = true;
    }

    function drawFinder(row, column) {
        for (let y = -1; y <= 7; y += 1) {
            for (let x = -1; x <= 7; x += 1) {
                const targetRow = row + y;
                const targetColumn = column + x;

                if (targetRow >= 0 && targetRow < size && targetColumn >= 0 && targetColumn < size) {
                    setFunctionModule(
                        targetRow,
                        targetColumn,
                        y >= 0 && y <= 6 && x >= 0 && x <= 6
                            && (x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4))
                    );
                }
            }
        }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let index = 8; index < size - 8; index += 1) {
        setFunctionModule(6, index, index % 2 === 0);
        setFunctionModule(index, 6, index % 2 === 0);
    }

    setFunctionModule(size - 8, 8, true);

    function gfMultiply(left, right) {
        let result = 0;

        for (let index = 0; index < 8; index += 1) {
            if (right & 1) {
                result ^= left;
            }

            const highBit = left & 0x80;
            left = (left << 1) & 0xff;
            if (highBit) {
                left ^= 0x1d;
            }
            right >>= 1;
        }

        return result;
    }

    function getErrorCorrection(data) {
        const generator = [0x01];

        for (let degree = 0; degree < 7; degree += 1) {
            const nextGenerator = Array(generator.length + 1).fill(0);

            for (let index = 0; index < generator.length; index += 1) {
                nextGenerator[index] ^= generator[index];
                nextGenerator[index + 1] ^= gfMultiply(generator[index], 1 << (degree % 8));
            }

            generator.splice(0, generator.length, ...nextGenerator);
        }

        const remainder = Array(7).fill(0);

        for (const byte of data) {
            const factor = byte ^ remainder.shift();
            remainder.push(0);

            for (let index = 1; index < generator.length; index += 1) {
                remainder[index - 1] ^= gfMultiply(generator[index], factor);
            }
        }

        return remainder;
    }

    const bytes = Array.from(new TextEncoder().encode(text));
    const dataBits = [
        0, 1, 0, 0,
        ...Array.from({ length: 8 }, (_, index) => (bytes.length >> (7 - index)) & 1),
        ...bytes.flatMap((byte) => Array.from({ length: 8 }, (_, index) => (byte >> (7 - index)) & 1))
    ];

    dataBits.push(0, 0, 0, 0);

    while (dataBits.length % 8 !== 0) {
        dataBits.push(0);
    }

    const dataCodewords = [];

    for (let index = 0; index < dataBits.length; index += 8) {
        dataCodewords.push(dataBits.slice(index, index + 8).reduce((byte, bit) => (byte << 1) | bit, 0));
    }

    while (dataCodewords.length < 19) {
        dataCodewords.push(dataCodewords.length % 2 === 1 ? 0xec : 0x11);
    }

    const errorCorrection = getErrorCorrection(dataCodewords);
    const codewords = [...dataCodewords, ...errorCorrection];
    const bits = codewords.flatMap((byte) => Array.from({ length: 8 }, (_, index) => (byte >> (7 - index)) & 1));
    let bitIndex = 0;

    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) {
            right -= 1;
        }

        const upward = ((size - 1 - right) / 2) % 2 === 0;

        for (let offset = 0; offset < size; offset += 1) {
            const row = upward ? size - 1 - offset : offset;

            for (let columnOffset = 0; columnOffset < 2; columnOffset += 1) {
                const column = right - columnOffset;

                if (!reserved[row][column]) {
                    modules[row][column] = bits[bitIndex++] === 1;
                }
            }
        }
    }

    function maskModule(row, column, mask) {
        switch (mask) {
            case 0: return (row + column) % 2 === 0;
            case 1: return row % 2 === 0;
            case 2: return column % 3 === 0;
            case 3: return (row + column) % 3 === 0;
            case 4: return (Math.floor(row / 2) + Math.floor(column / 3)) % 2 === 0;
            case 5: return (row * column) % 2 + (row * column) % 3 === 0;
            case 6: return ((row * column) % 2 + (row * column) % 3) % 2 === 0;
            default: return ((row + column) % 2 + (row * column) % 3) % 2 === 0;
        }
    }

    function calculatePenalty(matrix) {
        let penalty = 0;

        for (let row = 0; row < size; row += 1) {
            let runColor = matrix[row][0];
            let runLength = 1;

            for (let column = 1; column < size; column += 1) {
                if (matrix[row][column] === runColor) {
                    runLength += 1;
                    if (runLength === 5) penalty += 3;
                    else if (runLength > 5) penalty += 1;
                } else {
                    runColor = matrix[row][column];
                    runLength = 1;
                }
            }
        }

        for (let column = 0; column < size; column += 1) {
            let runColor = matrix[0][column];
            let runLength = 1;

            for (let row = 1; row < size; row += 1) {
                if (matrix[row][column] === runColor) {
                    runLength += 1;
                    if (runLength === 5) penalty += 3;
                    else if (runLength > 5) penalty += 1;
                } else {
                    runColor = matrix[row][column];
                    runLength = 1;
                }
            }
        }

        return penalty;
    }

    let selectedMask = 0;
    let selectedPenalty = Infinity;
    let selectedModules = null;

    for (let mask = 0; mask < 8; mask += 1) {
        const candidate = modules.map((row) => [...row]);

        for (let row = 0; row < size; row += 1) {
            for (let column = 0; column < size; column += 1) {
                if (!reserved[row][column]) {
                    candidate[row][column] ^= maskModule(row, column, mask);
                }
            }
        }

        const penalty = calculatePenalty(candidate);
        if (penalty < selectedPenalty) {
            selectedPenalty = penalty;
            selectedMask = mask;
            selectedModules = candidate;
        }
    }

    const formatValue = (1 << 3 | selectedMask);
    let remainder = formatValue << 10;

    for (let bit = 14; bit >= 10; bit -= 1) {
        if ((remainder >> bit) & 1) {
            remainder ^= 0x537 << (bit - 10);
        }
    }

    const formatBits = ((formatValue << 10) | remainder) ^ 0x5412;

    function setFormatBit(index, row, column) {
        setFunctionModule(row, column, ((formatBits >> index) & 1) === 1);
    }

    for (let index = 0; index <= 5; index += 1) setFormatBit(index, 8, index);
    setFormatBit(6, 8, 7);
    setFormatBit(7, 8, 8);
    setFormatBit(8, 7, 8);
    for (let index = 9; index <= 14; index += 1) setFormatBit(index, 14 - index, 8);
    for (let index = 0; index <= 7; index += 1) setFormatBit(index, 8, size - 1 - index);
    for (let index = 8; index <= 14; index += 1) setFormatBit(index, size - 1 - (index - 8), 8);

    for (let row = 0; row < size; row += 1) {
        for (let column = 0; column < size; column += 1) {
            if (reserved[row][column]) {
                selectedModules[row][column] = modules[row][column];
            }
        }
    }

    return selectedModules;
}

function drawQrCode(canvas, text) {
    const matrix = createQrMatrix(text);
    const context = canvas.getContext("2d");
    const quietZone = 4;
    const moduleSize = Math.floor(canvas.width / (matrix.length + quietZone * 2));
    const offset = Math.floor((canvas.width - moduleSize * matrix.length) / 2);

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#050507";

    matrix.forEach((row, rowIndex) => {
        row.forEach((isDark, columnIndex) => {
            if (isDark) {
                context.fillRect(
                    offset + columnIndex * moduleSize,
                    offset + rowIndex * moduleSize,
                    moduleSize,
                    moduleSize
                );
            }
        });
    });
}

document.querySelectorAll("[data-ticket]").forEach((button) => {
    button.addEventListener("click", () => {
        selectedTicketType.textContent = button.dataset.ticket;
        selectedTicketPrice.textContent = ticketPrices[button.dataset.ticket];
        checkoutView.hidden = false;
        ticketSuccess.hidden = true;
        paymentForm.reset();
        paymentError.textContent = "";
        selectedSeat = null;
        selectedSeatElement.textContent = "Место не выбрано";
        renderSeatMap();
        ticketDialog.showModal();
    });
});

document.querySelector(".dialog-close").addEventListener("click", () => ticketDialog.close());

ticketDialog.addEventListener("click", (event) => {
    if (event.target === ticketDialog) {
        ticketDialog.close();
    }
});

const cardNumberInput = document.getElementById("card-number");
const cardExpiryInput = document.getElementById("card-expiry");
const cardCvcInput = document.getElementById("card-cvc");

cardNumberInput.addEventListener("input", () => {
    const digits = cardNumberInput.value.replace(/\D/g, "").slice(0, 16);
    cardNumberInput.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
});

cardExpiryInput.addEventListener("input", () => {
    const digits = cardExpiryInput.value.replace(/\D/g, "").slice(0, 4);
    cardExpiryInput.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
});

cardCvcInput.addEventListener("input", () => {
    cardCvcInput.value = cardCvcInput.value.replace(/\D/g, "").slice(0, 4);
});

function passesLuhnCheck(cardNumber) {
    const digits = cardNumber.replace(/\D/g, "");
    let sum = 0;
    let shouldDouble = false;

    for (let index = digits.length - 1; index >= 0; index -= 1) {
        let digit = Number(digits[index]);

        if (shouldDouble) {
            digit *= 2;
            if (digit > 9) digit -= 9;
        }

        sum += digit;
        shouldDouble = !shouldDouble;
    }

    return digits.length === 16 && sum % 10 === 0;
}

function hasValidExpiry(expiry) {
    const match = /^(\d{2})\/(\d{2})$/.exec(expiry);
    if (!match) return false;

    const month = Number(match[1]);
    const year = 2000 + Number(match[2]);
    const now = new Date();
    const expiryDate = new Date(year, month, 0, 23, 59, 59);

    return month >= 1 && month <= 12 && expiryDate >= now;
}

paymentForm.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!selectedSeat) {
        paymentError.textContent = "Выберите свободное место";
        seatMap.querySelector(".seat:not(:disabled)")?.focus();
        return;
    }

    if (!passesLuhnCheck(cardNumberInput.value)) {
        paymentError.textContent = "Введите корректный номер карты";
        cardNumberInput.focus();
        return;
    }

    if (!hasValidExpiry(cardExpiryInput.value)) {
        paymentError.textContent = "Укажите корректный срок действия карты";
        cardExpiryInput.focus();
        return;
    }

    if (!paymentForm.checkValidity()) {
        paymentError.textContent = "Заполните все поля корректно";
        paymentForm.reportValidity();
        return;
    }

    const ticketNumber = createTicketNumber();
    purchasedTicket = {
        type: selectedTicketType.textContent,
        number: ticketNumber,
        seat: selectedSeat,
        payload: `VF|${ticketNumber}|${selectedTicketType.textContent === "VIP Pass" ? "V" : selectedTicketType.textContent === "Full Pass" ? "F" : "D"}|${selectedSeat}`
    };

    const occupiedSeats = getOccupiedSeats();
    occupiedSeats.push(selectedSeat);
    localStorage.setItem(occupiedSeatsStorageKey, JSON.stringify(occupiedSeats));

    ticketTypeElement.textContent = purchasedTicket.type;
    ticketNumberElement.textContent = purchasedTicket.number;
    purchasedSeatElement.textContent = `Ряд ${selectedSeat.split("-")[0]}, место ${selectedSeat.split("-")[1]}`;
    drawQrCode(ticketQrCanvas, purchasedTicket.payload);
    ticketMessage.textContent = `Билет «${purchasedTicket.type}» успешно оформлен`;
    checkoutView.hidden = true;
    ticketSuccess.hidden = false;
    paymentForm.reset();
});

downloadTicketButton.addEventListener("click", () => {
    if (!purchasedTicket) return;

    const ticketText = [
        "VIBE FEST",
        `Билет: ${purchasedTicket.type}`,
        `Номер: ${purchasedTicket.number}`,
        "Дата: 18–20 июля 2027",
        "Место: Москва",
        `Ряд ${purchasedTicket.seat.split("-")[0]}, место ${purchasedTicket.seat.split("-")[1]}`
    ].join("\n");
    const downloadUrl = URL.createObjectURL(new Blob([ticketText], { type: "text/plain;charset=utf-8" }));
    const downloadLink = document.createElement("a");

    downloadLink.href = downloadUrl;
    downloadLink.download = `vibe-fest-${purchasedTicket.number}.txt`;
    downloadLink.click();
    URL.revokeObjectURL(downloadUrl);
});

const newsletterForm = document.getElementById("newsletter-form");
const newsletterMessage = document.querySelector(".newsletter-message");

newsletterForm.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!newsletterForm.checkValidity()) {
        newsletterForm.reportValidity();
        return;
    }

    newsletterMessage.textContent = "Вы подписаны на новости Vibe Fest";
    newsletterForm.reset();
});
