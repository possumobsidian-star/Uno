const COLORS = ["red", "yellow", "green", "blue"];
const COLOR_LABELS = {
  red: "Red",
  yellow: "Yellow",
  green: "Green",
  blue: "Blue",
};
const COLOR_ACCENTS = {
  red: "#ff7d6e",
  yellow: "#ffe87a",
  green: "#69e4a3",
  blue: "#68c8ff",
};
const PLAYER_NAMES = ["You", "Byte Baron", "Neon Nova", "Circuit Sage"];
const PRESETS = {
  classic: {
    id: "classic",
    name: "Classic Showdown",
    description: "Traditional Uno-style play with clean draw-one turns and no extra house-rule chaos.",
    settings: {
      stackDraws: false,
      sevenZero: false,
      forcePlayDrawn: false,
    },
  },
  stackAttack: {
    id: "stackAttack",
    name: "Stack Attack",
    description: "Draw cards can chain together, so one bad play can snowball into a brutal penalty stack.",
    settings: {
      stackDraws: true,
      sevenZero: false,
      forcePlayDrawn: false,
    },
  },
  sevenZero: {
    id: "sevenZero",
    name: "Seven-O Switch",
    description: "Sevens swap hands, zeros rotate them, and the whole table stays one play away from chaos.",
    settings: {
      stackDraws: false,
      sevenZero: true,
      forcePlayDrawn: false,
    },
  },
  houseParty: {
    id: "houseParty",
    name: "House Party",
    description: "Full mayhem with draw stacking, seven-zero swaps, and instant play on any legal draw.",
    settings: {
      stackDraws: true,
      sevenZero: true,
      forcePlayDrawn: true,
    },
  },
};

const elements = {
  presetButtons: Array.from(document.querySelectorAll(".preset-card")),
  stackingToggle: document.getElementById("stackingToggle"),
  sevenZeroToggle: document.getElementById("sevenZeroToggle"),
  drawnPlayToggle: document.getElementById("drawnPlayToggle"),
  draftRuleName: document.getElementById("draftRuleName"),
  draftRuleDescription: document.getElementById("draftRuleDescription"),
  draftRuleChips: document.getElementById("draftRuleChips"),
  newGameButton: document.getElementById("newGameButton"),
  liveRuleName: document.getElementById("liveRuleName"),
  liveRuleChips: document.getElementById("liveRuleChips"),
  turnLabel: document.getElementById("turnLabel"),
  directionLabel: document.getElementById("directionLabel"),
  colorLabel: document.getElementById("colorLabel"),
  penaltyLabel: document.getElementById("penaltyLabel"),
  drawPileCount: document.getElementById("drawPileCount"),
  discardLabel: document.getElementById("discardLabel"),
  discardPile: document.getElementById("discardPile"),
  drawButton: document.getElementById("drawButton"),
  promptArea: document.getElementById("promptArea"),
  statusMessage: document.getElementById("statusMessage"),
  logList: document.getElementById("logList"),
  humanHand: document.getElementById("humanHand"),
  handMeta: document.getElementById("handMeta"),
  seats: [
    document.getElementById("seat-1"),
    document.getElementById("seat-2"),
    document.getElementById("seat-3"),
  ],
};

const state = {
  rules: buildRules(PRESETS.classic.settings),
  players: [],
  drawPile: [],
  discardPile: [],
  currentPlayer: 0,
  direction: 1,
  currentColor: "red",
  pendingDraw: 0,
  prompt: null,
  log: [],
  status: "",
  winner: null,
  timerId: null,
};

let nextCardId = 1;

function buildRules(settings) {
  const normalized = {
    stackDraws: Boolean(settings.stackDraws),
    sevenZero: Boolean(settings.sevenZero),
    forcePlayDrawn: Boolean(settings.forcePlayDrawn),
  };

  const preset = Object.values(PRESETS).find((entry) => {
    return (
      entry.settings.stackDraws === normalized.stackDraws &&
      entry.settings.sevenZero === normalized.sevenZero &&
      entry.settings.forcePlayDrawn === normalized.forcePlayDrawn
    );
  });

  if (preset) {
    return {
      ...normalized,
      id: preset.id,
      name: preset.name,
      description: preset.description,
    };
  }

  return {
    ...normalized,
    id: "custom",
    name: "Custom Table",
    description: describeCustomRules(normalized),
  };
}

function describeCustomRules(rules) {
  const details = [];

  details.push(rules.stackDraws ? "stacking turned on" : "no draw stacking");
  details.push(rules.sevenZero ? "seven-zero swaps live" : "seven-zero disabled");
  details.push(rules.forcePlayDrawn ? "drawn matches auto-play" : "drawn cards end the turn");

  return `A handmade house-rule mix with ${details.join(", ")}.`;
}

function createPlayers() {
  return PLAYER_NAMES.map((name, index) => ({
    id: index,
    name,
    isHuman: index === 0,
    hand: [],
  }));
}

function createDeck() {
  const deck = [];

  COLORS.forEach((color) => {
    deck.push(makeCard(color, "number", 0));

    for (let value = 1; value <= 9; value += 1) {
      deck.push(makeCard(color, "number", value));
      deck.push(makeCard(color, "number", value));
    }

    for (let copy = 0; copy < 2; copy += 1) {
      deck.push(makeCard(color, "skip"));
      deck.push(makeCard(color, "reverse"));
      deck.push(makeCard(color, "draw2"));
    }
  });

  for (let copy = 0; copy < 4; copy += 1) {
    deck.push(makeCard(null, "wild"));
    deck.push(makeCard(null, "wild4"));
  }

  return deck;
}

function makeCard(color, type, value = null) {
  const card = {
    id: nextCardId,
    color,
    type,
    value,
  };

  nextCardId += 1;
  return card;
}

function shuffle(cards) {
  const copy = cards.slice();

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const current = copy[index];
    copy[index] = copy[swapIndex];
    copy[swapIndex] = current;
  }

  return copy;
}

function sortHand(hand) {
  hand.sort((left, right) => {
    const colorRank = colorOrder(left) - colorOrder(right);
    if (colorRank !== 0) {
      return colorRank;
    }

    const typeRank = typeOrder(left) - typeOrder(right);
    if (typeRank !== 0) {
      return typeRank;
    }

    return (left.value ?? 0) - (right.value ?? 0);
  });
}

function colorOrder(card) {
  if (!card.color) {
    return COLORS.length + 1;
  }

  return COLORS.indexOf(card.color);
}

function typeOrder(card) {
  const order = {
    number: 0,
    skip: 1,
    reverse: 2,
    draw2: 3,
    wild: 4,
    wild4: 5,
  };

  return order[card.type];
}

function startGame(rules) {
  clearTimer();

  state.rules = rules;
  state.players = createPlayers();
  state.drawPile = shuffle(createDeck());
  state.discardPile = [];
  state.currentPlayer = 0;
  state.direction = 1;
  state.currentColor = "red";
  state.pendingDraw = 0;
  state.prompt = null;
  state.log = [];
  state.status = `${rules.name} is live.`;
  state.winner = null;

  for (let round = 0; round < 7; round += 1) {
    state.players.forEach((player) => {
      player.hand.push(state.drawPile.pop());
    });
  }

  state.players.forEach((player) => sortHand(player.hand));

  seedDiscardPile();

  addLog(`${rules.name} started.`);
  addLog(`Top card is ${cardName(getTopCard())}.`);

  render();
  scheduleTurn();
}

function seedDiscardPile() {
  let firstCard = state.drawPile.pop();

  while (firstCard && firstCard.type !== "number") {
    state.drawPile.unshift(firstCard);
    firstCard = state.drawPile.pop();
  }

  if (!firstCard) {
    firstCard = makeCard("red", "number", 0);
  }

  state.discardPile.push(firstCard);
  state.currentColor = firstCard.color || "red";
}

function clearTimer() {
  if (state.timerId) {
    window.clearTimeout(state.timerId);
    state.timerId = null;
  }
}

function scheduleTurn() {
  clearTimer();

  if (state.winner !== null) {
    render();
    return;
  }

  if (state.currentPlayer === 0) {
    if (state.pendingDraw > 0) {
      state.status = canHumanStack()
        ? `A ${state.pendingDraw}-card penalty is live. Stack another draw card or take it.`
        : `You need to take ${state.pendingDraw} cards.`;
    } else {
      state.status = "Your turn. Play any highlighted card or draw to pass the table.";
    }

    render();
    return;
  }

  state.status = `${state.players[state.currentPlayer].name} is reading the table...`;
  render();
  state.timerId = window.setTimeout(runAiTurn, 900);
}

function canHumanStack() {
  if (!state.rules.stackDraws || state.pendingDraw <= 0) {
    return false;
  }

  return state.players[0].hand.some((card) => canStackDraw(card));
}

function runAiTurn() {
  const playerIndex = state.currentPlayer;
  const player = state.players[playerIndex];

  if (!player || player.isHuman || state.winner !== null) {
    return;
  }

  if (state.pendingDraw > 0) {
    const stackable = state.rules.stackDraws
      ? player.hand.filter((card) => canStackDraw(card))
      : [];

    if (stackable.length > 0) {
      const card = chooseAiStackCard(stackable);
      playCard(playerIndex, card.id, {
        chosenColor: needsColorChoice(card) ? chooseBestColor(player.hand, card.id) : null,
        swapTarget: null,
      });
      return;
    }

    const penaltyAmount = state.pendingDraw;
    drawCards(playerIndex, penaltyAmount);
    addLog(`${player.name} draws ${penaltyAmount} cards.`);
    state.pendingDraw = 0;
    advanceTurn(1);
    return;
  }

  const playable = player.hand.filter((card) => isPlayable(card));

  if (playable.length > 0) {
    const chosenCard = chooseAiPlay(playerIndex, playable);
    const swapTarget = state.rules.sevenZero && chosenCard.type === "number" && chosenCard.value === 7
      ? chooseAiSwapTarget(playerIndex)
      : null;

    playCard(playerIndex, chosenCard.id, {
      chosenColor: needsColorChoice(chosenCard) ? chooseBestColor(player.hand, chosenCard.id) : null,
      swapTarget,
    });
    return;
  }

  const drawn = drawCards(playerIndex, 1)[0];
  addLog(`${player.name} draws a card.`);

  if (drawn && state.rules.forcePlayDrawn && isPlayable(drawn)) {
    state.status = `${player.name} found a live draw and slams it down.`;
    render();
    state.timerId = window.setTimeout(() => {
      playCard(playerIndex, drawn.id, {
        chosenColor: needsColorChoice(drawn) ? chooseBestColor(player.hand, drawn.id) : null,
        swapTarget: null,
      });
    }, 550);
    return;
  }

  advanceTurn(1);
}

function chooseAiStackCard(cards) {
  const wildStack = cards.find((card) => card.type === "wild4");
  return wildStack || cards[0];
}

function chooseAiPlay(playerIndex, playable) {
  const nextPlayer = state.players[getNextPlayerIndex(1)];
  const colorCounts = countColors(state.players[playerIndex].hand);

  const scored = playable
    .map((card) => ({
      card,
      score: scoreCard(card, colorCounts, nextPlayer.hand.length),
    }))
    .sort((left, right) => right.score - left.score);

  return scored[0].card;
}

function scoreCard(card, colorCounts, nextHandCount) {
  let score = 0;

  if (card.color && card.color === state.currentColor) {
    score += 4;
  }

  if (card.type === "number") {
    score += 1;
    score += colorCounts[card.color] || 0;
  }

  if (card.type === "skip" || card.type === "reverse") {
    score += nextHandCount <= 2 ? 10 : 5;
  }

  if (card.type === "draw2") {
    score += nextHandCount <= 3 ? 12 : 7;
  }

  if (card.type === "wild") {
    score += 2;
  }

  if (card.type === "wild4") {
    score += nextHandCount <= 3 ? 13 : 3;
  }

  if (state.rules.sevenZero && card.type === "number" && card.value === 7) {
    score += 11;
  }

  if (state.rules.sevenZero && card.type === "number" && card.value === 0) {
    score += 8;
  }

  return score;
}

function chooseAiSwapTarget(playerIndex) {
  const options = state.players
    .map((player, index) => ({ player, index }))
    .filter((entry) => entry.index !== playerIndex)
    .sort((left, right) => left.player.hand.length - right.player.hand.length);

  return options[0].index;
}

function chooseBestColor(hand, excludedCardId = null) {
  const counts = countColors(hand.filter((card) => card.id !== excludedCardId));
  const ordered = COLORS.slice().sort((left, right) => counts[right] - counts[left]);

  if (counts[ordered[0]] > 0) {
    return ordered[0];
  }

  return state.currentColor || "red";
}

function countColors(hand) {
  return hand.reduce(
    (totals, card) => {
      if (card.color) {
        totals[card.color] += 1;
      }

      return totals;
    },
    {
      red: 0,
      yellow: 0,
      green: 0,
      blue: 0,
    },
  );
}

function drawCards(playerIndex, count) {
  const drawn = [];

  for (let cardNumber = 0; cardNumber < count; cardNumber += 1) {
    if (state.drawPile.length === 0) {
      refillDrawPile();
    }

    if (state.drawPile.length === 0) {
      break;
    }

    drawn.push(state.drawPile.pop());
  }

  state.players[playerIndex].hand.push(...drawn);
  sortHand(state.players[playerIndex].hand);
  return drawn;
}

function refillDrawPile() {
  if (state.discardPile.length <= 1) {
    return;
  }

  const topCard = state.discardPile.pop();
  state.drawPile = shuffle(state.discardPile.slice());
  state.discardPile = [topCard];
  addLog("The discard pile gets remixed into a fresh draw pile.");
}

function handleDrawAction() {
  if (state.currentPlayer !== 0 || state.prompt || state.winner !== null) {
    return;
  }

  if (state.pendingDraw > 0) {
    const penaltyAmount = state.pendingDraw;
    drawCards(0, penaltyAmount);
    addLog(`You draw ${penaltyAmount} cards.`);
    state.pendingDraw = 0;
    advanceTurn(1);
    return;
  }

  const drawn = drawCards(0, 1)[0];

  if (!drawn) {
    state.status = "No cards are left to draw right now.";
    render();
    return;
  }

  addLog(`You draw ${cardName(drawn)}.`);

  if (state.rules.forcePlayDrawn && isPlayable(drawn)) {
    if (needsColorChoice(drawn)) {
      state.prompt = {
        type: "color",
        cardId: drawn.id,
      };
      state.status = "Pick a color for the drawn wild card.";
      render();
      return;
    }

    if (state.rules.sevenZero && drawn.type === "number" && drawn.value === 7) {
      state.prompt = {
        type: "swap",
        cardId: drawn.id,
      };
      state.status = "Your drawn 7 is live. Pick who you want to swap with.";
      render();
      return;
    }

    playCard(0, drawn.id, {
      chosenColor: null,
      swapTarget: null,
    });
    return;
  }

  advanceTurn(1);
}

function requestHumanPlay(cardId) {
  if (state.currentPlayer !== 0 || state.winner !== null) {
    return;
  }

  const card = state.players[0].hand.find((entry) => entry.id === cardId);

  if (!card || !isPlayable(card)) {
    return;
  }

  if (needsColorChoice(card)) {
    state.prompt = {
      type: "color",
      cardId: card.id,
    };
    state.status = "Choose the next active color.";
    render();
    return;
  }

  if (state.rules.sevenZero && card.type === "number" && card.value === 7) {
    state.prompt = {
      type: "swap",
      cardId: card.id,
    };
    state.status = "Pick which opponent you want to swap hands with.";
    render();
    return;
  }

  playCard(0, card.id, {
    chosenColor: null,
    swapTarget: null,
  });
}

function needsColorChoice(card) {
  return card.type === "wild" || card.type === "wild4";
}

function playCard(playerIndex, cardId, options) {
  const player = state.players[playerIndex];
  const cardIndex = player.hand.findIndex((card) => card.id === cardId);

  if (cardIndex === -1) {
    return;
  }

  const [card] = player.hand.splice(cardIndex, 1);
  state.discardPile.push(card);
  state.currentColor = options.chosenColor || card.color || state.currentColor;
  state.prompt = null;

  const playedAs = needsColorChoice(card) ? ` and calls ${COLOR_LABELS[state.currentColor]}` : "";
  addLog(`${player.name} plays ${cardName(card)}${playedAs}.`);

  if (player.hand.length === 1) {
    addLog(`${player.name} shouts UNO!`);
  }

  if (player.hand.length === 0) {
    state.winner = playerIndex;
    state.status = player.isHuman ? "You win the table." : `${player.name} takes the round.`;
    render();
    return;
  }

  let turnStep = 1;

  if (state.rules.sevenZero && card.type === "number" && card.value === 7) {
    const swapTarget = playerIndex === 0 ? options.swapTarget : chooseAiSwapTarget(playerIndex);

    if (swapTarget !== null && swapTarget !== undefined) {
      swapHands(playerIndex, swapTarget);
    }
  }

  if (state.rules.sevenZero && card.type === "number" && card.value === 0) {
    rotateHands();
  }

  if (card.type === "skip") {
    addLog(`${state.players[getNextPlayerIndex(1)].name} gets skipped.`);
    turnStep = 2;
  }

  if (card.type === "reverse") {
    state.direction *= -1;
    addLog(`The table flips ${directionLabel().toLowerCase()}.`);
  }

  if (card.type === "draw2") {
    state.pendingDraw += 2;
    addLog(`${state.players[getNextPlayerIndex(1)].name} is facing ${state.pendingDraw} draw cards.`);
  }

  if (card.type === "wild4") {
    state.pendingDraw += 4;
    addLog(`${state.players[getNextPlayerIndex(1)].name} is facing ${state.pendingDraw} draw cards.`);
  }

  advanceTurn(turnStep);
}

function swapHands(sourceIndex, targetIndex) {
  const sourcePlayer = state.players[sourceIndex];
  const targetPlayer = state.players[targetIndex];
  const handCache = sourcePlayer.hand;

  sourcePlayer.hand = targetPlayer.hand;
  targetPlayer.hand = handCache;

  sortHand(sourcePlayer.hand);
  sortHand(targetPlayer.hand);

  addLog(`${sourcePlayer.name} swaps hands with ${targetPlayer.name}.`);
}

function rotateHands() {
  const originalHands = state.players.map((player) => player.hand);

  state.players.forEach((player, index) => {
    const sourceIndex = state.direction === 1
      ? wrap(index - 1, state.players.length)
      : wrap(index + 1, state.players.length);

    player.hand = originalHands[sourceIndex];
    sortHand(player.hand);
  });

  addLog(`All hands rotate ${directionLabel().toLowerCase()}.`);
}

function advanceTurn(step) {
  state.currentPlayer = getNextPlayerIndex(step);
  render();
  scheduleTurn();
}

function getNextPlayerIndex(step) {
  return wrap(state.currentPlayer + state.direction * step, state.players.length);
}

function wrap(value, size) {
  return ((value % size) + size) % size;
}

function isPlayable(card) {
  const topCard = getTopCard();

  if (state.pendingDraw > 0) {
    return state.rules.stackDraws && canStackDraw(card);
  }

  if (card.type === "wild" || card.type === "wild4") {
    return true;
  }

  if (card.color === state.currentColor) {
    return true;
  }

  if (card.type === "number" && topCard.type === "number") {
    return card.value === topCard.value;
  }

  return card.type === topCard.type;
}

function canStackDraw(card) {
  return card.type === "draw2" || card.type === "wild4";
}

function getTopCard() {
  return state.discardPile[state.discardPile.length - 1];
}

function addLog(message) {
  state.log.unshift(message);
  state.log = state.log.slice(0, 12);
}

function directionLabel() {
  return state.direction === 1 ? "Clockwise" : "Counter";
}

function cardFace(card) {
  if (card.type === "number") {
    return String(card.value);
  }

  const labels = {
    skip: "SKIP",
    reverse: "REV",
    draw2: "+2",
    wild: "WILD",
    wild4: "+4",
  };

  return labels[card.type];
}

function cardName(card) {
  const text = {
    skip: "Skip",
    reverse: "Reverse",
    draw2: "Draw Two",
    wild: "Wild",
    wild4: "Wild Draw Four",
  };

  if (card.type === "number") {
    return `${COLOR_LABELS[card.color]} ${card.value}`;
  }

  if (card.color) {
    return `${COLOR_LABELS[card.color]} ${text[card.type]}`;
  }

  return text[card.type];
}

function render() {
  renderDraftPreview();
  renderLiveStatus();
  renderSeats();
  renderDiscardPile();
  renderPromptArea();
  renderLog();
  renderHumanHand();
  renderDrawButton();
  renderTableAccent();
}

function renderDraftPreview() {
  const draftRules = buildRules({
    stackDraws: elements.stackingToggle.checked,
    sevenZero: elements.sevenZeroToggle.checked,
    forcePlayDrawn: elements.drawnPlayToggle.checked,
  });

  elements.draftRuleName.textContent = draftRules.name;
  elements.draftRuleDescription.textContent = draftRules.description;
  renderChips(elements.draftRuleChips, ruleChips(draftRules));

  elements.presetButtons.forEach((button) => {
    button.dataset.active = button.dataset.preset === draftRules.id ? "true" : "false";
  });
}

function renderLiveStatus() {
  elements.liveRuleName.textContent = state.rules.name;
  renderChips(elements.liveRuleChips, ruleChips(state.rules));
  elements.turnLabel.textContent = state.players[state.currentPlayer]?.name || "You";
  elements.directionLabel.textContent = directionLabel();
  elements.colorLabel.textContent = COLOR_LABELS[state.currentColor] || "Wild";
  elements.penaltyLabel.textContent = state.pendingDraw > 0 ? `+${state.pendingDraw}` : "Clear";
  elements.drawPileCount.textContent = String(state.drawPile.length);
  elements.discardLabel.textContent = getTopCard() ? cardName(getTopCard()) : "-";
  elements.statusMessage.textContent = state.status;
}

function renderSeats() {
  elements.seats.forEach((seat, offset) => {
    const playerIndex = offset + 1;
    const player = state.players[playerIndex];

    if (!player) {
      seat.innerHTML = "";
      return;
    }

    seat.dataset.active = state.currentPlayer === playerIndex ? "true" : "false";

    const note = player.hand.length === 1
      ? "One card from winning."
      : state.currentPlayer === playerIndex
        ? "Thinking through the next play."
        : state.pendingDraw > 0 && getNextPlayerIndex(1) === playerIndex
          ? "On deck for the penalty stack."
          : "Watching the center pile.";

    seat.innerHTML = `
      <div class="seat-head">
        <div>
          <p class="status-label">CPU ${playerIndex}</p>
          <h3>${player.name}</h3>
        </div>
        <div class="count-pill">${player.hand.length}</div>
      </div>
      <div class="hidden-fan">${renderHiddenFan(player.hand.length)}</div>
      <p class="seat-note">${note}</p>
    `;
  });
}

function renderHiddenFan(count) {
  const previewCount = Math.max(1, Math.min(count, 5));
  let markup = "";

  for (let card = 0; card < previewCount; card += 1) {
    markup += '<div class="hidden-card"></div>';
  }

  return markup;
}

function renderDiscardPile() {
  const topCard = getTopCard();

  if (!topCard) {
    elements.discardPile.innerHTML = "";
    return;
  }

  const note = needsColorChoice(topCard) ? `Live color: ${COLOR_LABELS[state.currentColor]}` : "";
  elements.discardPile.innerHTML = buildCardMarkup(topCard, {
    clickable: false,
    note,
  });
}

function renderPromptArea() {
  if (state.winner !== null) {
    const winnerName = state.players[state.winner].name;
    elements.promptArea.innerHTML = `
      <h3>${winnerName} wins the round.</h3>
      <p class="prompt-copy">Pick another rule set on the left and start a new match whenever you want.</p>
    `;
    return;
  }

  if (state.prompt?.type === "color") {
    elements.promptArea.innerHTML = `
      <h3>Choose a color</h3>
      <div class="prompt-buttons">
        ${COLORS.map((color) => `
          <button class="prompt-button" data-action="choose-color" data-color="${color}" type="button">
            ${COLOR_LABELS[color]}
          </button>
        `).join("")}
        <button class="prompt-button" data-action="cancel-prompt" type="button">Back</button>
      </div>
    `;
    return;
  }

  if (state.prompt?.type === "swap") {
    elements.promptArea.innerHTML = `
      <h3>Swap hands with who?</h3>
      <div class="target-buttons">
        ${state.players
          .slice(1)
          .map((player) => `
            <button class="target-button" data-action="choose-target" data-target="${player.id}" type="button">
              ${player.name} (${player.hand.length} cards)
            </button>
          `)
          .join("")}
        <button class="prompt-button" data-action="cancel-prompt" type="button">Back</button>
      </div>
    `;
    return;
  }

  elements.promptArea.innerHTML = `
    <p class="prompt-copy">${state.status}</p>
  `;
}

function renderLog() {
  elements.logList.innerHTML = state.log
    .map((entry) => `<div class="log-item"><p>${entry}</p></div>`)
    .join("");
}

function renderHumanHand() {
  const human = state.players[0];

  if (!human) {
    elements.humanHand.innerHTML = "";
    return;
  }

  elements.handMeta.textContent = `${human.hand.length} ${human.hand.length === 1 ? "card" : "cards"}`;

  if (human.hand.length === 0) {
    elements.humanHand.innerHTML = '<p class="empty-hand">Your hand is empty.</p>';
    return;
  }

  elements.humanHand.innerHTML = human.hand
    .map((card) => {
      const playable = state.currentPlayer === 0 && !state.prompt && state.winner === null && isPlayable(card);
      return buildCardMarkup(card, {
        button: true,
        playable,
        clickable: playable,
      });
    })
    .join("");
}

function renderDrawButton() {
  let label = "Draw Card";

  if (state.pendingDraw > 0) {
    label = `Take ${state.pendingDraw} Cards`;
  } else if (state.rules.forcePlayDrawn) {
    label = "Draw / Auto-Play";
  }

  elements.drawButton.textContent = label;
  elements.drawButton.disabled = state.currentPlayer !== 0 || Boolean(state.prompt) || state.winner !== null;
}

function renderTableAccent() {
  const accent = COLOR_ACCENTS[state.currentColor] || "#f8b646";
  document.documentElement.style.setProperty("--table-accent", accent);
}

function buildCardMarkup(card, options) {
  const clickable = options.clickable ? "true" : "false";
  const tag = options.button ? "button" : "div";
  const extraClass = options.playable ? " playable" : "";
  const noteMarkup = options.note ? `<span class="card-note">${options.note}</span>` : "";
  const colorKey = card.color || "wild";
  const miniLabel = card.color ? COLOR_LABELS[card.color] : "Wild";
  const descriptor = cardName(card);
  const buttonAttributes = options.button
    ? ` type="button" data-card-id="${card.id}" data-clickable="${clickable}"`
    : ` data-clickable="${clickable}"`;

  return `
    <${tag} class="table-card${extraClass}" data-color="${colorKey}"${buttonAttributes}>
      <span class="card-mini">${miniLabel}</span>
      <span class="card-value">${cardFace(card)}</span>
      <span class="card-name">${descriptor}</span>
      ${noteMarkup}
    </${tag}>
  `;
}

function renderChips(container, chips) {
  container.innerHTML = chips
    .map((chip) => `<span class="chip">${chip}</span>`)
    .join("");
}

function ruleChips(rules) {
  return [
    rules.stackDraws ? "Stacking on" : "Classic draw pressure",
    rules.sevenZero ? "7-0 live" : "No hand swaps",
    rules.forcePlayDrawn ? "Drawn cards auto-play" : "Draw ends turn",
  ];
}

function applyPreset(presetId) {
  const preset = PRESETS[presetId];

  if (!preset) {
    return;
  }

  elements.stackingToggle.checked = preset.settings.stackDraws;
  elements.sevenZeroToggle.checked = preset.settings.sevenZero;
  elements.drawnPlayToggle.checked = preset.settings.forcePlayDrawn;
  renderDraftPreview();
}

function startDraftGame() {
  const rules = buildRules({
    stackDraws: elements.stackingToggle.checked,
    sevenZero: elements.sevenZeroToggle.checked,
    forcePlayDrawn: elements.drawnPlayToggle.checked,
  });

  startGame(rules);
}

elements.presetButtons.forEach((button) => {
  button.addEventListener("click", () => {
    applyPreset(button.dataset.preset);
  });
});

[elements.stackingToggle, elements.sevenZeroToggle, elements.drawnPlayToggle].forEach((toggle) => {
  toggle.addEventListener("change", renderDraftPreview);
});

elements.newGameButton.addEventListener("click", startDraftGame);
elements.drawButton.addEventListener("click", handleDrawAction);

elements.humanHand.addEventListener("click", (event) => {
  const target = event.target.closest("[data-card-id]");

  if (!target) {
    return;
  }

  requestHumanPlay(Number(target.dataset.cardId));
});

elements.promptArea.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");

  if (!target) {
    return;
  }

  const action = target.dataset.action;

  if (action === "cancel-prompt") {
    state.prompt = null;
    state.status = "Choose a different card or draw instead.";
    render();
    return;
  }

  if (action === "choose-color" && state.prompt?.type === "color") {
    const cardId = state.prompt.cardId;
    playCard(0, cardId, {
      chosenColor: target.dataset.color,
      swapTarget: null,
    });
    return;
  }

  if (action === "choose-target" && state.prompt?.type === "swap") {
    const cardId = state.prompt.cardId;
    playCard(0, cardId, {
      chosenColor: null,
      swapTarget: Number(target.dataset.target),
    });
  }
});

applyPreset("classic");
startGame(buildRules(PRESETS.classic.settings));
