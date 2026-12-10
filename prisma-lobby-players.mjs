const palette = [
  ['#5584c7', '#8b75ba'], ['#4b9a8b', '#70a8bc'],
  ['#bc7b56', '#c49369'], ['#8b75ba', '#b67c9a'],
  ['#759a58', '#b4a460'], ['#bd7283', '#ca956e'],
  ['#5b91ad', '#6caaa0'], ['#a78a53', '#b17d69'],
];

export function createLobbyPlayerColors(random = Math.random) {
  let room = null;
  let colors = [];
  const assignments = new Map();

  return (element, playerId, roomId) => {
    if (roomId !== room) {
      room = roomId;
      assignments.clear();
      colors = [...palette];
      for (let i = colors.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [colors[i], colors[j]] = [colors[j], colors[i]];
      }
    }
    if (!assignments.has(playerId)) {
      const index = assignments.size;
      const hue = (index * 137.508) % 360;
      assignments.set(playerId, colors[index] || [
        `hsl(${hue} 42% 53%)`, `hsl(${(hue + 27) % 360} 38% 62%)`,
      ]);
    }
    const [color, accent] = assignments.get(playerId);
    element.style.setProperty('--lobby-player-color', color);
    element.style.setProperty('--lobby-player-accent', accent);
    return element;
  };
}

export function lobbyParticipantSummary(players) {
  const present = players.filter(player => !player.left);
  const total = present.length;
  const online = present.filter(player => player.online).length;
  return `${total} participante${total === 1 ? '' : 's'} · ${online} online`;
}
