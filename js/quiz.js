function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildQuiz(state, subjectId, count) {
  const pool = state.cards.filter((c) => !subjectId || c.subjectId === subjectId);
  if (pool.length < 4) return null;
  const picked = shuffle([...pool]).slice(0, Math.min(count, pool.length));
  return picked.map((card) => {
    const distractors = shuffle(pool.filter((c) => c.id !== card.id && c.back !== card.back))
      .slice(0, 3)
      .map((c) => c.back);
    return {
      cardId: card.id,
      front: card.front,
      correct: card.back,
      options: shuffle([card.back, ...distractors])
    };
  });
}
